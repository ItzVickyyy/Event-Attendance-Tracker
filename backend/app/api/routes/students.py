import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlmodel import col, func, or_, select

from app.api.deps import CurrentUser, SessionDep, class_rep_assignment, require_admin
from app.api.routes.roster import _section_by_student_id
from app.models import (
    AcademicSection,
    AcademicStatus,
    Attendee,
    Person,
    Student,
    StudentCreate,
    StudentPublic,
    StudentsPublic,
    StudentUpdate,
    UserRole,
    get_datetime_utc,
)
from app.services.reference_codes import next_student_reference_code
from app.services.student_credentials import ensure_student_qr_credential
from app.student_academics import StudentEnrollment

router = APIRouter(prefix="/students", tags=["students"])


def _ensure_class_rep_student_access(
    session: SessionDep,
    current_user: CurrentUser,
    student_id: uuid.UUID,
    academic_year_id: uuid.UUID | None = None,
) -> None:
    if current_user.is_superuser or current_user.role in (
        UserRole.super_admin,
        UserRole.admin,
    ):
        return
    if current_user.role != UserRole.class_representative:
        raise HTTPException(
            status_code=403,
            detail="Administrator or assigned Class Representative access is required",
        )
    assignment = class_rep_assignment(session, current_user, academic_year_id)
    if not assignment:
        raise HTTPException(
            status_code=403, detail="No Class Representative assignment found"
        )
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


@router.get("/", response_model=StudentsPublic)
def read_students(
    session: SessionDep,
    _current_user: CurrentUser,
    section_id: uuid.UUID | None = None,
    person_id: uuid.UUID | None = None,
    skip: int = 0,
    limit: int = 100,
    search: str | None = None,
    academic_status: AcademicStatus | None = None,
    academic_year_id: uuid.UUID | None = None,
) -> Any:
    """Students, by student number. `search` takes words: each must match the
    student number or a part of the name, so "Casey Learner" finds Casey R. Learner.
    `section_label` is the enrollment of `academic_year_id` (else the newest one).
    """
    if not _current_user.is_superuser and _current_user.role not in (
        UserRole.super_admin,
        UserRole.admin,
        UserRole.class_representative,
    ):
        raise HTTPException(
            status_code=403,
            detail="Administrator or assigned Class Representative access is required",
        )
    count_statement = (
        select(func.count())
        .select_from(Student)
        .where(text("students.archived_at IS NULL"))
    )
    statement = (
        select(Student, Person, Attendee)
        .join(Person, col(Student.person_id) == Person.id)
        .join(Attendee, col(Attendee.person_id) == Person.id, isouter=True)
        .where(text("students.archived_at IS NULL"))
    )

    if _current_user.role.value == "class_representative":
        assignment = class_rep_assignment(session, _current_user)
        if not assignment:
            raise HTTPException(
                status_code=403, detail="No Class Representative assignment found"
            )
        section_id = assignment["section_id"]
    if section_id:
        section = session.get(AcademicSection, section_id)
        enrollment_join = col(StudentEnrollment.student_id) == col(Student.id)
        count_statement = count_statement.join(
            StudentEnrollment, enrollment_join
        ).where(StudentEnrollment.section_id == section_id)
        statement = statement.join(StudentEnrollment, enrollment_join).where(
            StudentEnrollment.section_id == section_id
        )
        count_statement = count_statement.where(
            col(StudentEnrollment.archived_at).is_(None)
        )
        statement = statement.where(col(StudentEnrollment.archived_at).is_(None))
        if section:
            count_statement = count_statement.where(
                StudentEnrollment.academic_year_id == section.academic_year_id
            )
            statement = statement.where(
                StudentEnrollment.academic_year_id == section.academic_year_id
            )

    if person_id:
        count_statement = count_statement.where(col(Student.person_id) == person_id)
        statement = statement.where(col(Student.person_id) == person_id)

    if academic_status:
        count_statement = count_statement.where(
            col(Student.academic_status) == academic_status
        )
        statement = statement.where(col(Student.academic_status) == academic_status)

    words = (search or "").split()
    if words:
        count_statement = count_statement.join(Person, isouter=True)
    for word in words:
        escaped = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{escaped}%"
        word_matches = or_(
            col(Student.student_number).ilike(pattern, escape="\\"),
            col(Person.first_name).ilike(pattern, escape="\\"),
            col(Person.middle_name).ilike(pattern, escape="\\"),
            col(Person.last_name).ilike(pattern, escape="\\"),
        )
        count_statement = count_statement.where(word_matches)
        statement = statement.where(word_matches)

    count = session.exec(count_statement).one()
    statement = (
        statement.order_by(col(Student.student_number).asc()).offset(skip).limit(limit)
    )
    rows = session.exec(statement).all()
    sections = _section_by_student_id(
        session, {student.id for student, _person, _attendee in rows}, academic_year_id
    )
    return StudentsPublic(
        data=[
            StudentPublic(
                **student.model_dump(),
                person_name=" ".join(
                    part
                    for part in (
                        person.first_name,
                        person.middle_name,
                        person.last_name,
                    )
                    if part and part.strip()
                ),
                email=person.email,
                attendee_id=attendee.id if attendee else None,
                section_label=sections.get(student.id),
            )
            for student, person, attendee in rows
        ],
        count=count,
    )


