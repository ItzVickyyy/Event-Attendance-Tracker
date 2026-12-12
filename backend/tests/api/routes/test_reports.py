from fastapi.testclient import TestClient
from sqlmodel import Session, col, select

from app.core.config import settings
from app.models import (
    Attendance,
    AttendanceSession,
    ScanMethod,
    UserRole,
)
from tests.utils.user import get_token_headers_for_role
from tests.utils.utils import random_email, random_lower_string

URL = f"{settings.API_V1_STR}/reports/attendance-by-event"


def _registration(client: TestClient, headers: dict[str, str], event_id: str) -> str:
    person = client.post(
        f"{settings.API_V1_STR}/people/",
        headers=headers,
        json={
            "first_name": "Report",
            "last_name": random_lower_string()[:8],
            "email": random_email(),
        },
    ).json()
    attendee = client.post(
        f"{settings.API_V1_STR}/attendees/",
        headers=headers,
        json={"person_id": person["id"], "attendee_type": "guest"},
    ).json()
    registration = client.post(
        f"{settings.API_V1_STR}/event-registrations/",
        headers=headers,
        json={
            "event_id": event_id,
            "attendee_id": attendee["id"],
            "registration_status": "registered",
        },
    ).json()
    return registration["id"]


def test_attendance_by_event_counts(
    client: TestClient, db: Session, superuser_token_headers: dict[str, str]
) -> None:
    event = client.post(
        f"{settings.API_V1_STR}/events/",
        headers=superuser_token_headers,
        json={
            "event_name": f"Report Event {random_lower_string()[:6]}",
            # Limited, so only the people the test registers are on the list.
            "eligible_section_ids": ["manual-list"],
            "event_date": "2031-03-05",
            "attendance_mode": "time_in_only",
            "status": "open",
        },
    ).json()
    event_id = event["id"]
    first = _registration(client, superuser_token_headers, event_id)
    second = _registration(client, superuser_token_headers, event_id)
    _registration(client, superuser_token_headers, event_id)

    attendance_session = db.exec(
        select(AttendanceSession).where(col(AttendanceSession.event_id) == event_id)
    ).first()
    assert attendance_session is not None
    db.add(
        Attendance(
            registration_id=first,
            attendance_session_id=attendance_session.id,
            scan_method=ScanMethod.nfc,
            is_late=True,
        )
    )
    db.add(
        Attendance(
            registration_id=second,
            attendance_session_id=attendance_session.id,
            scan_method=ScanMethod.manual,
            is_late=False,
        )
    )
    db.commit()

    response = client.get(
        URL,
        headers=superuser_token_headers,
        params={"date_from": "2031-03-05", "date_to": "2031-03-05"},
    )
    assert response.status_code == 200
    body = response.json()
    row = next(item for item in body["data"] if item["event_id"] == event_id)
    assert row["registered"] == 3
    assert row["attended"] == 2
    assert row["late"] == 1
    assert (row["nfc"], row["qr"], row["manual"]) == (1, 0, 1)
    assert row["attendance_rate"] == 66.7
    assert body["events"] == len(body["data"])
    assert body["registered"] == sum(item["registered"] for item in body["data"])

    other_day = client.get(
        URL,
        headers=superuser_token_headers,
        params={"date_from": "2031-03-06"},
    ).json()
    assert all(item["event_id"] != event_id for item in other_day["data"])


def test_attendance_by_event_rejects_backwards_dates(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    response = client.get(
        URL,
        headers=superuser_token_headers,
        params={"date_from": "2031-03-06", "date_to": "2031-03-05"},
    )
    assert response.status_code == 422


def test_attendance_by_event_is_for_super_admins_only(
    client: TestClient, db: Session
) -> None:
    for role in (UserRole.class_representative, UserRole.admin):
        headers = get_token_headers_for_role(client, db, role)
        assert client.get(URL, headers=headers).status_code == 403
    super_admin = get_token_headers_for_role(client, db, UserRole.super_admin)
    assert client.get(URL, headers=super_admin).status_code == 200
    assert client.get(URL).status_code == 401
