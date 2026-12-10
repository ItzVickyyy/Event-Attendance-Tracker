import uuid
from datetime import date, datetime, time, timedelta, timezone
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlmodel import col, func, or_, select

from app.api.deps import CurrentUser, SessionDep
from app.api.routes.developer import (
    account_display_name,
    can_read_all_activity,
    read_actor_names,
)
from app.models import AuditLog, User

router = APIRouter(prefix="/activity", tags=["activity"])

# The date filters are calendar days in the Philippines (UTC+8, no daylight
# saving), not UTC days, so "today" matches what the person sees on the clock.
LOCAL_TZ = timezone(timedelta(hours=8))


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


class ActivityActor(BaseModel):
    id: uuid.UUID
    name: str


class ActivityOptions(BaseModel):
    """Choices for the filter drop-downs: only what the caller may see."""

    areas: list[str]
    actors: list[ActivityActor]


def _day_start(day: date) -> datetime:
    """Midnight at the start of `day` in local (Philippine) time."""
    return datetime.combine(day, time.min, tzinfo=LOCAL_TZ)


def _like_word(word: str) -> str:
    """A `%word%` pattern; `%`, `_` and backslash in the word match themselves."""
    escaped = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _area_root() -> Any:
    """The first part of a resource (`events/…` is the `events` area)."""
    return func.split_part(col(AuditLog.resource), "/", 1)


@router.get("/", response_model=ActivityResponse)
def read_activity(
    session: SessionDep,
    current_user: CurrentUser,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=25, ge=1, le=100),
    outcome: Literal["success", "failure"] | None = None,
    others_only: bool = False,
    q: Annotated[
        str | None,
        Query(
            max_length=100,
            description="Words matched against the person, action and area",
        ),
    ] = None,
    area: Annotated[
        str | None,
        Query(max_length=100, description="One area, e.g. events or students"),
    ] = None,
    actor_user_id: Annotated[
        uuid.UUID | None, Query(description="Only this person's actions")
    ] = None,
    date_from: Annotated[
        date | None, Query(description="Local date, inclusive")
    ] = None,
    date_to: Annotated[date | None, Query(description="Local date, inclusive")] = None,
) -> Any:
    """Recorded actions, newest first.

    Administrators and Developers see everyone's actions; every other account
    sees only its own (and gets a 403, not an empty list, when it asks for
    another person's). `others_only` leaves out the caller's own actions (used
    by the notification bell).
    """
    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=422, detail="date_from is after date_to")
    filters: list[Any] = []
    if not can_read_all_activity(current_user):
        if actor_user_id is not None and actor_user_id != current_user.id:
            raise HTTPException(
                status_code=403, detail="You can only view your own activity"
            )
        filters.append(col(AuditLog.actor_user_id) == current_user.id)
    elif actor_user_id is not None:
        filters.append(col(AuditLog.actor_user_id) == actor_user_id)
    if others_only:
        filters.append(col(AuditLog.actor_user_id) != current_user.id)
    if outcome:
        filters.append(col(AuditLog.outcome) == outcome)
    if area:
        filters.append(_area_root() == area)
    if date_from:
        filters.append(col(AuditLog.occurred_at) >= _day_start(date_from))
    if date_to:
        filters.append(
            col(AuditLog.occurred_at) < _day_start(date_to + timedelta(days=1))
        )
    for word in (q or "").split():
        pattern = _like_word(word)
        filters.append(
            or_(
                col(AuditLog.action).ilike(pattern, escape="\\"),
                col(AuditLog.resource).ilike(pattern, escape="\\"),
                col(AuditLog.method).ilike(pattern, escape="\\"),
                col(User.first_name).ilike(pattern, escape="\\"),
                col(User.last_name).ilike(pattern, escape="\\"),
                col(User.email).ilike(pattern, escape="\\"),
            )
        )

    # The person is joined only to search by name; every row stays, even one
    # whose account was removed.
    rows = session.exec(
        select(AuditLog)
        .outerjoin(User, col(User.id) == col(AuditLog.actor_user_id))
        .where(*filters)
        .order_by(col(AuditLog.occurred_at).desc(), col(AuditLog.id).desc())
        .offset(skip)
        .limit(limit)
    ).all()
    count = session.exec(
        select(func.count())
        .select_from(AuditLog)
        .outerjoin(User, col(User.id) == col(AuditLog.actor_user_id))
        .where(*filters)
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


@router.get("/options", response_model=ActivityOptions)
def read_activity_options(session: SessionDep, current_user: CurrentUser) -> Any:
    """Areas and people for the filter drop-downs (people: administrators only)."""
    everyone = can_read_all_activity(current_user)
    scope: list[Any] = (
        [] if everyone else [col(AuditLog.actor_user_id) == current_user.id]
    )
    root = _area_root()
    areas = session.exec(select(root).where(*scope).distinct().order_by(root)).all()
    actors: list[ActivityActor] = []
    if everyone:
        ids = select(col(AuditLog.actor_user_id)).where(
            col(AuditLog.actor_user_id).is_not(None)
        )
        accounts = session.exec(select(User).where(col(User.id).in_(ids))).all()
        actors = sorted(
            (
                ActivityActor(id=account.id, name=account_display_name(account))
                for account in accounts
            ),
            key=lambda actor: actor.name.casefold(),
        )
    return ActivityOptions(areas=[area for area in areas if area], actors=actors)
