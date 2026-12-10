import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlmodel import select

from app.academic_catalog import AcademicMajor
from app.api.deps import (
    CurrentUser,
    SessionDep,
    class_rep_assignment,
    require_admin,
    require_super_admin,
)
from app.models import (
    AcademicSection,
    AcademicStatus,
    Person,
    Student,
    UserRole,
    get_datetime_utc,
)
from app.services.reference_codes import next_student_reference_code
from app.services.student_credentials import ensure_student_qr_credential
from app.student_academics import (
    AcademicYear,
    AcademicYearCreate,
    AcademicYearPublic,
    AcademicYearsPublic,
    SectionRegistryPublic,
    SectionRegistryRow,
    StudentEnrollment,
    StudentEnrollmentCreate,
    StudentEnrollmentPublic,
    StudentEnrollmentUpdate,
    StudentRosterPublic,
    StudentRosterRow,
    StudentStatus,
)

router = APIRouter(prefix="/academic-registry", tags=["academic-registry"])


def _section_row_query() -> str:
    return """
        SELECT s.id, s.program_id, p.program_code, p.program_name,
               m.code AS major_code, m.name AS major_name, s.section_code,
               s.section_name, s.year_level, ay.id AS academic_year_id, ay.label AS academic_year,
               COUNT(DISTINCT CASE WHEN st.archived_at IS NULL THEN se.id END) AS enrolled,
               (
                   SELECT string_agg(
                              COALESCE(
                                  NULLIF(btrim(u.full_name), ''),
                                  NULLIF(btrim(concat_ws(' ', u.first_name, u.last_name)), ''),
                                  u.email
                              ),
                              ', '
                              ORDER BY u.last_name, u.first_name, u.email
                          )
                   FROM class_representative_assignments cra
                   JOIN "user" u ON u.id = cra.user_id
                   WHERE cra.section_id = s.id
                     AND cra.academic_year_id = ay.id
                     AND u.is_active
               ) AS class_representative
        FROM academic_sections s
        JOIN academic_programs p ON p.id = s.program_id
        JOIN academic_years ay ON ay.id = s.academic_year_id
        LEFT JOIN academic_section_majors sm ON sm.section_id = s.id
        LEFT JOIN academic_majors m ON m.id = sm.major_id
        LEFT JOIN student_enrollments se
          ON se.section_id = s.id
         AND se.academic_year_id = ay.id
         AND se.archived_at IS NULL
        LEFT JOIN students st ON st.id = se.student_id
        GROUP BY s.id, s.program_id, p.program_code, p.program_name,
                 m.code, m.name, s.section_code, s.section_name, s.year_level, ay.id, ay.label
        ORDER BY p.program_code, s.year_level, m.code NULLS FIRST, s.section_code
    """


@router.get(
    "/academic-years",
    response_model=AcademicYearsPublic,
    dependencies=[Depends(require_admin)],
)
def read_academic_years(session: SessionDep, _current_user: CurrentUser) -> Any:
    years = session.exec(select(AcademicYear).order_by(text("start_year DESC"))).all()
    return AcademicYearsPublic(
        data=[AcademicYearPublic.model_validate(year) for year in years],
        count=len(years),
    )


@router.post(
    "/academic-years",
    response_model=AcademicYearPublic,
    dependencies=[Depends(require_super_admin)],
)
def create_academic_year(
    *,
    session: SessionDep,
    _current_user: CurrentUser,
    academic_year_in: AcademicYearCreate,
) -> AcademicYear:
    if academic_year_in.end_year != academic_year_in.start_year + 1:
        raise HTTPException(
            status_code=422,
            detail="Academic year end_year must be exactly one year after start_year",
        )
    label = academic_year_in.label.strip()
    expected_label = f"{academic_year_in.start_year}-{academic_year_in.end_year}"
    if label != expected_label:
        raise HTTPException(
            status_code=422,
            detail="Academic year label must match start_year-end_year",
        )
    existing = session.exec(
        select(AcademicYear).where(AcademicYear.label == label)
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="Academic year already exists")
    academic_year = AcademicYear(
        label=label,
        start_year=academic_year_in.start_year,
        end_year=academic_year_in.end_year,
        is_current=False,
    )
    session.add(academic_year)
    session.commit()
    session.refresh(academic_year)
    return academic_year


