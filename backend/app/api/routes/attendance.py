import csv
import io
import uuid
from datetime import datetime
from typing import Any, cast

from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.responses import Response
from sqlalchemy import and_, or_
from sqlalchemy import select as sa_select
from sqlmodel import col, func, select

from app.api.deps import (
    CurrentUser,
    SessionDep,
    class_rep_assignment,
    require_admin,
    require_class_rep_assignment,
    require_class_rep_or_higher,
    require_scanner_permission,
)
from app.api.routes.roster import _section_by_student_id
from app.models import (
    Attendance,
    AttendanceCreate,
    AttendanceMode,
    AttendancePublic,
    AttendanceSession,
    AttendancesPublic,
    AttendanceStatus,
    AttendanceUpdate,
    Attendee,
    AttendeeCredential,
    AttendeeType,
    Event,
    EventRegistration,
    EventStatus,
    ManualScanRequest,
    Person,
    ScanMethod,
    ScanRequest,
    ScanResponse,
    Student,
    User,
    UserRole,
    get_datetime_utc,
)
from app.services.attendance_processing import record_registered_attendance
from app.student_academics import StudentEnrollment

router = APIRouter(prefix="/attendance", tags=["attendance"])


def _search_pattern(term: str) -> str:
    """LIKE pattern for one search word; % and _ are plain text."""
    return (
        "%"
        + term[:100].replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        + "%"
    )


def _safe_csv_cell(value: str) -> str:
    """Prevent spreadsheet formula execution when exported text is opened as CSV."""
    starts_with_formula = value.lstrip().startswith(("=", "+", "-", "@"))
    starts_with_control = value.startswith(("\t", "\r", "\n"))
    if starts_with_formula or starts_with_control:
        return "'" + value
    return value


