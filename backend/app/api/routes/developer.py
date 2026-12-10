import os
import platform
import sys
import time
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

import fastapi
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlmodel import Session, col, func, select, text

from app.api.deps import CurrentUser, SessionDep, require_developer
from app.core.config import settings
from app.models import (
    AcademicSection,
    Attendance,
    AttendanceSession,
    AuditLog,
    Event,
    Student,
    User,
    UserRole,
)

router = APIRouter(prefix="/developer", tags=["developer"])


def can_read_all_activity(user: User) -> bool:
    """Administrators and the separate Developer capability see everyone's actions."""
    return bool(
        user.is_superuser
        or user.role in (UserRole.super_admin, UserRole.admin)
        or user.is_developer
    )


def require_audit_log_access(current_user: CurrentUser) -> User:
    """Restrict audit history to administrators and the separate technical Developer capability."""
    if can_read_all_activity(current_user):
        return current_user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Administrator or Developer access is required for audit logs",
    )


def account_display_name(account: User) -> str:
    """First and last name, or the email when the account has neither."""
    return " ".join(
        part for part in (account.first_name, account.last_name) if part
    ).strip() or str(account.email)


def read_actor_names(session: Session, rows: Sequence[AuditLog]) -> dict[UUID, str]:
    actor_ids = {row.actor_user_id for row in rows if row.actor_user_id}
    if not actor_ids:
        return {}
    actors = session.exec(select(User).where(col(User.id).in_(actor_ids))).all()
    return {actor.id: account_display_name(actor) for actor in actors}


class DeveloperHealthResponse(BaseModel):
    status: str
    database_status: str
    database_latency_ms: float
    server_time_utc: datetime
    environment: str
    application_version: str
    python_version: str
    fastapi_version: str
    platform_system: str


class DeveloperDiagnosticsResponse(BaseModel):
    database_engine: str
    total_users: int
    total_events: int
    total_students: int
    total_sections: int
    total_attendance_records: int
    total_attendance_sessions: int
    server_time_utc: datetime


@router.get(
    "/health",
    response_model=DeveloperHealthResponse,
    dependencies=[Depends(require_developer)],
)
def read_system_health(session: SessionDep) -> Any:
    """Return read-only runtime and database health for Developers."""
    started = time.perf_counter()
    database_status = "connected"
    try:
        session.connection().execute(text("SELECT 1"))
    except Exception:
        session.rollback()
        database_status = "error"

    latency_ms = round((time.perf_counter() - started) * 1000, 2)
    return DeveloperHealthResponse(
        status="healthy" if database_status == "connected" else "degraded",
        database_status=database_status,
        database_latency_ms=latency_ms,
        server_time_utc=datetime.now(UTC),
        environment=settings.FASTAPI_ENV or "production",
        application_version=os.getenv("APP_VERSION", "unknown"),
        python_version=sys.version.split()[0],
        fastapi_version=fastapi.__version__,
        platform_system=platform.system(),
    )


@router.get(
    "/diagnostics",
    response_model=DeveloperDiagnosticsResponse,
    dependencies=[Depends(require_developer)],
)
def read_system_diagnostics(session: SessionDep) -> Any:
    """Return aggregate counts only. No user or student records are exposed."""
    engine_name = session.bind.dialect.name if session.bind else "unknown"

    def count_rows(model: type) -> int:
        return session.exec(select(func.count()).select_from(model)).one()

    return DeveloperDiagnosticsResponse(
        database_engine=engine_name,
        total_users=count_rows(User),
        total_events=count_rows(Event),
        total_students=count_rows(Student),
        total_sections=count_rows(AcademicSection),
        total_attendance_records=count_rows(Attendance),
        total_attendance_sessions=count_rows(AttendanceSession),
        server_time_utc=datetime.now(UTC),
    )


class AuditLogEntry(BaseModel):
    id: str
    actor_user_id: str | None
    actor_name: str | None
    action: str
    resource: str
    method: str
    path: str
    request_id: str | None
    status_code: int
    outcome: str
    duration_ms: float
    occurred_at: datetime


class AuditLogResponse(BaseModel):
    data: list[AuditLogEntry]
    count: int
    limit: int
    offset: int


@router.get(
    "/audit-logs",
    response_model=AuditLogResponse,
    dependencies=[Depends(require_audit_log_access)],
)
def read_audit_logs(
    session: SessionDep,
    limit: int = 50,
    offset: int = 0,
    action: str | None = None,
    outcome: str | None = None,
    actor_user_id: UUID | None = None,
    resource: str | None = None,
    request_id: str | None = None,
    status_code: int | None = None,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
) -> AuditLogResponse:
    """Return paginated audit entries with filters and no payload data."""
    limit = max(1, min(limit, 100))
    offset = max(0, offset)
    if outcome is not None and outcome not in {"success", "failure"}:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Outcome must be 'success' or 'failure'",
        )
    if start_at is not None and end_at is not None and start_at > end_at:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="start_at must be earlier than or equal to end_at",
        )

    def apply_filters(query: Any) -> Any:
        if action and action.strip():
            query = query.where(col(AuditLog.action).ilike(f"%{action.strip()}%"))
        if outcome:
            query = query.where(AuditLog.outcome == outcome)
        if actor_user_id:
            query = query.where(AuditLog.actor_user_id == actor_user_id)
        if resource and resource.strip():
            query = query.where(col(AuditLog.resource).ilike(f"%{resource.strip()}%"))
        if request_id and request_id.strip():
            query = query.where(AuditLog.request_id == request_id.strip())
        if status_code is not None:
            query = query.where(AuditLog.status_code == status_code)
        if start_at:
            query = query.where(AuditLog.occurred_at >= start_at)
        if end_at:
            query = query.where(AuditLog.occurred_at <= end_at)
        return query

    query = apply_filters(select(AuditLog))
    count_query = apply_filters(select(func.count()).select_from(AuditLog))
    rows = session.exec(
        query.order_by(col(AuditLog.occurred_at).desc()).offset(offset).limit(limit)
    ).all()
    count = session.exec(count_query).one()
    actor_names = read_actor_names(session, rows)

    return AuditLogResponse(
        data=[
            AuditLogEntry(
                id=str(row.id),
                actor_user_id=str(row.actor_user_id) if row.actor_user_id else None,
                actor_name=actor_names.get(row.actor_user_id)
                if row.actor_user_id
                else None,
                action=row.action,
                resource=row.resource,
                method=row.method,
                path=row.path,
                request_id=row.request_id,
                status_code=row.status_code,
                outcome=row.outcome,
                duration_ms=row.duration_ms,
                occurred_at=row.occurred_at,
            )
            for row in rows
        ],
        count=count,
        limit=limit,
        offset=offset,
    )
