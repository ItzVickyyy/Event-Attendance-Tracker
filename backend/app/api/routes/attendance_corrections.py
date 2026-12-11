import uuid
from typing import Any, cast

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select as sa_select
from sqlmodel import col, func, select

from app.api.deps import CurrentUser, SessionDep, require_admin
from app.models import (
    Attendance,
    AttendanceCorrection,
    AttendanceCorrectionCreate,
    AttendanceCorrectionPublic,
    AttendanceCorrectionsPublic,
    AttendanceSession,
    Attendee,
    Event,
    EventRegistration,
    Person,
    Student,
    User,
    get_datetime_utc,
)
from app.services.attendance_processing import late_status

router = APIRouter(prefix="/attendance-corrections", tags=["attendance-corrections"])


def _join_name(*parts: str | None) -> str | None:
    return " ".join(part for part in parts if part and part.strip()) or None


@router.get(
    "/",
    response_model=AttendanceCorrectionsPublic,
    dependencies=[Depends(require_admin)],
)
def read_attendance_corrections(
    session: SessionDep,
    _current_user: CurrentUser,
    attendance_id: uuid.UUID | None = None,
    skip: int = 0,
    limit: int = 100,
) -> Any:
    count_statement = select(func.count()).select_from(AttendanceCorrection)
    statement = select(AttendanceCorrection)

    if attendance_id:
        count_statement = count_statement.where(
            col(AttendanceCorrection.attendance_id) == attendance_id
        )
        statement = statement.where(
            col(AttendanceCorrection.attendance_id) == attendance_id
        )

    count = session.exec(count_statement).one()
    statement = (
        statement.order_by(col(AttendanceCorrection.corrected_at).desc())
        .offset(skip)
        .limit(limit)
    )
    corrections = session.exec(statement).all()

    # Names for the Corrections table: the record's attendee and event, and
    # who made the correction (the table used to show a user id).
    record_rows = session.exec(
        cast(Any, sa_select)(
            Attendance.id,
            Event.event_name,
            Person.first_name,
            Person.middle_name,
            Person.last_name,
            Person.name_extension,
            Student.student_number,
        )
        .join(
            EventRegistration,
            col(Attendance.registration_id) == col(EventRegistration.id),
        )
        .join(Event, col(EventRegistration.event_id) == col(Event.id))
        .join(Attendee, col(EventRegistration.attendee_id) == col(Attendee.id))
        .join(Person, col(Attendee.person_id) == col(Person.id))
        .outerjoin(Student, col(Student.person_id) == col(Person.id))
        .where(
            col(Attendance.id).in_({c.attendance_id for c in corrections}),
        )
    ).all()
    record_by_id = {row[0]: row for row in record_rows}
    users = session.exec(
        select(User).where(col(User.id).in_({c.corrected_by for c in corrections}))
    ).all()
    user_name_by_id = {
        user.id: user.full_name
        or _join_name(
            user.first_name, user.middle_name, user.last_name, user.name_extension
        )
        or str(user.email)
        for user in users
    }

    data = []
    for correction in corrections:
        row = record_by_id.get(correction.attendance_id)
        item = AttendanceCorrectionPublic.model_validate(correction)
        item.corrected_by_name = user_name_by_id.get(correction.corrected_by)
        if row:
            item.event_name = row[1]
            item.attendee_name = _join_name(row[2], row[3], row[4], row[5])
            item.student_number = row[6]
        data.append(item)
    return AttendanceCorrectionsPublic(data=data, count=count)


@router.post(
    "/",
    response_model=AttendanceCorrectionPublic,
    dependencies=[Depends(require_admin)],
)
def create_attendance_correction(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    correction_in: AttendanceCorrectionCreate,
) -> Any:
    attendance = session.get(Attendance, correction_in.attendance_id)
    if not attendance:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    now = get_datetime_utc()
    attendance_session = session.get(
        AttendanceSession, attendance.attendance_session_id
    )
    old_time_in = attendance.time_in
    old_time_out = attendance.time_out
    old_status = attendance.status
    if correction_in.new_time_in is not None:
        attendance.time_in = correction_in.new_time_in
    if correction_in.new_time_out is not None:
        attendance.time_out = correction_in.new_time_out
    if correction_in.new_status is not None:
        attendance.status = correction_in.new_status
    if attendance_session and attendance.time_in and attendance_session.late_cutoff:
        attendance.is_late = late_status(attendance_session, attendance.time_in)
    correction = AttendanceCorrection(
        attendance_id=correction_in.attendance_id,
        reason=correction_in.reason,
        old_time_in=old_time_in,
        new_time_in=attendance.time_in,
        old_time_out=old_time_out,
        new_time_out=attendance.time_out,
        old_status=old_status,
        new_status=attendance.status,
        corrected_by=current_user.id,
        corrected_at=now,
    )
    attendance.updated_at = now
    session.add(attendance)
    session.add(correction)
    session.commit()
    session.refresh(correction)
    return correction


@router.get(
    "/{correction_id}",
    response_model=AttendanceCorrectionPublic,
    dependencies=[Depends(require_admin)],
)
def read_attendance_correction(
    session: SessionDep, _current_user: CurrentUser, correction_id: uuid.UUID
) -> Any:
    correction = session.get(AttendanceCorrection, correction_id)
    if not correction:
        raise HTTPException(status_code=404, detail="Attendance correction not found")
    return correction
