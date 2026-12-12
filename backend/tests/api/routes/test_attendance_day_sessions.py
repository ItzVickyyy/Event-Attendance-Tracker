"""Morning and Afternoon sessions: creation, automatic switch, late syncing."""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

from app.core.config import settings
from tests.utils.utils import random_email, random_lower_string

API = settings.API_V1_STR
Headers = dict[str, str]


def _at(offset: timedelta) -> datetime:
    return datetime.now(ZoneInfo(settings.EVENT_TIMEZONE)) + offset


def _event(client: TestClient, headers: Headers, switch: datetime | None) -> str:
    body = {
        "event_name": f"Whole day {random_lower_string()[:6]}",
        "event_date": (switch or _at(timedelta())).date().isoformat(),
        "attendance_mode": "time_in_only",
        "status": "open",
    }
    if switch:
        body["afternoon_start_time"] = switch.strftime("%H:%M")
    response = client.post(f"{API}/events/", headers=headers, json=body)
    assert response.status_code == 200, response.text
    return response.json()["id"]


def _attendee(client: TestClient, headers: Headers, event_id: str) -> str:
    person = client.post(
        f"{API}/people/",
        headers=headers,
        json={"first_name": "Day", "last_name": "Scan", "email": random_email()},
    ).json()
    attendee = client.post(
        f"{API}/attendees/",
        headers=headers,
        json={"person_id": person["id"], "attendee_type": "faculty"},
    ).json()
    client.post(
        f"{API}/event-registrations/",
        headers=headers,
        json={"event_id": event_id, "attendee_id": attendee["id"]},
    )
    return attendee["id"]


def _sessions(client: TestClient, headers: Headers, event_id: str) -> list[dict]:
    return client.get(
        f"{API}/attendance-sessions/?event_id={event_id}", headers=headers
    ).json()["data"]


def _scan(
    client: TestClient,
    headers: Headers,
    event_id: str,
    attendee_id: str,
    session_id: str,
    scanned_at: datetime | None = None,
):
    extra = {"X-Attendance-Session-ID": session_id}
    if scanned_at:
        extra["X-Scanned-At"] = scanned_at.astimezone(UTC).isoformat()
    return client.post(
        f"{API}/attendance/scan-manual",
        headers={**headers, **extra},
        json={
            "event_id": event_id,
            "attendee_id": attendee_id,
            "scan_method": "manual",
        },
    )


def test_event_can_start_with_morning_and_afternoon(
    client: TestClient, superuser_token_headers: Headers
) -> None:
    switch = _at(timedelta(hours=1))
    event_id = _event(client, superuser_token_headers, switch)
    morning, afternoon = _sessions(client, superuser_token_headers, event_id)
    assert (morning["name"], morning["is_active"]) == ("Morning", True)
    assert morning["end_time"] == switch.strftime("%H:%M")
    assert (afternoon["name"], afternoon["status"]) == ("Afternoon", "SCHEDULED")
    assert afternoon["start_time"] == switch.strftime("%H:%M")
    assert afternoon["late_cutoff"] is None


def test_afternoon_time_must_fit_the_event(
    client: TestClient, superuser_token_headers: Headers
) -> None:
    for bad in ({"afternoon_start_time": "noon"}, {"afternoon_start_time": "07:00"}):
        response = client.post(
            f"{API}/events/",
            headers=superuser_token_headers,
            json={
                "event_name": "Bad switch",
                "event_date": "2026-12-18",
                "start_time": "08:00",
                **bad,
            },
        )
        assert response.status_code == 422, bad


def test_afternoon_opens_by_itself_at_its_time(
    client: TestClient, superuser_token_headers: Headers
) -> None:
    event_id = _event(client, superuser_token_headers, _at(-timedelta(hours=1)))
    active = client.get(
        f"{API}/attendance-sessions/active/{event_id}",
        headers=superuser_token_headers,
    ).json()
    assert active["name"] == "Afternoon"
    morning = _sessions(client, superuser_token_headers, event_id)[0]
    assert (morning["status"], morning["is_active"]) == ("CLOSED", False)


def test_offline_morning_scan_synced_after_the_switch_stays_in_the_morning(
    client: TestClient, superuser_token_headers: Headers
) -> None:
    event_id = _event(client, superuser_token_headers, _at(-timedelta(hours=1)))
    attendee_id = _attendee(client, superuser_token_headers, event_id)
    morning = _sessions(client, superuser_token_headers, event_id)[0]
    scanned_at = _at(-timedelta(hours=2))
    response = _scan(
        client,
        superuser_token_headers,
        event_id,
        attendee_id,
        morning["id"],
        scanned_at,
    )
    assert response.status_code == 200, response.text
    record = response.json()["attendance"]
    assert record["attendance_session_id"] == morning["id"]
    time_in = datetime.fromisoformat(record["time_in"])
    assert abs(time_in - scanned_at) < timedelta(seconds=1)


def test_offline_scan_made_after_the_switch_counts_for_the_afternoon(
    client: TestClient, superuser_token_headers: Headers
) -> None:
    event_id = _event(client, superuser_token_headers, _at(-timedelta(hours=1)))
    attendee_id = _attendee(client, superuser_token_headers, event_id)
    morning, afternoon = _sessions(client, superuser_token_headers, event_id)
    response = _scan(
        client,
        superuser_token_headers,
        event_id,
        attendee_id,
        morning["id"],
        _at(-timedelta(minutes=30)),
    )
    assert response.status_code == 200, response.text
    assert response.json()["attendance_session_id"] == afternoon["id"]


def test_live_scan_into_a_closed_session_is_still_refused(
    client: TestClient, superuser_token_headers: Headers
) -> None:
    event_id = _event(client, superuser_token_headers, _at(-timedelta(hours=1)))
    attendee_id = _attendee(client, superuser_token_headers, event_id)
    morning = _sessions(client, superuser_token_headers, event_id)[0]
    response = _scan(
        client, superuser_token_headers, event_id, attendee_id, morning["id"]
    )
    assert response.status_code == 409


def test_scan_saved_before_a_manual_close_still_syncs(
    client: TestClient, superuser_token_headers: Headers
) -> None:
    event_id = _event(client, superuser_token_headers, None)
    early = _attendee(client, superuser_token_headers, event_id)
    late = _attendee(client, superuser_token_headers, event_id)
    session_id = _sessions(client, superuser_token_headers, event_id)[0]["id"]
    scanned_at = _at(-timedelta(minutes=10))
    client.post(
        f"{API}/attendance-sessions/{session_id}/close",
        headers=superuser_token_headers,
    )
    saved_before = _scan(
        client, superuser_token_headers, event_id, early, session_id, scanned_at
    )
    assert saved_before.status_code == 200, saved_before.text
    made_after = _scan(
        client,
        superuser_token_headers,
        event_id,
        late,
        session_id,
        _at(timedelta(seconds=5)),
    )
    assert made_after.status_code == 409


def test_moving_the_event_date_moves_its_sessions(
    client: TestClient, superuser_token_headers: Headers
) -> None:
    event_id = _event(client, superuser_token_headers, _at(timedelta(hours=1)))
    new_date = _at(timedelta(days=7)).date().isoformat()
    client.patch(
        f"{API}/events/{event_id}",
        headers=superuser_token_headers,
        json={"event_date": new_date},
    )
    sessions = _sessions(client, superuser_token_headers, event_id)
    assert [s["session_date"] for s in sessions] == [new_date, new_date]
