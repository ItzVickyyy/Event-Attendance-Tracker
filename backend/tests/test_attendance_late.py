from datetime import UTC, datetime
from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.core.config import settings
from app.models import AttendanceSessionType
from app.services.attendance_processing import is_after_cutoff, late_status
from tests.utils.utils import random_lower_string


def test_cutoff_uses_the_school_clock_not_utc() -> None:
    # 00:05 UTC on December 11 is 8:05 AM in Manila (UTC+8): late for 08:00.
    assert is_after_cutoff("08:00", datetime(2026, 12, 11, 0, 5, tzinfo=UTC))
    # 23:55 UTC the day before is 7:55 AM in Manila: on time.
    assert not is_after_cutoff("08:00", datetime(2026, 12, 10, 23, 55, tzinfo=UTC))
    # A scan in the same minute as the cutoff is on time.
    assert not is_after_cutoff("08:00", datetime(2026, 12, 11, 0, 0, 30, tzinfo=UTC))


def test_cutoff_accepts_seconds_and_ignores_bad_values() -> None:
    late = datetime(2026, 12, 11, 0, 5, tzinfo=UTC)
    assert is_after_cutoff("08:00:00", late)
    assert not is_after_cutoff("not a time", late)
    assert not is_after_cutoff("", late)
    assert not is_after_cutoff(None, late)


def test_time_out_sessions_are_never_late() -> None:
    session = SimpleNamespace(
        session_type=AttendanceSessionType.time_out, late_cutoff="08:00"
    )
    assert not late_status(session, datetime(2026, 12, 11, 5, 0, tzinfo=UTC))


def test_new_event_default_session_is_late_after_the_event_start(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    event = client.post(
        f"{settings.API_V1_STR}/events/",
        headers=superuser_token_headers,
        json={
            "event_name": f"Start cutoff {random_lower_string()[:6]}",
            "event_date": "2026-12-18",
            "start_time": "08:00",
            "attendance_mode": "time_in_only",
            "status": "draft",
        },
    ).json()
    sessions = client.get(
        f"{settings.API_V1_STR}/attendance-sessions/?event_id={event['id']}",
        headers=superuser_token_headers,
    ).json()["data"]
    assert sessions[0]["late_cutoff"] == "08:00"

    no_time = client.post(
        f"{settings.API_V1_STR}/events/",
        headers=superuser_token_headers,
        json={
            "event_name": f"No start {random_lower_string()[:6]}",
            "event_date": "2026-12-18",
            "attendance_mode": "time_in_only",
            "status": "draft",
        },
    ).json()
    sessions = client.get(
        f"{settings.API_V1_STR}/attendance-sessions/?event_id={no_time['id']}",
        headers=superuser_token_headers,
    ).json()["data"]
    assert sessions[0]["late_cutoff"] is None