@router.post(
    "/academic-years/{academic_year_id}/set-current",
    response_model=AcademicYearPublic,
    dependencies=[Depends(require_super_admin)],
)
def set_current_academic_year(
    *,
    session: SessionDep,
    _current_user: CurrentUser,
    academic_year_id: uuid.UUID,
) -> AcademicYear:
    academic_year = session.get(AcademicYear, academic_year_id)
    if not academic_year:
        raise HTTPException(status_code=404, detail="Academic year not found")

    session.connection().execute(
        text(
            "UPDATE academic_years SET is_current = false, updated_at = CURRENT_TIMESTAMP"
        )
    )
    academic_year.is_current = True
    academic_year.updated_at = get_datetime_utc()
    session.add(academic_year)
    session.commit()
    session.refresh(academic_year)
    return academic_year


@router.get("/sections", response_model=SectionRegistryPublic)
def read_sections(
    session: SessionDep,
    _current_user: CurrentUser,
    academic_year_id: uuid.UUID | None = None,
) -> Any:
    if not _current_user.is_superuser and _current_user.role not in (
        UserRole.super_admin,
        UserRole.admin,
        UserRole.class_representative,
    ):
        raise HTTPException(
            status_code=403,
            detail="Administrator or assigned Class Representative access is required",
        )
    if _current_user.role == UserRole.class_representative:
        assignment = class_rep_assignment(session, _current_user, academic_year_id)
        if not assignment:
            raise HTTPException(
                status_code=403, detail="No Class Representative assignment found"
            )
        academic_year_id = assignment["academic_year_id"]
        query = _section_row_query().replace(
            "GROUP BY s.id,",
            "WHERE s.id = :section_id AND ay.id = :academic_year_id\n        GROUP BY s.id,",
        )
        rows = (
            session.connection()
            .execute(
                text(query),
                {
                    "section_id": assignment["section_id"],
                    "academic_year_id": academic_year_id,
                },
            )
            .mappings()
            .all()
        )
        return SectionRegistryPublic(
            data=[SectionRegistryRow(**dict(row)) for row in rows], count=len(rows)
        )

    query = _section_row_query()
    if academic_year_id:
        query = query.replace(
            "GROUP BY s.id,",
            "WHERE ay.id = :academic_year_id\n        GROUP BY s.id,",
        )
        rows = (
            session.connection()
            .execute(text(query), {"academic_year_id": academic_year_id})
            .mappings()
            .all()
        )
    else:
        rows = session.connection().execute(text(query)).mappings().all()
    return SectionRegistryPublic(
        data=[SectionRegistryRow(**dict(row)) for row in rows], count=len(rows)
    )


