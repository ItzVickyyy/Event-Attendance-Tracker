import uuid
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlmodel import col, select, update

from app.core.config import settings
from app.models import (
    Attendance,
    AttendanceMode,
    AttendanceResultCode,
    AttendanceSession,
    AttendanceSessionStatus,
    AttendanceSessionType,
    AttendanceStatus,
    Event,
    EventRegistration,
    EventStatus,
    RegistrationStatus,
    ScanMethod,
    User,
    get_datetime_utc,
)

# A second tap sooner than this after the Time-In is an accidental double tap,
# not a Time-Out.
MIN_TIME_OUT_GAP = timedelta(minutes=5)


def _is_real_time_out(existing: Attendance, now: datetime) -> bool:
    if existing.time_in is None:
        return False
    time_in = existing.time_in
    if time_in.tzinfo is None:
        time_in = time_in.replace(tzinfo=UTC)
    if now.tzinfo is None:
        now = now.replace(tzinfo=UTC)
    return now - time_in >= MIN_TIME_OUT_GAP


# A queued scan older than this is stamped with the time it reaches the server.
MAX_SCAN_AGE = timedelta(days=7)
# A scan that arrives this soon after it was made, into the session that is
# still live, is stamped by the server clock as before.
LIVE_SCAN_DELAY = timedelta(minutes=2)


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def session_opens_at(attendance_session: AttendanceSession) -> datetime | None:
    """When a session with a start time begins, on the school clock. The first
    session (display_order 0) opens with the event instead."""
    if attendance_session.display_order <= 0 or not attendance_session.start_time:
        return None
    try:
        local = datetime.fromisoformat(
            f"{attendance_session.session_date}T{attendance_session.start_time[:5]}"
        )
        return local.replace(tzinfo=ZoneInfo(settings.EVENT_TIMEZONE))
    except ValueError, KeyError:
        return None


def _event_sessions(session, event: Event) -> list[AttendanceSession]:
    return list(
        session.exec(
            select(AttendanceSession)
            .where(col(AttendanceSession.event_id) == event.id)
            .order_by(col(AttendanceSession.display_order))
        ).all()
    )


def open_due_session(*, session, event: Event) -> None:
    """Activate a scheduled session whose start time has come, closing the one
    before it. Called whenever sessions are read or scanned, so no timer runs."""
    if event.status != EventStatus.open:
        return
    now = get_datetime_utc()
    sessions = _event_sessions(session, event)
    due = [
        (opens, item)
        for item in sessions
        if item.status == AttendanceSessionStatus.scheduled
        and (opens := session_opens_at(item))
        and opens <= now
    ]
    if not due:
        return
    opens, target = max(due, key=lambda pair: pair[0])
    active = next((item for item in sessions if item.is_active), None)
    if active:
        active_opens = session_opens_at(active)
        if active_opens and active_opens >= opens:
            return
        active.is_active = False
        active.status = AttendanceSessionStatus.closed
        active.updated_at = now
        session.add(active)
        # One active session per event (partial unique index).
        session.flush()
    target.is_active = True
    target.status = AttendanceSessionStatus.open
    target.updated_at = now
    session.add(target)
    session.commit()


def _is_live(attendance_session: AttendanceSession) -> bool:
    return (
        attendance_session.status == AttendanceSessionStatus.open
        and attendance_session.is_active
    )


def session_at_scan_time(
    *, session, event: Event, chosen: AttendanceSession, scanned_at: datetime
) -> AttendanceSession:
    """A device that was offline at the switch still names the earlier session.
    Move such a scan to the session that had started when it was made."""
    if _is_live(chosen):
        return chosen
    started = [
        (opens, item)
        for item in _event_sessions(session, event)
        if item.display_order > chosen.display_order
        and item.status
        in (AttendanceSessionStatus.open, AttendanceSessionStatus.closed)
        and (opens := session_opens_at(item))
        and opens <= scanned_at
    ]
    return max(started, key=lambda pair: pair[0])[1] if started else chosen


def resolve_attendance_session(
    *, session, event: Event, session_id: uuid.UUID | None = None
) -> AttendanceSession:
    if session_id:
        attendance_session = session.get(AttendanceSession, session_id)
        if not attendance_session or attendance_session.event_id != event.id:
            raise HTTPException(status_code=404, detail="Attendance session not found")
        return attendance_session

    active = session.exec(
        select(AttendanceSession).where(
            col(AttendanceSession.event_id) == event.id,
            col(AttendanceSession.is_active).is_(True),
        )
    ).first()
    if active:
        return active

    # Compatibility path for events created by older versions.
    fallback = session.exec(
        select(AttendanceSession)
        .where(col(AttendanceSession.event_id) == event.id)
        .order_by(col(AttendanceSession.display_order))
    ).first()
    if fallback:
        return fallback

    fallback = AttendanceSession(
        event_id=event.id,
        session_date=event.event_date,
        name="Default Attendance",
        session_type=AttendanceSessionType.time_in,
        start_time=event.start_time,
        late_cutoff=event.start_time,
        end_time=event.end_time,
        status=AttendanceSessionStatus.open
        if event.status == EventStatus.open
        else AttendanceSessionStatus.scheduled,
        display_order=0,
        is_active=event.status == EventStatus.open,
    )
    session.add(fallback)
    session.flush()
    return fallback


