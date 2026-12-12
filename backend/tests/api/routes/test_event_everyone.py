from fastapi.testclient import TestClient
from sqlmodel import Session

from app.core.config import settings
from app.models import Person, Student
from app.services.student_credentials import ensure_student_qr_credential
from tests.utils.utils import random_lower_string


def _student(db: Session) -> str:
    person = Person(first_name="Every", last_name=random_lower_string()[:8])
    db.add(person)
    db.flush()
    student = Student(
        person_id=person.id, student_number=f"EV-{random_lower_string()[:10]}"
    )
    db.add(student)
    db.flush()
    attendee_id = ensure_student_qr_credential(db, student).attendee_id
    db.commit()
    return str(attendee_id)


def _roster(client: TestClient, headers: dict[str, str], event_id: str) -> set[str]:
    r = client.get(f"{settings.API_V1_STR}/events/{event_id}/roster/", headers=headers)
    assert r.status_code == 200
    return {entry["attendee_id"] for entry in r.json()["data"]}


def test_new_event_is_for_everyone(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    headers = superuser_token_headers
    early = _student(db)
    r = client.post(
        f"{settings.API_V1_STR}/events/",
        headers=headers,
        json={"event_name": "Everyone", "event_date": "2026-12-14"},
    )
    assert r.status_code == 200
    event_id = r.json()["id"]
    assert early in _roster(client, headers, event_id)

    # Added after the event was made: included when it opens.
    later = _student(db)
    client.patch(
        f"{settings.API_V1_STR}/events/{event_id}",
        headers=headers,
        json={"status": "open"},
    )
    assert later in _roster(client, headers, event_id)

    # Added while it is open: included on the next roster download.
    latest = _student(db)
    assert latest in _roster(client, headers, event_id)

    # Limiting to a section nobody is in removes those with no attendance.
    client.patch(
        f"{settings.API_V1_STR}/events/{event_id}",
        headers=headers,
        json={"eligible_section_ids": ["no-such-section"]},
    )
    assert _roster(client, headers, event_id) == set()

    # A closed event keeps the list it closed with.
    client.patch(
        f"{settings.API_V1_STR}/events/{event_id}",
        headers=headers,
        json={"status": "closed"},
    )
    client.patch(
        f"{settings.API_V1_STR}/events/{event_id}",
        headers=headers,
        json={"eligible_section_ids": []},
    )
    assert _roster(client, headers, event_id) == set()


def test_choosing_a_section_keeps_anyone_already_marked(
    client: TestClient, superuser_token_headers: dict[str, str], db: Session
) -> None:
    headers = superuser_token_headers
    present = _student(db)
    absent = _student(db)
    event_id = client.post(
        f"{settings.API_V1_STR}/events/",
        headers=headers,
        json={"event_name": "Narrowed", "event_date": "2026-12-14", "status": "open"},
    ).json()["id"]
    session_id = client.get(
        f"{settings.API_V1_STR}/attendance-sessions/?event_id={event_id}",
        headers=headers,
    ).json()["data"][0]["id"]
    marked = client.post(
        f"{settings.API_V1_STR}/attendance/scan-manual",
        headers=headers,
        json={
            "event_id": event_id,
            "attendee_id": present,
            "attendance_session_id": session_id,
        },
    )
    assert marked.status_code == 200, marked.text

    r = client.patch(
        f"{settings.API_V1_STR}/events/{event_id}",
        headers=headers,
        json={"eligible_section_ids": ["no-such-section"]},
    )
    assert r.status_code == 200
    listed = _roster(client, headers, event_id)
    assert present in listed
    assert absent not in listed