@router.get("/sections/{section_id}/students", response_model=StudentRosterPublic)
def read_section_students(
    session: SessionDep,
    _current_user: CurrentUser,
    section_id: uuid.UUID,
    include_archived: bool = False,
) -> Any:
    if not _current_user.is_superuser and _current_user.role not in (
        UserRole.super_admin,
        UserRole.admin,
        UserRole.class_representative,
    ):
        raise HTTPException(
            status_code=403,
            detail="Administrator or assigned Class Representative access is required",
        )
    if _current_user.role == UserRole.class_representative:
        assignment = class_rep_assignment(session, _current_user)
        if not assignment or assignment["section_id"] != section_id:
            raise HTTPException(
                status_code=403, detail="Section is outside your assignment"
            )
    if include_archived and not (
        _current_user.is_superuser
        or _current_user.role in (UserRole.super_admin, UserRole.admin)
    ):
        raise HTTPException(
            status_code=403,
            detail="Archived student records are restricted to administrators",
        )
    archived_filter = "" if include_archived else "AND s.archived_at IS NULL"
    enrollment_archived_filter = (
        "" if include_archived else "AND se.archived_at IS NULL"
    )
    rows = (
        session.connection()
        .execute(
            text(f"""
        SELECT s.id, s.student_number, p.last_name, p.first_name, p.middle_name,
               p.name_extension AS extension, p.email, p.contact_number,
               se.student_status, se.id AS enrollment_id,
               EXISTS (SELECT 1 FROM attendees a JOIN attendee_credentials c ON c.attendee_id=a.id WHERE a.person_id=s.person_id AND CAST(c.credential_type AS TEXT)='nfc' AND c.is_active=true) AS nfc_registered,
               EXISTS (SELECT 1 FROM attendees a JOIN attendee_credentials c ON c.attendee_id=a.id WHERE a.person_id=s.person_id AND CAST(c.credential_type AS TEXT)='qr' AND c.is_active=true) AS qr_registered
        FROM student_enrollments se JOIN students s ON s.id=se.student_id JOIN people p ON p.id=s.person_id
        WHERE se.section_id=:section_id
          AND se.academic_year_id = (
              SELECT academic_year_id FROM academic_sections WHERE id=:section_id
          )
          {enrollment_archived_filter}
          {archived_filter}
        ORDER BY p.last_name, p.first_name, s.student_number
    """),
            {"section_id": section_id},
        )
        .mappings()
        .all()
    )
    return StudentRosterPublic(
        data=[StudentRosterRow(**dict(row)) for row in rows], count=len(rows)
    )