@router.post("/", response_model=StudentPublic, dependencies=[Depends(require_admin)])
def create_student(
    *, session: SessionDep, _current_user: CurrentUser, student_in: StudentCreate
) -> Any:
    person = session.get(Person, student_in.person_id)
    if not person:
        raise HTTPException(status_code=404, detail="Person not found")

    existing_person = session.exec(
        select(Student).where(Student.person_id == student_in.person_id)
    ).first()
    if existing_person:
        raise HTTPException(
            status_code=400,
            detail="A student record already exists for this person.",
        )

    existing_number = session.exec(
        select(Student).where(Student.student_number == student_in.student_number)
    ).first()
    if existing_number:
        raise HTTPException(
            status_code=400,
            detail="A student with this student number already exists.",
        )

    if student_in.section_id:
        section = session.get(AcademicSection, student_in.section_id)
        if not section:
            raise HTTPException(status_code=404, detail="Academic section not found")

    student = Student.model_validate(student_in)
    student.reference_code = next_student_reference_code(session)
    session.add(student)
    session.flush()
    ensure_student_qr_credential(session, student)
    session.commit()
    session.refresh(student)
    return student


@router.get("/{student_id}", response_model=StudentPublic)
def read_student(
    session: SessionDep, _current_user: CurrentUser, student_id: uuid.UUID
) -> Any:
    _ensure_class_rep_student_access(session, _current_user, student_id)
    student = session.get(Student, student_id)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    archived = (
        session.connection()
        .execute(
            text("SELECT archived_at FROM students WHERE id = :id"), {"id": student_id}
        )
        .scalar_one_or_none()
    )
    if archived is not None:
        raise HTTPException(status_code=404, detail="Student not found")
    return student


@router.patch("/{student_id}", response_model=StudentPublic)
def update_student(
    *,
    session: SessionDep,
    _current_user: CurrentUser,
    student_id: uuid.UUID,
    student_in: StudentUpdate,
) -> Any:
    _ensure_class_rep_student_access(session, _current_user, student_id)
    student = session.get(Student, student_id)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    archived = (
        session.connection()
        .execute(
            text("SELECT archived_at FROM students WHERE id = :id"), {"id": student_id}
        )
        .scalar_one_or_none()
    )
    if archived is not None:
        raise HTTPException(status_code=404, detail="Student is archived")

    update_dict = student_in.model_dump(exclude_unset=True)

    if _current_user.role == UserRole.class_representative and {
        "person_id",
        "student_number",
    }.intersection(update_dict):
        raise HTTPException(
            status_code=403,
            detail="Class Representatives cannot change student identity fields",
        )

    if (
        "student_number" in update_dict
        and update_dict["student_number"] != student.student_number
    ):
        existing = session.exec(
            select(Student).where(
                col(Student.student_number) == update_dict["student_number"],
                col(Student.id) != student_id,
            )
        ).first()
        if existing:
            raise HTTPException(
                status_code=400,
                detail="A student with this student number already exists.",
            )

    if (
        _current_user.role.value == "class_representative"
        and "section_id" in update_dict
    ):
        if update_dict["section_id"] != student.section_id:
            raise HTTPException(
                status_code=403,
                detail="Class Representatives cannot move students between sections",
            )

    if "section_id" in update_dict and update_dict["section_id"] is not None:
        section = session.get(AcademicSection, update_dict["section_id"])
        if not section:
            raise HTTPException(status_code=404, detail="Academic section not found")

    if "person_id" in update_dict and update_dict["person_id"] != student.person_id:
        person = session.get(Person, update_dict["person_id"])
        if not person:
            raise HTTPException(status_code=404, detail="Person not found")
        existing_person = session.exec(
            select(Student).where(
                col(Student.person_id) == update_dict["person_id"],
                col(Student.id) != student_id,
            )
        ).first()
        if existing_person:
            raise HTTPException(
                status_code=400,
                detail="A student record already exists for this person.",
            )

    student.sqlmodel_update(update_dict)
    student.updated_at = get_datetime_utc()
    session.add(student)
    session.commit()
    session.refresh(student)
    return student


@router.delete("/{student_id}")
def delete_student(
    session: SessionDep,
    _current_user: CurrentUser,
    student_id: uuid.UUID,
    academic_year_id: uuid.UUID | None = None,
) -> dict[str, str]:
    _ensure_class_rep_student_access(
        session, _current_user, student_id, academic_year_id
    )
    student = session.get(Student, student_id)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    if _current_user.role == UserRole.class_representative:
        assignment = class_rep_assignment(session, _current_user, academic_year_id)
        if not assignment:
            raise HTTPException(
                status_code=403, detail="No Class Representative assignment found"
            )
        enrollment = session.exec(
            select(StudentEnrollment).where(
                StudentEnrollment.student_id == student_id,
                StudentEnrollment.section_id == assignment["section_id"],
                StudentEnrollment.academic_year_id == assignment["academic_year_id"],
                col(StudentEnrollment.archived_at).is_(None),
            )
        ).first()
        if not enrollment:
            raise HTTPException(status_code=404, detail="Student enrollment not found")
        now = get_datetime_utc()
        enrollment.archived_at = now
        enrollment.updated_at = now
        session.add(enrollment)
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
                {"student_id": student_id},
            )
            .scalar_one_or_none()
        )
        student.section_id = latest_section_id
        student.updated_at = now
        session.add(student)
        session.commit()
        return {"message": "Student archived from your section successfully"}

    session.connection().execute(
        text(
            "UPDATE students SET archived_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = :id AND archived_at IS NULL"
        ),
        {"id": student_id},
    )
    session.commit()
    return {"message": "Student archived successfully"}