def is_after_cutoff(cutoff: str | None, moment: datetime) -> bool:
    """True when `moment` is later than `cutoff` ("HH:MM" or "HH:MM:SS") on the
    school clock (settings.EVENT_TIMEZONE). Event times are typed in local time,
    while scan times are stored in UTC."""
    if not cutoff:
        return False
    try:
        hour, minute = (int(part) for part in cutoff.split(":")[:2])
        zone = ZoneInfo(settings.EVENT_TIMEZONE)
    except ValueError, KeyError:
        return False
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    local = moment.astimezone(zone)
    return local.hour * 60 + local.minute > hour * 60 + minute


def late_status(attendance_session: AttendanceSession, now: datetime) -> bool:
    if attendance_session.session_type == AttendanceSessionType.time_out:
        return False
    return is_after_cutoff(attendance_session.late_cutoff, now)


def record_registered_attendance(
    *,
    session,
    event: Event,
    registration: EventRegistration,
    current_user: User,
    scan_method: ScanMethod,
    attendance_session_id: uuid.UUID | None = None,
    now: datetime | None = None,
    scanned_at: datetime | None = None,
) -> tuple[Attendance, str, AttendanceResultCode]:
    if event.status != EventStatus.open:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Event is not open for attendance scanning "
                f"(current status: {event.status.value})"
            ),
        )

    if registration.registration_status == RegistrationStatus.cancelled:
        raise HTTPException(
            status_code=400, detail="Attendee registration is cancelled for this event"
        )

    open_due_session(session=session, event=event)
    attendance_session = resolve_attendance_session(
        session=session, event=event, session_id=attendance_session_id
    )

    # scanned_at is the device's clock for a queued scan.
    received = get_datetime_utc()
    if scanned_at:
        scanned_at = min(_aware(scanned_at), received)
        if received - scanned_at > MAX_SCAN_AGE:
            scanned_at = None
    saved_while_open = False
    if scanned_at:
        attendance_session = session_at_scan_time(
            session=session,
            event=event,
            chosen=attendance_session,
            scanned_at=scanned_at,
        )
        saved_while_open = (
            attendance_session.status == AttendanceSessionStatus.closed
            and attendance_session.updated_at is not None
            and scanned_at <= _aware(attendance_session.updated_at)
        )
        if saved_while_open or received - scanned_at > LIVE_SCAN_DELAY:
            now = scanned_at

    if not _is_live(attendance_session) and not saved_while_open:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Attendance session is not open",
        )

    now = now or get_datetime_utc()
    existing = session.exec(
        select(Attendance).where(
            col(Attendance.registration_id) == registration.id,
            col(Attendance.attendance_session_id) == attendance_session.id,
        )
    ).first()

    # Combined Time-In/Time-Out events: a later tap is the Time-Out. A tap within
    # MIN_TIME_OUT_GAP of the Time-In falls through to "Already Recorded".
    if existing:
        if (
            attendance_session.session_type == AttendanceSessionType.time_in
            and event.attendance_mode == AttendanceMode.time_in_time_out
            and existing.time_out is None
            and existing.time_in is not None
            and _is_real_time_out(existing, now)
        ):
            stmt = (
                update(Attendance)
                .where(
                    col(Attendance.id) == existing.id,
                    col(Attendance.time_out).is_(None),
                )
                .values(
                    time_out=now,
                    status=AttendanceStatus.completed,
                    scanned_by=current_user.id,
                    scan_method=scan_method,
                    updated_at=now,
                )
            )
            result = session.exec(stmt)
            session.commit()
            if result.rowcount == 0:
                session.refresh(existing)
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Attendance already completed",
                )
            session.refresh(existing)
            return existing, "Time-Out Recorded", AttendanceResultCode.success
        detail = (
            f"Already Completed - In: {existing.time_in} / Out: {existing.time_out}"
            if existing.time_out
            else f"Already Recorded - In: {existing.time_in}"
        )
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)

    if attendance_session.session_type == AttendanceSessionType.time_out:
        record = Attendance(
            academic_year_id=event.academic_year_id,
            registration_id=registration.id,
            attendance_session_id=attendance_session.id,
            time_in=None,
            time_out=now,
            status=AttendanceStatus.completed,
            scan_method=scan_method,
            is_late=False,
            scanned_by=current_user.id,
        )
        message = "Time-Out Recorded"
    else:
        record = Attendance(
            academic_year_id=event.academic_year_id,
            registration_id=registration.id,
            attendance_session_id=attendance_session.id,
            time_in=now,
            time_out=None,
            status=(
                AttendanceStatus.time_in_only
                if event.attendance_mode == AttendanceMode.time_in_time_out
                and attendance_session.session_type == AttendanceSessionType.time_in
                else AttendanceStatus.present
            ),
            scan_method=scan_method,
            is_late=late_status(attendance_session, now),
            scanned_by=current_user.id,
        )
        message = "Time-In Recorded"

    session.add(record)
    try:
        session.commit()
        session.refresh(record)
        return record, message, AttendanceResultCode.success
    except IntegrityError:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Attendance already recorded for this session",
        )
