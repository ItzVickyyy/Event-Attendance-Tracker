"""Management reports (administrators only).

Aggregate numbers only: no names, card values or student numbers leave this
route. Every figure is computed on read from events, registrations and
attendance records.
"""

import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import Integer, case
from sqlalchemy import select as sa_select
from sqlmodel import SQLModel, col, func, select

from app.api.deps import SessionDep, require_super_admin
from app.models import (
    Attendance,
    AttendanceSession,
    Event,
    EventRegistration,
    RegistrationStatus,
    ScanMethod,
)

router = APIRouter(
    prefix="/reports", tags=["reports"], dependencies=[Depends(require_super_admin)]
)


class EventAttendanceRow(SQLModel):
    event_id: uuid.UUID
    event_name: str
    event_date: str
    status: str
    registered: int
    attended: int
    late: int
    nfc: int
    qr: int
    manual: int
    attendance_rate: float | None = None


class AttendanceByEventReport(SQLModel):
    events: int
    registered: int
    attended: int
    late: int
    attendance_rate: float | None = None
    data: list[EventAttendanceRow]


def _rate(part: int, whole: int) -> float | None:
    return round(part * 100 / whole, 1) if whole else None


@router.get("/attendance-by-event", response_model=AttendanceByEventReport)
def attendance_by_event(
    session: SessionDep,
    academic_year_id: uuid.UUID | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
) -> Any:
    """One row per event: who registered, who came, who was late, how they scanned.

    ``date_from`` and ``date_to`` are ``YYYY-MM-DD`` days (both included) matched
    against the event date.
    """
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=422, detail="date_from must not be after date_to"
        )

    statement = select(Event)
    if academic_year_id:
        statement = statement.where(col(Event.academic_year_id) == academic_year_id)
    if date_from:
        statement = statement.where(col(Event.event_date) >= date_from)
    if date_to:
        statement = statement.where(col(Event.event_date) <= date_to)
    events = session.exec(
        statement.order_by(col(Event.event_date).desc(), col(Event.event_name))
    ).all()
    event_ids = [event.id for event in events]

    registered: dict[uuid.UUID, int] = {}
    attended: dict[uuid.UUID, int] = {}
    late: dict[uuid.UUID, int] = {}
    methods: dict[uuid.UUID, dict[str, int]] = {}
    if event_ids:
        for event_id, count in session.exec(
            select(EventRegistration.event_id, func.count())
            .where(
                col(EventRegistration.event_id).in_(event_ids),
                col(EventRegistration.registration_status)
                == RegistrationStatus.registered,
            )
            .group_by(col(EventRegistration.event_id))
        ).all():
            registered[event_id] = count

        def method_total(method: ScanMethod) -> Any:
            return func.sum(
                case((col(Attendance.scan_method) == method, 1), else_=0)
            ).cast(Integer)

        late_people: Any = func.count(
            func.distinct(
                case((col(Attendance.is_late).is_(True), Attendance.registration_id))
            )
        )
        columns: list[Any] = [
            col(AttendanceSession.event_id),
            func.count(func.distinct(Attendance.registration_id)),
            late_people,
            method_total(ScanMethod.nfc),
            method_total(ScanMethod.qr),
            method_total(ScanMethod.manual),
        ]
        for event_id, people, late_count, nfc, qr, manual in (
            session.connection()
            .execute(
                sa_select(*columns)
                .join(
                    AttendanceSession,
                    col(AttendanceSession.id) == col(Attendance.attendance_session_id),
                )
                .where(col(AttendanceSession.event_id).in_(event_ids))
                .group_by(col(AttendanceSession.event_id))
            )
            .all()
        ):
            attended[event_id] = people
            late[event_id] = late_count
            methods[event_id] = {
                "nfc": nfc or 0,
                "qr": qr or 0,
                "manual": manual or 0,
            }

    rows = []
    for event in events:
        reg = registered.get(event.id, 0)
        came = attended.get(event.id, 0)
        by_method = methods.get(event.id, {})
        rows.append(
            EventAttendanceRow(
                event_id=event.id,
                event_name=event.event_name,
                event_date=event.event_date,
                status=event.status.value,
                registered=reg,
                attended=came,
                late=late.get(event.id, 0),
                nfc=by_method.get("nfc", 0),
                qr=by_method.get("qr", 0),
                manual=by_method.get("manual", 0),
                attendance_rate=_rate(came, reg),
            )
        )

    total_registered = sum(row.registered for row in rows)
    total_attended = sum(row.attended for row in rows)
    return AttendanceByEventReport(
        events=len(rows),
        registered=total_registered,
        attended=total_attended,
        late=sum(row.late for row in rows),
        attendance_rate=_rate(total_attended, total_registered),
        data=rows,
    )
