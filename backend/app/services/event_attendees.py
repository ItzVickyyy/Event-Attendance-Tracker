"""Who is on an event's list, kept up to date by the system.

An event with no chosen sections is for everyone: every student who is not
archived. An event with chosen sections is for the students enrolled in them.
"""

import uuid

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert
from sqlmodel import Session

from app.models import Event, EventRegistration, EventStatus


def add_expected_students(session: Session, event: Event) -> None:
    """Register every expected student who has no registration yet.

    Existing registrations, cancelled ones included, are left as they are.
    A closed event keeps the list it closed with. The caller commits.
    """
    if event.status == EventStatus.closed:
        return
    sections = list(event.eligible_section_ids or [])
    attendee_ids: list[uuid.UUID] = [
        row.id
        for row in session.connection().execute(
            text(
                """
                SELECT a.id
                FROM attendees a
                JOIN students s ON s.person_id = a.person_id
                WHERE s.archived_at IS NULL
                  AND (:everyone OR EXISTS (
                        SELECT 1 FROM student_enrollments se
                        WHERE se.student_id = s.id
                          AND se.archived_at IS NULL
                          AND CAST(se.section_id AS text) = ANY(:sections)
                  ))
                  AND NOT EXISTS (
                        SELECT 1 FROM event_registrations r
                        WHERE r.event_id = :event_id AND r.attendee_id = a.id
                  )
                """
            ),
            {"everyone": not sections, "sections": sections, "event_id": event.id},
        )
    ]
    if not attendee_ids:
        return
    # Two devices can download a roster at the same moment.
    session.connection().execute(
        insert(EventRegistration).on_conflict_do_nothing(
            index_elements=["event_id", "attendee_id"]
        ),
        [
            EventRegistration(event_id=event.id, attendee_id=attendee_id).model_dump()
            for attendee_id in attendee_ids
        ],
    )


def remove_students_outside_sections(session: Session, event: Event) -> None:
    """After sections are chosen, drop students outside them from the list.

    Anyone with an attendance record stays, and so do non-students. The caller
    commits.
    """
    sections = list(event.eligible_section_ids or [])
    if event.status == EventStatus.closed or not sections:
        return
    session.connection().execute(
        text(
            """
            DELETE FROM event_registrations r
            USING attendees a, students s
            WHERE r.event_id = :event_id
              AND r.attendee_id = a.id
              AND s.person_id = a.person_id
              AND NOT EXISTS (
                    SELECT 1 FROM student_enrollments se
                    WHERE se.student_id = s.id
                      AND se.archived_at IS NULL
                      AND CAST(se.section_id AS text) = ANY(:sections)
              )
              AND NOT EXISTS (
                    SELECT 1 FROM attendance t WHERE t.registration_id = r.id
              )
            """
        ),
        {"event_id": event.id, "sections": sections},
    )