@router.get("/students/{student_id}")
def read_student_details(
    session: SessionDep,
    _current_user: CurrentUser,
    student_id: uuid.UUID,
    section_id: uuid.UUID | None = None,
    academic_year_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    if not _current_user.is_superuser and _current_user.role not in (
        UserRole.super_admin,
        UserRole.admin,
        UserRole.class_representative,
    ):
        raise HTTPException(
            status_code=403,
            detail="Administrator or assigned Class Representative access is required",
        )
    if _current_user.role == UserRole.class_representative:
        assignment = class_rep_assignment(session, _current_user, academic_year_id)
        if not assignment:
            raise HTTPException(
                status_code=403, detail="No Class Representative assignment found"
            )
        academic_year_id = assignment["academic_year_id"]
        if section_id is not None and section_id != assignment["section_id"]:
            raise HTTPException(
                status_code=403,
                detail="Section is outside your assigned section",
            )
        section_id = assignment["section_id"]
        allowed = (
            session.connection()
            .execute(
                text("""
                SELECT 1
                FROM student_enrollments
                WHERE student_id = :student_id
                  AND section_id = :section_id
                  AND academic_year_id = :academic_year_id
                  AND archived_at IS NULL
                LIMIT 1
            """),
                {
                    "student_id": student_id,
                    "section_id": assignment["section_id"],
                    "academic_year_id": assignment["academic_year_id"],
                },
            )
            .first()
        )
        if not allowed:
            raise HTTPException(
                status_code=403, detail="Student is outside your assigned section"
            )

    section_filter = " AND se.section_id=:section_id" if section_id is not None else ""
    year_filter = (
        " AND se.academic_year_id=:academic_year_id"
        if academic_year_id is not None
        else ""
    )
    parameters = {"id": student_id}
    if section_id is not None:
        parameters["section_id"] = section_id
    if academic_year_id is not None:
        parameters["academic_year_id"] = academic_year_id
    row = (
        session.connection()
        .execute(
            text(f"""
        SELECT s.id, s.student_number, p.first_name, p.middle_name, p.last_name, p.name_extension,
               p.email, p.contact_number, se.id AS enrollment_id, se.student_status, se.section_id, se.academic_year_id,
               EXISTS (SELECT 1 FROM attendees a JOIN attendee_credentials c ON c.attendee_id=a.id WHERE a.person_id=s.person_id AND CAST(c.credential_type AS TEXT)='nfc' AND c.is_active=true) AS nfc_registered,
               EXISTS (SELECT 1 FROM attendees a JOIN attendee_credentials c ON c.attendee_id=a.id WHERE a.person_id=s.person_id AND CAST(c.credential_type AS TEXT)='qr' AND c.is_active=true) AS qr_registered,
               (SELECT c.credential_value FROM attendees a JOIN attendee_credentials c ON c.attendee_id=a.id WHERE a.person_id=s.person_id AND CAST(c.credential_type AS TEXT)='qr' AND c.is_active=true ORDER BY c.created_at ASC LIMIT 1) AS qr_credential_value,
               (SELECT c.credential_value FROM attendees a JOIN attendee_credentials c ON c.attendee_id=a.id WHERE a.person_id=s.person_id AND CAST(c.credential_type AS TEXT)='nfc' AND c.is_active=true ORDER BY c.created_at ASC LIMIT 1) AS nfc_credential_value
        FROM students s JOIN people p ON p.id=s.person_id
        LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.archived_at IS NULL
        WHERE s.id=:id AND s.archived_at IS NULL{section_filter}{year_filter}
        ORDER BY se.created_at DESC NULLS LAST LIMIT 1
    """),
            parameters,
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Student not found")
    return dict(row)


@router.post("/students")
def create_student_in_section(
    *,
    session: SessionDep,
    _current_user: CurrentUser,
    payload: dict[str, Any],
) -> dict[str, Any]:
    if not _current_user.is_superuser and _current_user.role not in (
        UserRole.super_admin,
        UserRole.admin,
        UserRole.class_representative,
    ):
        raise HTTPException(
            status_code=403,
            detail="Administrator or assigned Class Representative access is required",
        )
    required = {
        "student_number",
        "first_name",
        "last_name",
        "section_id",
        "academic_year_id",
    }
    if not required.issubset(payload):
        raise HTTPException(
            status_code=422, detail=f"Required fields: {', '.join(sorted(required))}"
        )

    section_id = uuid.UUID(str(payload["section_id"]))
    academic_year_id = uuid.UUID(str(payload["academic_year_id"]))
    section = session.get(AcademicSection, section_id)
    year = session.get(AcademicYear, academic_year_id)
    if not section or not year or section.academic_year_id != academic_year_id:
        raise HTTPException(
            status_code=404, detail="Section or academic year not found"
        )
    if _current_user.role == UserRole.class_representative:
        assignment = class_rep_assignment(session, _current_user, academic_year_id)
        if not assignment or assignment["section_id"] != section_id:
            raise HTTPException(
                status_code=403,
                detail="Section is outside your assigned section",
            )

    student_number = str(payload["student_number"]).strip()
    if not student_number:
        raise HTTPException(status_code=422, detail="Student number is required")
    if (
        session.connection()
        .execute(
            text("SELECT 1 FROM students WHERE student_number=:student_number"),
            {"student_number": student_number},
        )
        .first()
    ):
        raise HTTPException(
            status_code=409, detail="A student with this student number already exists"
        )

    status_value = str(payload.get("student_status", "regular"))
    try:
        student_status = StudentStatus(status_value)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Invalid student status") from exc

    person = Person(
        first_name=str(payload["first_name"]).strip(),
        middle_name=str(payload.get("middle_name") or "").strip() or None,
        last_name=str(payload["last_name"]).strip(),
        name_extension=str(payload.get("name_extension") or "").strip() or None,
        email=str(payload.get("email") or "").strip() or None,
        contact_number=str(payload.get("contact_number") or "").strip() or None,
    )
    session.add(person)
    session.flush()

    student = Student(
        person_id=person.id,
        student_number=student_number,
        section_id=section_id,
        academic_status=AcademicStatus.irregular
        if student_status == StudentStatus.irregular
        else AcademicStatus.regular,
        reference_code=next_student_reference_code(session),
    )
    session.add(student)
    session.flush()

    enrollment = StudentEnrollment(
        student_id=student.id,
        academic_year_id=academic_year_id,
        section_id=section_id,
        student_status=student_status,
    )
    session.add(enrollment)
    session.flush()
    ensure_student_qr_credential(session, student)
    session.commit()
    return read_student_details(
        session,
        _current_user,
        student.id,
        section_id=section_id,
        academic_year_id=academic_year_id,
    )


@router.patch("/students/{student_id}")
def update_student_details(
    *,
    session: SessionDep,
    _current_user: CurrentUser,
    student_id: uuid.UUID,
    payload: dict[str, Any],
    academic_year_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    if not _current_user.is_superuser and _current_user.role not in (
        UserRole.super_admin,
        UserRole.admin,
        UserRole.class_representative,
    ):
        raise HTTPException(
            status_code=403,
            detail="Administrator or assigned Class Representative access is required",
        )
    if _current_user.role == UserRole.class_representative:
        assignment = class_rep_assignment(session, _current_user, academic_year_id)
        if not assignment:
            raise HTTPException(
                status_code=403, detail="No Class Representative assignment found"
            )
        academic_year_id = assignment["academic_year_id"]
        allowed = (
            session.connection()
            .execute(
                text("""
                SELECT 1 FROM student_enrollments
                WHERE student_id=:student_id
                  AND section_id=:section_id
                  AND academic_year_id=:academic_year_id
                  AND archived_at IS NULL
                LIMIT 1
            """),
                {
                    "student_id": student_id,
                    "section_id": assignment["section_id"],
                    "academic_year_id": assignment["academic_year_id"],
                },
            )
            .first()
        )
        if not allowed:
            raise HTTPException(
                status_code=403, detail="Student is outside your assigned section"
            )
        if payload.get("enrollment_id") is not None:
            try:
                enrollment_id = uuid.UUID(str(payload["enrollment_id"]))
            except (ValueError, TypeError, AttributeError) as exc:
                raise HTTPException(
                    status_code=422, detail="Invalid enrollment ID"
                ) from exc
            enrollment_allowed = (
                session.connection()
                .execute(
                    text("""
                    SELECT 1
                    FROM student_enrollments
                    WHERE id = :enrollment_id
                      AND student_id = :student_id
                      AND section_id = :section_id
                      AND academic_year_id = :academic_year_id
                      AND archived_at IS NULL
                    LIMIT 1
                """),
                    {
                        "enrollment_id": enrollment_id,
                        "student_id": student_id,
                        "section_id": assignment["section_id"],
                        "academic_year_id": assignment["academic_year_id"],
                    },
                )
                .first()
            )
            if not enrollment_allowed:
                raise HTTPException(
                    status_code=403,
                    detail="Enrollment is outside your assigned section and academic year",
                )
        if payload.get("section_id") and str(payload["section_id"]) != str(
            assignment["section_id"]
        ):
            raise HTTPException(
                status_code=403,
                detail="Class Representatives cannot move students between sections",
            )

    row = (
        session.connection()
        .execute(
            text("SELECT person_id FROM students WHERE id=:id AND archived_at IS NULL"),
            {"id": student_id},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Student not found")
    person_fields = {
        "first_name",
        "middle_name",
        "last_name",
        "name_extension",
        "email",
        "contact_number",
    }
    person_updates = {k: payload[k] for k in person_fields if k in payload}
    if person_updates:
        assignments = ", ".join(f"{key} = :{key}" for key in person_updates)
        session.connection().execute(
            text(
                f"UPDATE people SET {assignments}, updated_at=CURRENT_TIMESTAMP WHERE id=:person_id"
            ),
            {**person_updates, "person_id": row["person_id"]},
        )
    if "student_number" in payload:
        duplicate = (
            session.connection()
            .execute(
                text("SELECT 1 FROM students WHERE student_number=:number AND id<>:id"),
                {"number": payload["student_number"], "id": student_id},
            )
            .first()
        )
        if duplicate:
            raise HTTPException(
                status_code=409,
                detail="A student with this student number already exists",
            )
        session.connection().execute(
            text(
                "UPDATE students SET student_number=:number, updated_at=CURRENT_TIMESTAMP WHERE id=:id"
            ),
            {"number": payload["student_number"], "id": student_id},
        )
    if "enrollment_id" in payload:
        updates: dict[str, Any] = {}
        if payload.get("section_id"):
            updates["section_id"] = uuid.UUID(str(payload["section_id"]))
        if payload.get("student_status"):
            updates["student_status"] = str(payload["student_status"])
        if updates:
            assignments = ", ".join(f"{key} = :{key}" for key in updates)
            session.connection().execute(
                text(
                    f"UPDATE student_enrollments SET {assignments}, updated_at=CURRENT_TIMESTAMP WHERE id=:enrollment_id AND student_id=:student_id"
                ),
                {
                    **updates,
                    "enrollment_id": uuid.UUID(str(payload["enrollment_id"])),
                    "student_id": student_id,
                },
            )
    session.commit()
    return read_student_details(
        session,
        _current_user,
        student_id,
        academic_year_id=academic_year_id,
    )


@router.post(
    "/enrollments",
    response_model=StudentEnrollmentPublic,
    dependencies=[Depends(require_admin)],
)
def create_enrollment(
    *,
    session: SessionDep,
    _current_user: CurrentUser,
    enrollment_in: StudentEnrollmentCreate,
) -> Any:
    student = session.get(Student, enrollment_in.student_id)
    section = session.get(AcademicSection, enrollment_in.section_id)
    year = session.get(AcademicYear, enrollment_in.academic_year_id)
    if not student or not section or not year:
        raise HTTPException(
            status_code=404, detail="Student, section, or academic year not found"
        )
    if section.academic_year_id != enrollment_in.academic_year_id:
        raise HTTPException(
            status_code=422,
            detail="Section does not belong to the selected academic year",
        )
    existing = session.exec(
        select(StudentEnrollment).where(
            StudentEnrollment.student_id == enrollment_in.student_id,
            StudentEnrollment.academic_year_id == enrollment_in.academic_year_id,
        )
    ).first()
    if existing:
        if existing.archived_at is None:
            raise HTTPException(
                status_code=409,
                detail="Student is already enrolled for this academic year",
            )
        existing.section_id = enrollment_in.section_id
        existing.student_status = enrollment_in.student_status
        existing.archived_at = None
        existing.updated_at = get_datetime_utc()
        session.add(existing)
        session.flush()
        latest_section_id = (
            session.connection()
            .execute(
                text("""
                SELECT se.section_id
                FROM student_enrollments se
                JOIN academic_years ay ON ay.id = se.academic_year_id
                WHERE se.student_id = :student_id
                  AND se.archived_at IS NULL
                ORDER BY ay.start_year DESC, se.created_at DESC
                LIMIT 1
            """),
                {"student_id": student.id},
            )
            .scalar_one_or_none()
        )
        student.section_id = latest_section_id
        student.updated_at = get_datetime_utc()
        session.add(student)
        session.commit()
        session.refresh(existing)
        return existing
    enrollment = StudentEnrollment.model_validate(enrollment_in)
    session.add(enrollment)
    session.commit()
    session.refresh(enrollment)
    return enrollment


@router.patch(
    "/enrollments/{enrollment_id}",
    response_model=StudentEnrollmentPublic,
    dependencies=[Depends(require_admin)],
)
def update_enrollment(
    *,
    session: SessionDep,
    _current_user: CurrentUser,
    enrollment_id: uuid.UUID,
    enrollment_in: StudentEnrollmentUpdate,
) -> Any:
    enrollment = session.get(StudentEnrollment, enrollment_id)
    if not enrollment:
        raise HTTPException(status_code=404, detail="Enrollment not found")
    updates = enrollment_in.model_dump(exclude_unset=True)
    if "section_id" in updates and updates["section_id"] is not None:
        section = session.get(AcademicSection, updates["section_id"])
        if not section:
            raise HTTPException(status_code=404, detail="Academic section not found")
        if section.academic_year_id != enrollment.academic_year_id:
            raise HTTPException(
                status_code=422,
                detail="Section does not belong to the enrollment's academic year",
            )
    enrollment.sqlmodel_update(updates)
    session.add(enrollment)
    session.commit()
    session.refresh(enrollment)
    return enrollment


@router.post(
    "/sections",
    response_model=SectionRegistryRow,
    dependencies=[Depends(require_admin)],
)
def create_section(
    *, session: SessionDep, _current_user: CurrentUser, payload: dict[str, Any]
) -> Any:
    required = {"program_id", "academic_year_id", "year_level", "section_code"}
    if not required.issubset(payload):
        raise HTTPException(
            status_code=422, detail=f"Required fields: {', '.join(sorted(required))}"
        )
    program_id = uuid.UUID(str(payload["program_id"]))
    academic_year_id = uuid.UUID(str(payload["academic_year_id"]))
    major_id = uuid.UUID(str(payload["major_id"])) if payload.get("major_id") else None
    year_level = str(payload["year_level"])
    section_code = str(payload["section_code"]).strip().upper()
    year = session.get(AcademicYear, academic_year_id)
    if not year:
        raise HTTPException(status_code=404, detail="Academic year not found")
    if major_id:
        major = session.get(AcademicMajor, major_id)
        if (
            not major
            or major.program_id != program_id
            or year_level not in {"3rd Year", "4th Year"}
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid major for the selected course and year level",
            )
    elif year_level in {"3rd Year", "4th Year"}:
        raise HTTPException(
            status_code=400,
            detail="A major is required for third- and fourth-year sections",
        )
    if (
        not session.connection()
        .execute(
            text("SELECT 1 FROM academic_programs WHERE id=:id"), {"id": program_id}
        )
        .first()
    ):
        raise HTTPException(status_code=404, detail="Course not found")
    section_id = uuid.uuid4()
    try:
        session.connection().execute(
            text(
                "INSERT INTO academic_sections (id, program_id, year_level, section_name, academic_year, academic_year_id, section_code, created_at, updated_at) VALUES (:id,:program_id,:year_level,:section_code,:academic_year,:academic_year_id,:section_code,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)"
            ),
            {
                "id": section_id,
                "program_id": program_id,
                "year_level": year_level,
                "section_code": section_code,
                "academic_year": year.label,
                "academic_year_id": academic_year_id,
            },
        )
        if major_id:
            session.connection().execute(
                text(
                    "INSERT INTO academic_section_majors (id, section_id, major_id, created_at, updated_at) VALUES (:id,:section_id,:major_id,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)"
                ),
                {"id": uuid.uuid4(), "section_id": section_id, "major_id": major_id},
            )
        session.commit()
    except Exception:
        session.rollback()
        raise HTTPException(
            status_code=409,
            detail="Unable to create section. Check for a duplicate section.",
        )
    return _get_section(session, section_id)


@router.patch(
    "/sections/{section_id}",
    response_model=SectionRegistryRow,
    dependencies=[Depends(require_admin)],
)
def update_section(
    *,
    session: SessionDep,
    _current_user: CurrentUser,
    section_id: uuid.UUID,
    payload: dict[str, Any],
) -> Any:
    section = session.get(AcademicSection, section_id)
    if not section:
        raise HTTPException(status_code=404, detail="Academic section not found")
    allowed = {
        "program_id",
        "academic_year_id",
        "year_level",
        "section_code",
        "major_id",
    }
    unknown = set(payload) - allowed
    if unknown:
        raise HTTPException(
            status_code=422, detail=f"Unknown fields: {', '.join(sorted(unknown))}"
        )
    current_year_id = (
        session.connection()
        .execute(
            text("SELECT academic_year_id FROM academic_sections WHERE id=:id"),
            {"id": section_id},
        )
        .scalar_one()
    )
    current_section_code = (
        session.connection()
        .execute(
            text("SELECT section_code FROM academic_sections WHERE id=:id"),
            {"id": section_id},
        )
        .scalar_one()
    )
    values = {
        "program_id": uuid.UUID(str(payload.get("program_id", section.program_id))),
        "academic_year_id": uuid.UUID(str(payload.get("academic_year_id")))
        if payload.get("academic_year_id")
        else current_year_id,
        "year_level": str(payload.get("year_level", section.year_level)),
        "section_code": str(payload.get("section_code", current_section_code))
        .strip()
        .upper(),
    }
    major_id = uuid.UUID(str(payload["major_id"])) if payload.get("major_id") else None
    if values["year_level"] in {"3rd Year", "4th Year"} and not major_id:
        major_id = (
            session.connection()
            .execute(
                text(
                    "SELECT major_id FROM academic_section_majors WHERE section_id=:id"
                ),
                {"id": section_id},
            )
            .scalar_one_or_none()
        )
    if values["year_level"] in {"3rd Year", "4th Year"} and not major_id:
        raise HTTPException(
            status_code=400,
            detail="A major is required for third- and fourth-year sections",
        )
    if major_id:
        major = session.get(AcademicMajor, major_id)
        if not major or major.program_id != values["program_id"]:
            raise HTTPException(
                status_code=400, detail="Major does not belong to the selected course"
            )
    year = session.get(AcademicYear, values["academic_year_id"])
    if not year:
        raise HTTPException(status_code=404, detail="Academic year not found")
    if values["academic_year_id"] != current_year_id:
        has_enrollments = (
            session.connection()
            .execute(
                text("SELECT 1 FROM student_enrollments WHERE section_id=:id LIMIT 1"),
                {"id": section_id},
            )
            .first()
        )
        has_assignments = (
            session.connection()
            .execute(
                text(
                    "SELECT 1 FROM class_representative_assignments WHERE section_id=:id LIMIT 1"
                ),
                {"id": section_id},
            )
            .first()
        )
        if has_enrollments or has_assignments:
            raise HTTPException(
                status_code=409,
                detail=(
                    "Cannot change the academic year of a section that has "
                    "enrollments or Class Representative assignments"
                ),
            )
    session.connection().execute(
        text(
            "UPDATE academic_sections SET program_id=:program_id, year_level=:year_level, section_code=:section_code, section_name=:section_code, academic_year_id=:academic_year_id, academic_year=:academic_year, updated_at=CURRENT_TIMESTAMP WHERE id=:id"
        ),
        {**values, "academic_year": year.label, "id": section_id},
    )
    session.connection().execute(
        text("DELETE FROM academic_section_majors WHERE section_id=:id"),
        {"id": section_id},
    )
    if major_id:
        session.connection().execute(
            text(
                "INSERT INTO academic_section_majors (id, section_id, major_id, created_at, updated_at) VALUES (:id,:section_id,:major_id,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)"
            ),
            {"id": uuid.uuid4(), "section_id": section_id, "major_id": major_id},
        )
    session.commit()
    return _get_section(session, section_id)


def _get_section(session: SessionDep, section_id: uuid.UUID) -> SectionRegistryRow:
    base_query = _section_row_query().replace(
        "ORDER BY p.program_code, s.year_level, m.code NULLS FIRST, s.section_code", ""
    )
    row = (
        session.connection()
        .execute(
            text(f"SELECT * FROM ({base_query}) section_rows WHERE id=:section_id"),
            {"section_id": section_id},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Academic section not found")
    return SectionRegistryRow(**dict(row))