@router.get(
    "/",
    response_model=AttendancesPublic,
    dependencies=[Depends(require_class_rep_or_higher)],
)
def read_attendances(
    session: SessionDep,
    _current_user: CurrentUser,
    registration_id: uuid.UUID | None = None,
    event_id: uuid.UUID | None = None,
    attendee_id: uuid.UUID | None = None,
    attendance_session_id: uuid.UUID | None = None,
    academic_year_id: uuid.UUID | None = None,
    attendance_status: AttendanceStatus | None = None,
    scan_method: ScanMethod | None = None,
    is_late: bool | None = None,
    incomplete_only: bool = False,
    attendee_type: AttendeeType | None = None,
    section_id: uuid.UUID | None = None,
    session_date: str | None = None,
    search: str | None = None,
    include_details: bool = False,
    skip: int = 0,
    limit: int = 100,
) -> Any:
    # Email, section and registration status are for the Records table only:
    # administrators ask for them, Class Representatives never get them.
    if include_details and not (
        _current_user.is_superuser
        or _current_user.role in (UserRole.super_admin, UserRole.admin)
    ):
        raise HTTPException(
            status_code=403, detail="Only administrators can read record details"
        )
    # Authorization: Class Representatives can only access their assigned section
    if _current_user.role == UserRole.class_representative:
        assignment = require_class_rep_assignment(
            session, _current_user, academic_year_id
        )
        section_id = assignment["section_id"]
        academic_year_id = assignment["academic_year_id"]
    count_statement = select(func.count()).select_from(Attendance)
    statement = select(Attendance)
    registration_filter = select(EventRegistration.id)
    has_filter = False
    if registration_id:
        registration_filter = registration_filter.where(
            col(EventRegistration.id) == registration_id
        )
        has_filter = True
    if event_id:
        registration_filter = registration_filter.where(
            col(EventRegistration.event_id) == event_id
        )
        has_filter = True
    if attendee_id:
        registration_filter = registration_filter.where(
            col(EventRegistration.attendee_id) == attendee_id
        )
        has_filter = True
    if attendee_type:
        registration_filter = registration_filter.join(Attendee).where(
            col(Attendee.attendee_type) == attendee_type
        )
        has_filter = True
    if section_id:
        registration_filter = (
            registration_filter.join(Attendee)
            .join(Student, cast(Any, col(Student.person_id) == col(Attendee.person_id)))
            .join(
                StudentEnrollment,
                cast(Any, col(StudentEnrollment.student_id) == col(Student.id)),
            )
            .where(col(StudentEnrollment.section_id) == section_id)
        )
        if academic_year_id:
            registration_filter = registration_filter.where(
                col(StudentEnrollment.academic_year_id) == academic_year_id
            )
        has_filter = True
    if has_filter:
        count_statement = count_statement.where(
            col(Attendance.registration_id).in_(registration_filter)
        )
        statement = statement.where(
            col(Attendance.registration_id).in_(registration_filter)
        )
    # Search by name or student number. Every word must match one of the
    # name parts or the student number. Email is not searched, so a Class
    # Representative cannot probe for it.
    terms = (search or "").split()[:5]
    if terms:
        person_matches = select(Person.id)
        for term in terms:
            pattern = _search_pattern(term)
            student_person_ids = select(Student.person_id).where(
                col(Student.student_number).ilike(pattern, escape="\\")
            )
            person_matches = person_matches.where(
                or_(
                    col(Person.first_name).ilike(pattern, escape="\\"),
                    col(Person.middle_name).ilike(pattern, escape="\\"),
                    col(Person.last_name).ilike(pattern, escape="\\"),
                    col(Person.id).in_(student_person_ids),
                )
            )
        search_registrations = select(EventRegistration.id).where(
            col(EventRegistration.attendee_id).in_(
                select(Attendee.id).where(col(Attendee.person_id).in_(person_matches))
            )
        )
        count_statement = count_statement.where(
            col(Attendance.registration_id).in_(search_registrations)
        )
        statement = statement.where(
            col(Attendance.registration_id).in_(search_registrations)
        )
    if attendance_session_id:
        count_statement = count_statement.where(
            col(Attendance.attendance_session_id) == attendance_session_id
        )
        statement = statement.where(
            col(Attendance.attendance_session_id) == attendance_session_id
        )
    if academic_year_id:
        count_statement = count_statement.where(
            col(Attendance.academic_year_id) == academic_year_id
        )
        statement = statement.where(
            col(Attendance.academic_year_id) == academic_year_id
        )
    if session_date:
        session_ids = select(AttendanceSession.id).where(
            col(AttendanceSession.session_date) == session_date
        )
        count_statement = count_statement.where(
            col(Attendance.attendance_session_id).in_(session_ids)
        )
        statement = statement.where(
            col(Attendance.attendance_session_id).in_(session_ids)
        )
    if attendance_status:
        count_statement = count_statement.where(
            col(Attendance.status) == attendance_status
        )
        statement = statement.where(col(Attendance.status) == attendance_status)
    if scan_method:
        count_statement = count_statement.where(
            col(Attendance.scan_method) == scan_method
        )
        statement = statement.where(col(Attendance.scan_method) == scan_method)
    if is_late is not None:
        count_statement = count_statement.where(col(Attendance.is_late) == is_late)
        statement = statement.where(col(Attendance.is_late) == is_late)
    if incomplete_only:
        legacy_incomplete_registrations = (
            select(EventRegistration.id)
            .join(
                Event,
                col(EventRegistration.event_id) == col(Event.id),
            )
            .where(col(Event.attendance_mode) == AttendanceMode.time_in_time_out)
        )
        incomplete_condition = or_(
            col(Attendance.status).in_(
                [AttendanceStatus.incomplete, AttendanceStatus.time_in_only]
            ),
            and_(
                col(Attendance.status) == AttendanceStatus.present,
                col(Attendance.time_in).is_not(None),
                col(Attendance.time_out).is_(None),
                col(Attendance.registration_id).in_(legacy_incomplete_registrations),
            ),
        )
        count_statement = count_statement.where(incomplete_condition)
        statement = statement.where(incomplete_condition)
    count = session.exec(count_statement).one()
    records = session.exec(
        statement.order_by(col(Attendance.created_at).desc()).offset(skip).limit(limit)
    ).all()
    if not records:
        return AttendancesPublic(data=[], count=count)

    registrations = session.exec(
        select(EventRegistration).where(
            col(EventRegistration.id).in_(
                {record.registration_id for record in records}
            )
        )
    ).all()
    registration_by_id = {item.id: item for item in registrations}
    attendee_ids = {item.attendee_id for item in registrations}
    attendees = session.exec(
        select(Attendee).where(col(Attendee.id).in_(attendee_ids))
    ).all()
    attendee_by_id = {item.id: item for item in attendees}
    person_ids = {item.person_id for item in attendees}
    people = session.exec(select(Person).where(col(Person.id).in_(person_ids))).all()
    person_by_id = {item.id: item for item in people}
    students = session.exec(
        select(Student).where(col(Student.person_id).in_(person_ids))
    ).all()
    student_by_person_id = {item.person_id: item for item in students}
    event_ids = {item.event_id for item in registrations}
    events = session.exec(select(Event).where(col(Event.id).in_(event_ids))).all()
    event_by_id = {item.id: item for item in events}
    scanner_ids = {record.scanned_by for record in records if record.scanned_by}
    scanners = (
        session.exec(select(User).where(col(User.id).in_(scanner_ids))).all()
        if scanner_ids
        else []
    )
    scanner_by_id = {item.id: item for item in scanners}
    section_by_student_id = (
        _section_by_student_id(
            session, {item.id for item in students}, academic_year_id
        )
        if include_details
        else {}
    )

    data = []
    for record in records:
        registration = registration_by_id.get(record.registration_id)
        attendee = (
            attendee_by_id.get(registration.attendee_id) if registration else None
        )
        person = person_by_id.get(attendee.person_id) if attendee else None
        student = student_by_person_id.get(person.id) if person else None
        event = event_by_id.get(registration.event_id) if registration else None
        scanner = scanner_by_id.get(record.scanned_by) if record.scanned_by else None
        person_name = (
            " ".join(
                part
                for part in (
                    person.first_name,
                    person.middle_name,
                    person.last_name,
                    person.name_extension,
                )
                if part and part.strip()
            )
            if person
            else None
        )
        scanner_name = None
        if scanner:
            scanner_name = (
                scanner.full_name
                or " ".join(
                    part
                    for part in (
                        scanner.first_name,
                        scanner.middle_name,
                        scanner.last_name,
                        scanner.name_extension,
                    )
                    if part and part.strip()
                )
                or str(scanner.email)
            )
        data.append(
            AttendancePublic.model_validate(
                {
                    **record.model_dump(),
                    "person_name": person_name,
                    "student_number": student.student_number if student else None,
                    "event_name": event.event_name if event else None,
                    "scanned_by_name": scanner_name or None,
                    **(
                        {
                            "email": (person.email or None) if person else None,
                            "section": section_by_student_id.get(student.id)
                            if student
                            else None,
                            "registration_status": registration.registration_status
                            if registration
                            else None,
                        }
                        if include_details
                        else {}
                    ),
                }
            )
        )
    return AttendancesPublic(data=data, count=count)


