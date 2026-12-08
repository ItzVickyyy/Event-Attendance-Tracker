"""Notification bell: what other accounts did, with read state kept per account.

The notices are the audit log (nothing in it is changed). Who sees what follows
the Activity Log: administrators and Developers see other accounts' actions,
every other account has nothing to be notified about. A notice carries the
method, area, outcome, who did it and when, never a request body or a path.
Read state lives on the server, so it follows the person across browsers.
"""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlmodel import Session, col, delete, select

from app.api.deps import CurrentUser, SessionDep
from app.api.routes.developer import can_read_all_activity, read_actor_names
from app.models import (
    AuditLog,
    Message,
    NotificationRead,
    NotificationState,
    User,
)

router = APIRouter(prefix="/notifications", tags=["notifications"])

WINDOW_DAYS = 30
MAX_NOTICES = 50


class NotificationItem(BaseModel):
    id: str
    actor_name: str | None
    method: str
    resource: str
    outcome: str
    occurred_at: datetime
    read: bool


class NotificationsPublic(BaseModel):
    data: list[NotificationItem]
    unread_count: int


def _visible_rows(session: Session, user: User) -> list[AuditLog]:
    """Newest first, last 30 days, at most 50. Empty for accounts that only
    see their own actions."""
    if not can_read_all_activity(user):
        return []
    since = datetime.now(UTC) - timedelta(days=WINDOW_DAYS)
    return list(
        session.exec(
            select(AuditLog)
            .where(
                col(AuditLog.actor_user_id) != user.id,
                col(AuditLog.occurred_at) >= since,
            )
            .order_by(col(AuditLog.occurred_at).desc())
            .limit(MAX_NOTICES)
        ).all()
    )


def _ensure_state(session: Session, user: User) -> NotificationState:
    """First visit: everything up to the day the account was made counts as
    read, so a new account does not start with the whole history unread."""
    state = session.get(NotificationState, user.id)
    if state is not None:
        return state
    session.exec(  # type: ignore[call-overload]
        pg_insert(NotificationState)
        .values(user_id=user.id, read_upto=user.created_at or datetime.now(UTC))
        .on_conflict_do_nothing(index_elements=["user_id"])
    )
    session.commit()
    state = session.get(NotificationState, user.id)
    assert state is not None
    return state


@router.get("/", response_model=NotificationsPublic)
def list_notifications(session: SessionDep, current_user: CurrentUser) -> Any:
    state = _ensure_state(session, current_user)
    rows = _visible_rows(session, current_user)
    read_ids: set[uuid.UUID] = set()
    if rows:
        read_ids = set(
            session.exec(
                select(NotificationRead.audit_id).where(
                    NotificationRead.user_id == current_user.id,
                    col(NotificationRead.audit_id).in_([row.id for row in rows]),
                )
            ).all()
        )
    names = read_actor_names(session, rows)
    data = [
        NotificationItem(
            id=str(row.id),
            actor_name=names.get(row.actor_user_id) if row.actor_user_id else None,
            method=row.method,
            resource=row.resource,
            outcome=row.outcome,
            occurred_at=row.occurred_at,
            read=row.occurred_at <= state.read_upto or row.id in read_ids,
        )
        for row in rows
    ]
    return NotificationsPublic(
        data=data, unread_count=sum(1 for item in data if not item.read)
    )


@router.post("/read-all", response_model=Message)
def mark_all_notifications_read(session: SessionDep, current_user: CurrentUser) -> Any:
    """Everything visible now counts as read."""
    state = _ensure_state(session, current_user)
    rows = _visible_rows(session, current_user)
    newest = max((row.occurred_at for row in rows), default=None)
    if newest is not None and newest > state.read_upto:
        state.read_upto = newest
        state.updated_at = datetime.now(UTC)
        session.add(state)
        # Single marks at or below the new line are no longer needed.
        session.exec(  # type: ignore[call-overload]
            delete(NotificationRead).where(
                col(NotificationRead.user_id) == current_user.id,
                col(NotificationRead.audit_id).in_(
                    select(AuditLog.id).where(col(AuditLog.occurred_at) <= newest)
                ),
            )
        )
        session.commit()
    return Message(message="All notifications marked as read")


@router.post("/{notification_id}/read", response_model=Message)
def mark_notification_read(
    notification_id: uuid.UUID, session: SessionDep, current_user: CurrentUser
) -> Any:
    """Mark one notice read. Only a notice this person can see is accepted."""
    state = _ensure_state(session, current_user)
    row = next(
        (r for r in _visible_rows(session, current_user) if r.id == notification_id),
        None,
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    if row.occurred_at > state.read_upto:
        session.exec(  # type: ignore[call-overload]
            pg_insert(NotificationRead)
            .values(user_id=current_user.id, audit_id=notification_id)
            .on_conflict_do_nothing(index_elements=["user_id", "audit_id"])
        )
        session.commit()
    return Message(message="Notification marked as read")
