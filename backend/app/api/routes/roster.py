import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlmodel import Session, col, select

from app.api.deps import CurrentUser, SessionDep, require_scanner_permission
from app.models import (
    Attendance,
    AttendanceSession,
    Attendee,
    AttendeeCredential,
    Event,
    EventRegistration,
    EventStatus,
    Person,
    RegistrationStatus,
    RosterCredential,
    RosterEntry,
    RostersPublic,
    Student,
    User,
    UserRole,
)
from app.services.event_attendees import add_expected_students


def user_display_name(user: User) -> str:
    return (
        user.full_name
        or " ".join(
            part
            for part in (
                user.first_name,
                user.middle_name,
                user.last_name,
                user.name_extension,
            )
            if part and part.strip()
        )
        or str(user.email)
    )


router = APIRouter(
    prefix="/events/{event_id}/roster",
    tags=["events"],
    dependencies=[Depends(require_scanner_permission)],
)


@router.get(
    "/",
    response_model=RostersPublic,
    # email and section are only set when details are asked for; leave them out
    # of the answer otherwise.
    response_model_exclude_unset=True,
    dependencies=[Depends(require_scanner_permission)],
)
def read_event_roster(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    event_id: uuid.UUID,
    attendance_session_id: uuid.UUID | None = None,
    include_details: bool = False,
) -> Any:
    # Email and section are for the Live Roster table only. The scanner downloads
    # this same roster to its device, so they are never sent unless asked for,
    # and only to administrators.
    if include_details and not (
        current_user.is_superuser
        or current_user.role in (UserRole.super_admin, UserRole.admin)
    ):
        raise HTTPException(
            status_code=403, detail="Only administrators can read roster details"
        )
    event = session.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    # Students added after the event was made still make it onto the list.
    if event.status == EventStatus.open:
        add_expected_students(session, event)
        session.commit()

    entries = _build_roster_entries(
        session=session,
        event_id=event.id,
        attendance_session_id=attendance_session_id,
        academic_year_id=event.academic_year_id,
        include_details=include_details,
    )
    return RostersPublic(data=entries, count=len(entries))


def _section_label(
    program_code: str | None, major_code: str | None, section_code: str
) -> str:
    # The name the Classes pages show: "BSIT WMAD 3A", "BSIT 2A".
    prefix = " ".join(part.strip() for part in (program_code, major_code) if part)
    code = section_code.strip()
    if not prefix or code.upper() == prefix.upper():
        return code
    if code.upper().startswith(f"{prefix.upper()} "):
        return code
    return f"{prefix} {code}"


def _section_by_student_id(
    session: Session, student_ids: set[uuid.UUID], academic_year_id: uuid.UUID | None
) -> dict[uuid.UUID, str]:
    """Section of each student, from the enrollment of the event's academic year.

    An event without an academic year uses each student's newest active enrollment.
    """
    if not student_ids:
        return {}
    rows = (
        session.connection()
        .execute(
            text(
                """
            SELECT DISTINCT ON (se.student_id)
                   se.student_id, p.program_code, m.code AS major_code,
                   COALESCE(NULLIF(btrim(s.section_code), ''), s.section_name)
                       AS section_code
            FROM student_enrollments se
            JOIN academic_sections s ON s.id = se.section_id
            JOIN academic_programs p ON p.id = s.program_id
            LEFT JOIN academic_section_majors sm ON sm.section_id = s.id
            LEFT JOIN academic_majors m ON m.id = sm.major_id
            WHERE se.student_id = ANY(:student_ids)
              AND se.archived_at IS NULL
              AND (CAST(:year_id AS uuid) IS NULL
                   OR se.academic_year_id = CAST(:year_id AS uuid))
            ORDER BY se.student_id, se.created_at DESC, m.code NULLS FIRST
            """
            ),
            {"student_ids": list(student_ids), "year_id": academic_year_id},
        )
        .all()
    )
    return {
        row.student_id: _section_label(
            row.program_code, row.major_code, row.section_code
        )
        for row in rows
    }


