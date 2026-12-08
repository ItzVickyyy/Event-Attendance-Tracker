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