@router.get("/export", dependencies=[Depends(require_class_rep_or_higher)])
def export_attendances(
    session: SessionDep,
    _current_user: CurrentUser,
    event_id: uuid.UUID | None = None,
    academic_year_id: uuid.UUID | None = None,
    attendance_status: AttendanceStatus | None = None,
    attendance_session_id: uuid.UUID | None = None,
    scan_method: ScanMethod | None = None,
    session_date: str | None = None,
    attendee_type: AttendeeType | None = None,
    section_id: uuid.UUID | None = None,
    is_late: bool | None = None,
    search: str | None = None,
) -> Response:
    """Export attendance records to CSV."""
    if _current_user.role.value == "class_representative":
        assignment = class_rep_assignment(session, _current_user, academic_year_id)
        if not assignment:
            raise HTTPException(
                status_code=403, detail="No Class Representative assignment found"
            )
        section_id = assignment["section_id"]
        academic_year_id = assignment["academic_year_id"]

    event: Event | None = None
    if event_id:
        event = session.get(Event, event_id)
        if not event:
            raise HTTPException(status_code=404, detail="Event not found")

    statement = (
        cast(Any, sa_select)(
            Attendance,
            EventRegistration,
            Event,
            Attendee,
            Person,
            Student,
            AttendanceSession,
        )
        .join(
            EventRegistration,
            cast(Any, col(Attendance.registration_id) == col(EventRegistration.id)),
        )
        .join(Event, cast(Any, col(EventRegistration.event_id) == col(Event.id)))
        .join(Attendee, col(EventRegistration.attendee_id) == col(Attendee.id))
        .join(Person, col(Attendee.person_id) == col(Person.id))
        .join(
            AttendanceSession,
            col(Attendance.attendance_session_id) == col(AttendanceSession.id),
        )
        .outerjoin(Student, col(Student.person_id) == col(Person.id))
    )

    if event_id:
        statement = statement.where(col(EventRegistration.event_id) == event_id)
    if academic_year_id:
        statement = statement.where(
            col(Attendance.academic_year_id) == academic_year_id
        )

    if attendance_status:
        statement = statement.where(col(Attendance.status) == attendance_status)
    if attendance_session_id:
        statement = statement.where(
            col(Attendance.attendance_session_id) == attendance_session_id
        )
    if scan_method:
        statement = statement.where(col(Attendance.scan_method) == scan_method)
    if session_date:
        statement = statement.where(col(AttendanceSession.session_date) == session_date)
    if attendee_type:
        statement = statement.where(col(Attendee.attendee_type) == attendee_type)
    if section_id:
        if _current_user.role.value == "class_representative":
            statement = statement.join(
                StudentEnrollment,
                col(StudentEnrollment.student_id) == col(Student.id),
            ).where(
                col(StudentEnrollment.section_id) == section_id,
                col(StudentEnrollment.academic_year_id) == academic_year_id,
            )
        else:
            statement = statement.where(col(Student.section_id) == section_id)
    if is_late is not None:
        statement = statement.where(col(Attendance.is_late) == is_late)
    # Same search as the records list: every word must match a name part or
    # the student number (never the email).
    for term in (search or "").split()[:5]:
        pattern = _search_pattern(term)
        statement = statement.where(
            or_(
                col(Person.first_name).ilike(pattern, escape="\\"),
                col(Person.middle_name).ilike(pattern, escape="\\"),
                col(Person.last_name).ilike(pattern, escape="\\"),
                col(Student.student_number).ilike(pattern, escape="\\"),
            )
        )

    statement = statement.order_by(col(Attendance.created_at).desc())
    results = session.exec(statement).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Student Number",
            "Student Name",
            "Event",
            "Time In",
            "Time Out",
            "Attendance Status",
            "Late",
            "Scan Method",
            "Attendance Session",
            "Session Date",
            "Recorded At",
        ]
    )

    for attendance, _reg, ev, _attendee, person, student, attendance_session in results:
        name_parts = [
            person.first_name,
            person.middle_name,
            person.last_name,
            person.name_extension,
        ]
        full_name = " ".join(p for p in name_parts if p) or "Unknown"
        student_no = student.student_number if student else ""
        time_in_str = attendance.time_in.isoformat() if attendance.time_in else ""
        time_out_str = attendance.time_out.isoformat() if attendance.time_out else ""
        recorded_at_str = (
            attendance.created_at.isoformat() if attendance.created_at else ""
        )

        writer.writerow(
            [
                _safe_csv_cell(str(value))
                for value in (
                    student_no,
                    full_name,
                    ev.event_name,
                    time_in_str,
                    time_out_str,
                    attendance.status.value
                    if hasattr(attendance.status, "value")
                    else str(attendance.status),
                    "Yes" if attendance.is_late else "No",
                    attendance.scan_method.value
                    if hasattr(attendance.scan_method, "value")
                    else str(attendance.scan_method),
                    attendance_session.name,
                    attendance_session.session_date,
                    recorded_at_str,
                )
            ]
        )

    csv_data = output.getvalue()
    filename_prefix = (
        event.event_name.replace(" ", "_").lower() if event else "all_events"
    )
    filename = f"attendance_{filename_prefix}.csv"

    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post(
    "/",
    response_model=AttendancePublic,
    dependencies=[Depends(require_scanner_permission)],
)
def create_attendance(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    record_in: AttendanceCreate,
) -> Any:
    registration = session.get(EventRegistration, record_in.registration_id)
    if not registration:
        raise HTTPException(status_code=404, detail="Event registration not found")
    event = session.get(Event, registration.event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    record, _message, _result_code = record_registered_attendance(
        session=session,
        event=event,
        registration=registration,
        current_user=current_user,
        scan_method=record_in.scan_method,
        attendance_session_id=record_in.attendance_session_id,
        now=record_in.time_out or record_in.time_in or get_datetime_utc(),
    )
    return record


@router.post(
    "/scan",
    response_model=ScanResponse,
    dependencies=[Depends(require_scanner_permission)],
)
def scan_attendance(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    scan_in: ScanRequest,
    attendance_session_header: str | None = Header(
        default=None, alias="X-Attendance-Session-ID"
    ),
    scanned_at_header: datetime | None = Header(default=None, alias="X-Scanned-At"),
) -> Any:
    event = session.get(Event, scan_in.event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    if event.status != EventStatus.open:
        raise HTTPException(
            status_code=400,
            detail=f"Event is not open for attendance scanning (current status: {event.status.value})",
        )
    credential = session.exec(
        select(AttendeeCredential).where(
            col(AttendeeCredential.credential_value) == scan_in.credential_value,
        )
    ).first()
    if not credential:
        raise HTTPException(status_code=404, detail="Credential not recognized")
    if not credential.is_active:
        raise HTTPException(status_code=400, detail="Credential is inactive")
    if (
        scan_in.scan_method in (ScanMethod.nfc, ScanMethod.qr)
        and credential.credential_type.value != scan_in.scan_method.value
    ):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid credential type for {scan_in.scan_method.value} scan",
        )
    attendee = credential.attendee or session.get(Attendee, credential.attendee_id)
    if not attendee:
        raise HTTPException(
            status_code=404, detail="Attendee not found for this credential"
        )
    person = attendee.person or session.get(Person, attendee.person_id)
    person_name = (
        " ".join(
            p for p in [person.first_name, person.middle_name, person.last_name] if p
        )
        if person
        else "Unknown"
    )
    student = (
        session.exec(select(Student).where(col(Student.person_id) == person.id)).first()
        if person
        else None
    )
    registration = session.exec(
        select(EventRegistration).where(
            col(EventRegistration.event_id) == event.id,
            col(EventRegistration.attendee_id) == attendee.id,
        )
    ).first()
    if not registration:
        detail = (
            "This event has no eligible sections selected yet. Open Event "
            "Registration, select sections under Eligible Sections, wait for the "
            "automatic save to finish, then click Register selected sections before retrying sync."
            if not event.eligible_section_ids
            else (
                "Attendee is not registered for this event. Confirm the attendee's "
                "section is selected under Eligible Sections and click Register "
                "selected sections before scanning or syncing."
            )
        )
        raise HTTPException(status_code=404, detail=detail)
    session_id = scan_in.attendance_session_id
    if attendance_session_header:
        try:
            session_id = uuid.UUID(attendance_session_header)
        except ValueError:
            raise HTTPException(status_code=422, detail="Invalid attendance session id")
    record, message, result_code = record_registered_attendance(
        session=session,
        event=event,
        registration=registration,
        current_user=current_user,
        scan_method=scan_in.scan_method,
        attendance_session_id=session_id,
        scanned_at=scanned_at_header,
    )
    return ScanResponse(
        message=message,
        result_code=result_code,
        attendance=AttendancePublic.model_validate(record),
        attendee_id=attendee.id,
        person_name=person_name,
        student_number=student.student_number if student else None,
        attendance_session_id=record.attendance_session_id,
    )


@router.post(
    "/scan-manual",
    response_model=ScanResponse,
    dependencies=[Depends(require_scanner_permission)],
)
def scan_attendance_manual(
    *,
    session: SessionDep,
    current_user: CurrentUser,
    scan_in: ManualScanRequest,
    attendance_session_header: str | None = Header(
        default=None, alias="X-Attendance-Session-ID"
    ),
    scanned_at_header: datetime | None = Header(default=None, alias="X-Scanned-At"),
) -> Any:
    event = session.get(Event, scan_in.event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    if event.status != EventStatus.open:
        raise HTTPException(
            status_code=400,
            detail=f"Event is not open for attendance scanning (current status: {event.status.value})",
        )
    attendee = session.get(Attendee, scan_in.attendee_id)
    if not attendee:
        raise HTTPException(status_code=404, detail="Attendee not found")
    person = attendee.person or session.get(Person, attendee.person_id)
    person_name = (
        " ".join(
            p for p in [person.first_name, person.middle_name, person.last_name] if p
        )
        if person
        else "Unknown"
    )
    student = (
        session.exec(select(Student).where(col(Student.person_id) == person.id)).first()
        if person
        else None
    )
    registration = session.exec(
        select(EventRegistration).where(
            col(EventRegistration.event_id) == event.id,
            col(EventRegistration.attendee_id) == attendee.id,
        )
    ).first()
    if not registration:
        detail = (
            "This event has no eligible sections selected yet. Open Event "
            "Registration, select sections under Eligible Sections, wait for the "
            "automatic save to finish, then click Register selected sections before retrying sync."
            if not event.eligible_section_ids
            else (
                "Attendee is not registered for this event. Confirm the attendee's "
                "section is selected under Eligible Sections and click Register "
                "selected sections before scanning or syncing."
            )
        )
        raise HTTPException(status_code=404, detail=detail)
    session_id = scan_in.attendance_session_id
    if attendance_session_header:
        try:
            session_id = uuid.UUID(attendance_session_header)
        except ValueError:
            raise HTTPException(status_code=422, detail="Invalid attendance session id")
    record, message, result_code = record_registered_attendance(
        session=session,
        event=event,
        registration=registration,
        current_user=current_user,
        scan_method=ScanMethod.manual,
        attendance_session_id=session_id,
        scanned_at=scanned_at_header,
    )
    return ScanResponse(
        message=message,
        result_code=result_code,
        attendance=AttendancePublic.model_validate(record),
        attendee_id=attendee.id,
        person_name=person_name,
        student_number=student.student_number if student else None,
        attendance_session_id=record.attendance_session_id,
    )


@router.get(
    "/{record_id}",
    response_model=AttendancePublic,
    dependencies=[Depends(require_class_rep_or_higher)],
)
def read_attendance(
    session: SessionDep, _current_user: CurrentUser, record_id: uuid.UUID
) -> Any:
    record = session.get(Attendance, record_id)
    if not record:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    if _current_user.role.value == "class_representative":
        assignment = class_rep_assignment(
            session, _current_user, record.academic_year_id
        )
        if not assignment:
            raise HTTPException(
                status_code=403,
                detail="Attendance record is outside your assigned section",
            )
        allowed = (
            session.connection()
            .execute(
                select(Student.id)
                .join(
                    Attendee,
                    cast(Any, col(Attendee.person_id) == col(Student.person_id)),
                )
                .join(
                    EventRegistration,
                    cast(Any, col(EventRegistration.attendee_id) == col(Attendee.id)),
                )
                .join(
                    StudentEnrollment,
                    cast(
                        Any,
                        col(StudentEnrollment.student_id) == col(Student.id),
                    ),
                )
                .where(
                    EventRegistration.id == record.registration_id,
                    StudentEnrollment.section_id == assignment["section_id"],
                    StudentEnrollment.academic_year_id == record.academic_year_id,
                )
            )
            .first()
        )
        if not allowed:
            raise HTTPException(
                status_code=403,
                detail="Attendance record is outside your assigned section",
            )
    return record


@router.patch(
    "/{record_id}",
    response_model=AttendancePublic,
    dependencies=[Depends(require_admin)],
)
def update_attendance(
    *,
    session: SessionDep,
    _current_user: CurrentUser,
    record_id: uuid.UUID,
    record_in: AttendanceUpdate,
) -> Any:
    record = session.get(Attendance, record_id)
    if not record:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    update_dict = record_in.model_dump(exclude_unset=True)
    if "attendance_session_id" in update_dict:
        target = session.get(AttendanceSession, update_dict["attendance_session_id"])
        if not target:
            raise HTTPException(status_code=404, detail="Attendance session not found")
        registration = session.get(EventRegistration, record.registration_id)
        if not registration or target.event_id != registration.event_id:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Attendance session must belong to the same event "
                    "as the attendance record"
                ),
            )
    record.sqlmodel_update(update_dict)
    record.updated_at = get_datetime_utc()
    session.add(record)
    session.commit()
    session.refresh(record)
    return record


@router.delete("/{record_id}", dependencies=[Depends(require_admin)])
def delete_attendance(
    session: SessionDep, _current_user: CurrentUser, record_id: uuid.UUID
) -> dict[str, str]:
    record = session.get(Attendance, record_id)
    if not record:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    session.delete(record)
    session.commit()
    return {"message": "Attendance record deleted successfully"}