def _build_roster_entries(
    session: Session,
    event_id: uuid.UUID,
    attendance_session_id: uuid.UUID | None = None,
    academic_year_id: uuid.UUID | None = None,
    include_details: bool = False,
) -> list[RosterEntry]:
    registrations = session.exec(
        select(EventRegistration).where(
            col(EventRegistration.event_id) == event_id,
            col(EventRegistration.registration_status) == RegistrationStatus.registered,
        )
    ).all()

    attendee_ids = {reg.attendee_id for reg in registrations}
    attendee_by_id: dict[uuid.UUID, Attendee] = {}
    person_by_id: dict[uuid.UUID, Person] = {}
    student_number_by_person_id: dict[uuid.UUID, str] = {}
    section_by_person_id: dict[uuid.UUID, str] = {}
    credentials_by_attendee_id: dict[uuid.UUID, list[RosterCredential]] = {}
    attendance_by_registration_id: dict[uuid.UUID, Attendance] = {}

    # One session when asked for. For the Live Roster table (details) with no
    # session, every session counts and each person's newest record is shown, so
    # only people with no record at all come out as absent. The scanner's plain
    # roster carries no attendance without a session.
    if registrations and (attendance_session_id or include_details):
        statement = select(Attendance).where(
            col(Attendance.registration_id).in_([reg.id for reg in registrations])
        )
        if attendance_session_id:
            session_record = session.get(AttendanceSession, attendance_session_id)
            if not session_record or session_record.event_id != event_id:
                raise HTTPException(
                    status_code=404, detail="Attendance session not found"
                )
            statement = statement.where(
                col(Attendance.attendance_session_id) == attendance_session_id
            )
        attendance_records = session.exec(
            statement.order_by(col(Attendance.created_at))
        ).all()
        # Oldest first, so the newest record of a registration wins.
        attendance_by_registration_id = {
            record.registration_id: record for record in attendance_records
        }

    if attendee_ids:
        attendees = session.exec(
            select(Attendee).where(col(Attendee.id).in_(attendee_ids))
        ).all()
        attendee_by_id = {attendee.id: attendee for attendee in attendees}

        person_ids = {attendee.person_id for attendee in attendees}
        people = session.exec(
            select(Person).where(col(Person.id).in_(person_ids))
        ).all()
        person_by_id = {person.id: person for person in people}

        students = session.exec(
            select(Student).where(col(Student.person_id).in_(person_ids))
        ).all()
        student_number_by_person_id = {
            student.person_id: student.student_number for student in students
        }

        section_by_student_id = (
            _section_by_student_id(
                session, {student.id for student in students}, academic_year_id
            )
            if include_details
            else {}
        )
        section_by_person_id = {
            student.person_id: section_by_student_id[student.id]
            for student in students
            if student.id in section_by_student_id
        }

        credentials = session.exec(
            select(AttendeeCredential).where(
                col(AttendeeCredential.attendee_id).in_(attendee_ids),
                col(AttendeeCredential.is_active).is_(True),
            )
        ).all()
        for credential in credentials:
            credentials_by_attendee_id.setdefault(credential.attendee_id, []).append(
                RosterCredential(
                    credential_type=credential.credential_type,
                    credential_value=credential.credential_value,
                    is_active=credential.is_active,
                )
            )

    scanner_ids = {
        record.scanned_by
        for record in attendance_by_registration_id.values()
        if record.scanned_by
    }
    scanner_by_id: dict[uuid.UUID, User] = {}
    if include_details and scanner_ids:
        scanner_by_id = {
            user.id: user
            for user in session.exec(
                select(User).where(col(User.id).in_(scanner_ids))
            ).all()
        }

    entries: list[RosterEntry] = []
    for reg in registrations:
        attendee = attendee_by_id.get(reg.attendee_id)
        if not attendee:
            continue
        person = person_by_id.get(attendee.person_id)
        person_name = f"{person.first_name} {person.last_name}" if person else "Unknown"
        attendance = attendance_by_registration_id.get(reg.id)
        scanner = (
            scanner_by_id.get(attendance.scanned_by)
            if attendance and attendance.scanned_by
            else None
        )
        details = (
            {
                "email": (person.email or None) if person else None,
                "section": section_by_person_id.get(attendee.person_id),
                "attendance_id": attendance.id if attendance else None,
                "scanned_by_name": user_display_name(scanner) if scanner else None,
                "recorded_at": attendance.created_at if attendance else None,
            }
            if include_details
            else {}
        )
        entries.append(
            RosterEntry(
                event_id=reg.event_id,
                attendee_id=reg.attendee_id,
                registration_status=reg.registration_status,
                person_name=person_name,
                student_number=student_number_by_person_id.get(attendee.person_id),
                credentials=credentials_by_attendee_id.get(reg.attendee_id, []),
                attendance_session_id=attendance_session_id,
                attendance_status=(attendance.status if attendance else None),
                time_in=(attendance.time_in if attendance else None),
                time_out=(attendance.time_out if attendance else None),
                is_late=(attendance.is_late if attendance else False),
                scan_method=(attendance.scan_method if attendance else None),
                **details,
            )
        )

    return entries
