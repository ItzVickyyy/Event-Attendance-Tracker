from datetime import UTC, datetime
from typing import Any

from fastapi.testclient import TestClient
from sqlmodel import Session

from app import crud
from app.core.config import settings
from app.models import AuditLog, User, UserRole
from tests.utils.user import create_user_with_role, user_authentication_headers

URL = f"{settings.API_V1_STR}/activity/"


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


def _record(db: Session, actor: User, outcome: str = "success") -> str:
    entry = AuditLog(
        actor_user_id=actor.id,
        action="POST events",
        resource="events",
        method="POST",
        path="/api/v1/events/",
        status_code=200 if outcome == "success" else 403,
        outcome=outcome,
        duration_ms=1.0,
    )
    db.add(entry)
    db.commit()
    return str(entry.id)


def test_activity_requires_sign_in(client: TestClient) -> None:
    assert client.get(URL).status_code == 401


def test_other_accounts_see_only_their_own_activity(
    client: TestClient, db: Session
) -> None:
    mine, headers = _account(client, db, UserRole.class_representative)
    other, _ = _account(client, db, UserRole.admin)
    own_id = _record(db, mine)
    _record(db, other)

    body = client.get(URL, headers=headers).json()
    assert [row["id"] for row in body["data"]] == [own_id]
    assert body["count"] == 1
    # Nothing to be notified about: only your own actions are visible.
    assert client.get(URL, headers=headers, params={"others_only": True}).json() == {
        "data": [],
        "count": 0,
    }


def test_administrators_see_everyone_and_can_filter(
    client: TestClient, db: Session
) -> None:
    admin, headers = _account(client, db, UserRole.admin)
    other, _ = _account(client, db, UserRole.class_representative)
    own_id = _record(db, admin)
    failed_id = _record(db, other, outcome="failure")

    everything = client.get(URL, headers=headers, params={"limit": 100}).json()
    assert {own_id, failed_id} <= {row["id"] for row in everything["data"]}

    others = client.get(
        URL, headers=headers, params={"others_only": True, "outcome": "failure"}
    ).json()
    ids = [row["id"] for row in others["data"]]
    assert failed_id in ids
    assert own_id not in ids
    assert all(row["outcome"] == "failure" for row in others["data"])


def _record_at(
    db: Session,
    actor: User | None,
    *,
    resource: str,
    method: str = "POST",
    occurred_at: datetime,
) -> str:
    entry = AuditLog(
        actor_user_id=actor.id if actor else None,
        action=f"{method} {resource}",
        resource=resource,
        method=method,
        path=f"/api/v1/{resource}",
        status_code=200,
        outcome="success",
        duration_ms=1.0,
        occurred_at=occurred_at,
    )
    db.add(entry)
    db.commit()
    return str(entry.id)


def _ids(client: TestClient, headers: dict[str, str], **params: Any) -> set[str]:
    response = client.get(URL, headers=headers, params={"limit": 100, **params})
    assert response.status_code == 200
    return {row["id"] for row in response.json()["data"]}


def test_filter_by_area_person_and_search(client: TestClient, db: Session) -> None:
    admin, headers = _account(client, db, UserRole.admin)
    other, _ = _account(client, db, UserRole.class_representative)
    now = datetime.now(UTC)
    event_id = _record_at(db, admin, resource="events/abc", occurred_at=now)
    student_id = _record_at(
        db, other, resource="students", method="DELETE", occurred_at=now
    )

    assert event_id in _ids(client, headers, area="events")
    assert student_id not in _ids(client, headers, area="events")
    # An area is the whole first part of the resource, not a prefix of it.
    assert event_id not in _ids(client, headers, area="event")

    assert _ids(client, headers, actor_user_id=str(other.id)) >= {student_id}
    assert event_id not in _ids(client, headers, actor_user_id=str(other.id))

    assert student_id in _ids(client, headers, q="delete")
    assert event_id not in _ids(client, headers, q="delete")
    # Words must all match, in any order, across person, action and area.
    assert student_id in _ids(client, headers, q=f"students {other.email}")
    assert event_id not in _ids(client, headers, q=f"events {other.email}")
    # Wildcard characters are searched for, not interpreted.
    assert _ids(client, headers, q="%") == set()


def test_filter_by_date_uses_local_days(client: TestClient, db: Session) -> None:
    admin, headers = _account(client, db, UserRole.admin)
    # 17:00 UTC on Jan 2 is 01:00 on Jan 3 in the Philippines.
    late = _record_at(
        db,
        admin,
        resource="events",
        occurred_at=datetime(2030, 1, 2, 17, 0, tzinfo=UTC),
    )
    early = _record_at(
        db,
        admin,
        resource="events",
        occurred_at=datetime(2030, 1, 2, 15, 0, tzinfo=UTC),
    )

    on_third = _ids(client, headers, date_from="2030-01-03", date_to="2030-01-03")
    assert late in on_third
    assert early not in on_third
    on_second = _ids(client, headers, date_from="2030-01-02", date_to="2030-01-02")
    assert early in on_second
    assert late not in on_second
    through_third = _ids(client, headers, date_from="2030-01-02", date_to="2030-01-03")
    assert {early, late} <= through_third

    backwards = client.get(
        URL,
        headers=headers,
        params={"date_from": "2030-01-04", "date_to": "2030-01-03"},
    )
    assert backwards.status_code == 422


def test_other_accounts_cannot_filter_by_someone_else(
    client: TestClient, db: Session
) -> None:
    mine, headers = _account(client, db, UserRole.class_representative)
    other, _ = _account(client, db, UserRole.admin)
    own_id = _record(db, mine)
    _record(db, other)

    assert _ids(client, headers, actor_user_id=str(mine.id)) == {own_id}
    forbidden = client.get(
        URL, headers=headers, params={"actor_user_id": str(other.id)}
    )
    assert forbidden.status_code == 403


def test_activity_options_are_scoped(client: TestClient, db: Session) -> None:
    admin, admin_headers = _account(client, db, UserRole.admin)
    mine, my_headers = _account(client, db, UserRole.class_representative)
    now = datetime.now(UTC)
    _record_at(db, admin, resource="zz-admin-only/1", occurred_at=now)
    _record_at(db, mine, resource="zz-mine/1", occurred_at=now)

    everyone = client.get(f"{URL}options", headers=admin_headers).json()
    assert {"zz-admin-only", "zz-mine"} <= set(everyone["areas"])
    assert everyone["areas"] == sorted(everyone["areas"])
    assert {str(admin.id), str(mine.id)} <= {a["id"] for a in everyone["actors"]}

    own = client.get(f"{URL}options", headers=my_headers).json()
    assert own["areas"] == ["zz-mine"]
    assert own["actors"] == []
    assert client.get(f"{URL}options").status_code == 401
