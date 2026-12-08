import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, delete, select

from app import crud
from app.core.config import settings
from app.models import AuditLog, NotificationRead, NotificationState, User, UserRole
from tests.utils.user import create_user_with_role, user_authentication_headers

URL = f"{settings.API_V1_STR}/notifications/"


@pytest.fixture(autouse=True)
def _empty_audit_log(db: Session) -> None:
    """Other requests in the test database write audit rows; start clean."""
    db.exec(delete(AuditLog))  # type: ignore[call-overload]
    db.commit()


def _account(
    client: TestClient, db: Session, role: UserRole
) -> tuple[User, dict[str, str]]:
    user_in, password = create_user_with_role(db, role=role)
    user = crud.get_user_by_email(session=db, email=user_in.email)
    assert user
    headers = user_authentication_headers(
        client=client, email=user_in.email, password=password
    )
    return user, headers


def _record(db: Session, actor: User, age: timedelta = timedelta()) -> AuditLog:
    entry = AuditLog(
        actor_user_id=actor.id,
        action="POST events",
        resource="events",
        method="POST",
        path="/api/v1/events/",
        status_code=200,
        outcome="success",
        duration_ms=1.0,
        occurred_at=datetime.now(UTC) - age,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


def test_notifications_require_sign_in(client: TestClient) -> None:
    assert client.get(URL).status_code == 401
    assert client.post(f"{URL}read-all").status_code == 401
    assert client.post(f"{URL}{uuid.uuid4()}/read").status_code == 401


def test_accounts_that_see_only_their_own_actions_have_no_notices(
    client: TestClient, db: Session
) -> None:
    mine, headers = _account(client, db, UserRole.class_representative)
    other, _ = _account(client, db, UserRole.admin)
    entry = _record(db, other)
    _record(db, mine)

    assert client.get(URL, headers=headers).json() == {"data": [], "unread_count": 0}
    assert client.post(f"{URL}{entry.id}/read", headers=headers).status_code == 404


def test_administrators_see_other_accounts_only_and_new_ones_start_read(
    client: TestClient, db: Session
) -> None:
    admin, headers = _account(client, db, UserRole.admin)
    other, _ = _account(client, db, UserRole.class_representative)
    _record(db, admin)
    # Recorded before this account existed: counts as read on the first visit.
    old = _record(db, other, age=timedelta(days=2))
    admin.created_at = datetime.now(UTC) - timedelta(days=1)
    db.add(admin)
    db.commit()
    fresh = _record(db, other)

    body = client.get(URL, headers=headers).json()
    by_id = {row["id"]: row for row in body["data"]}
    assert set(by_id) == {str(old.id), str(fresh.id)}
    assert by_id[str(old.id)]["read"] is True
    assert by_id[str(fresh.id)]["read"] is False
    assert by_id[str(fresh.id)]["actor_name"]
    assert body["unread_count"] == 1
    assert [row["id"] for row in body["data"]][0] == str(fresh.id)


def test_notices_older_than_thirty_days_are_left_out(
    client: TestClient, db: Session
) -> None:
    _, headers = _account(client, db, UserRole.admin)
    other, _ = _account(client, db, UserRole.class_representative)
    _record(db, other, age=timedelta(days=31))
    assert client.get(URL, headers=headers).json()["data"] == []


def test_mark_one_read_is_kept_per_account(client: TestClient, db: Session) -> None:
    admin, headers = _account(client, db, UserRole.admin)
    _, second_headers = _account(client, db, UserRole.admin)
    other, _ = _account(client, db, UserRole.class_representative)
    admin.created_at = datetime.now(UTC) - timedelta(days=1)
    db.add(admin)
    db.commit()
    first = _record(db, other, age=timedelta(minutes=5))
    second = _record(db, other)
    # The second administrator's accounts were made just now: nothing counted
    # as read for the first one before its own first visit.
    client.get(URL, headers=headers)

    assert client.post(f"{URL}{first.id}/read", headers=headers).status_code == 200
    # Marking twice is harmless.
    assert client.post(f"{URL}{first.id}/read", headers=headers).status_code == 200

    body = client.get(URL, headers=headers).json()
    by_id = {row["id"]: row for row in body["data"]}
    assert by_id[str(first.id)]["read"] is True
    assert by_id[str(second.id)]["read"] is False
    assert body["unread_count"] == 1
    assert len(db.exec(select(NotificationRead)).all()) == 1

    # Another account's marks are its own.
    other_body = client.get(URL, headers=second_headers).json()
    assert all(row["id"] != str(first.id) or row["read"] for row in other_body["data"])


def test_mark_one_read_rejects_unknown_notices(client: TestClient, db: Session) -> None:
    admin, headers = _account(client, db, UserRole.admin)
    own = _record(db, admin)
    assert client.post(f"{URL}{uuid.uuid4()}/read", headers=headers).status_code == 404
    # Your own actions are never notices.
    assert client.post(f"{URL}{own.id}/read", headers=headers).status_code == 404


def test_mark_all_read_moves_the_line_and_drops_single_marks(
    client: TestClient, db: Session
) -> None:
    admin, headers = _account(client, db, UserRole.admin)
    other, _ = _account(client, db, UserRole.class_representative)
    admin.created_at = datetime.now(UTC) - timedelta(days=1)
    db.add(admin)
    db.commit()
    older = _record(db, other, age=timedelta(minutes=5))
    newest = _record(db, other)
    client.get(URL, headers=headers)
    client.post(f"{URL}{older.id}/read", headers=headers)

    assert client.post(f"{URL}read-all", headers=headers).status_code == 200

    body = client.get(URL, headers=headers).json()
    assert body["unread_count"] == 0
    assert all(row["read"] for row in body["data"])
    assert db.exec(select(NotificationRead)).all() == []
    db.expire_all()
    state = db.get(NotificationState, admin.id)
    assert state
    assert state.read_upto == newest.occurred_at

    # A later action is unread again; marking all with nothing new is harmless.
    later = _record(db, other)
    body = client.get(URL, headers=headers).json()
    assert [row["id"] for row in body["data"] if not row["read"]] == [str(later.id)]
    assert client.post(f"{URL}read-all", headers=headers).status_code == 200
    assert client.post(f"{URL}read-all", headers=headers).status_code == 200


def test_mark_all_read_with_no_notices_is_harmless(
    client: TestClient, db: Session
) -> None:
    _, headers = _account(client, db, UserRole.class_representative)
    assert client.post(f"{URL}read-all", headers=headers).status_code == 200
