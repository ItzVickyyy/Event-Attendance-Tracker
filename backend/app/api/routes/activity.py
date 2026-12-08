from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel
from sqlmodel import col, func, select

from app.api.deps import CurrentUser, SessionDep
from app.api.routes.developer import can_read_all_activity, read_actor_names
from app.models import AuditLog

router = APIRouter(prefix="/activity", tags=["activity"])


class ActivityEntry(BaseModel):
    id: str
    actor_name: str | None
    method: str
    resource: str
    outcome: str
    occurred_at: datetime


class ActivityResponse(BaseModel):
    data: list[ActivityEntry]
    count: int


@router.get("/", response_model=ActivityResponse)
def read_activity(
    session: SessionDep,
    current_user: CurrentUser,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=25, ge=1, le=100),
    outcome: Literal["success", "failure"] | None = None,
    others_only: bool = False,
) -> Any:
    """Recorded actions, newest first.

    Administrators and Developers see everyone's actions; every other account
    sees only its own. `others_only` leaves out the caller's own actions
    (used by the notification bell).
    """
    filters: list[Any] = []
    if not can_read_all_activity(current_user):
        filters.append(col(AuditLog.actor_user_id) == current_user.id)
    if others_only:
        filters.append(col(AuditLog.actor_user_id) != current_user.id)
    if outcome:
        filters.append(col(AuditLog.outcome) == outcome)

    rows = session.exec(
        select(AuditLog)
        .where(*filters)
        .order_by(col(AuditLog.occurred_at).desc())
        .offset(skip)
        .limit(limit)
    ).all()
    count = session.exec(
        select(func.count()).select_from(AuditLog).where(*filters)
    ).one()
    names = read_actor_names(session, rows)

    return ActivityResponse(
        data=[
            ActivityEntry(
                id=str(row.id),
                actor_name=names.get(row.actor_user_id) if row.actor_user_id else None,
                method=row.method,
                resource=row.resource,
                outcome=row.outcome,
                occurred_at=row.occurred_at,
            )
            for row in rows
        ],
        count=count,
    )
