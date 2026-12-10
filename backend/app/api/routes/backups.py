"""Database backup history and manual backups (Super Admins only).

``POST /backups`` makes a backup now; ``GET /backups`` lists the history;
``POST /backups/{id}/verify`` re-reads a stored file; ``GET /backups/{id}/download``
streams it. Restoring is not an API action (see ``app/core/backup.py``).
Every change made here is recorded in the audit log by the request log.
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlmodel import col, func, select

from app.api.deps import SessionDep, require_super_admin
from app.core import backup as backup_service
from app.core.config import settings
from app.models import User
from app.models_backup import BackupListPublic, BackupRun, BackupRunPublic

router = APIRouter(prefix="/backups", tags=["backups"])

BackupUser = Annotated[User, Depends(require_super_admin)]


def _public(run: BackupRun) -> BackupRunPublic:
    exists = False
    if run.file_name:
        try:
            exists = backup_service.backup_path(run.file_name).is_file()
        except backup_service.BackupError:
            exists = False
    return BackupRunPublic.model_validate(run, update={"file_exists": exists})


def _get_or_404(session: SessionDep, backup_id: uuid.UUID) -> BackupRun:
    run = session.get(BackupRun, backup_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Backup not found")
    return run


@router.get("/", response_model=BackupListPublic)
def list_backups(
    session: SessionDep,
    _user: BackupUser,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> BackupListPublic:
    runs = session.exec(
        select(BackupRun).order_by(col(BackupRun.started_at).desc()).limit(limit)
    ).all()
    total = session.exec(select(func.count()).select_from(BackupRun)).one()
    return BackupListPublic(
        data=[_public(run) for run in runs],
        count=total,
        tool_available=backup_service.tool_available(),
        keep_copies=settings.BACKUP_KEEP_COPIES,
    )


@router.post("/", response_model=BackupRunPublic, status_code=201)
def create_backup(session: SessionDep, user: BackupUser) -> BackupRunPublic:
    try:
        run = backup_service.create_backup(session, kind="manual", actor=user)
    except backup_service.BackupBusy as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except backup_service.BackupUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return _public(run)


@router.post("/{backup_id}/verify", response_model=BackupRunPublic)
def verify_backup(
    backup_id: uuid.UUID, session: SessionDep, _user: BackupUser
) -> BackupRunPublic:
    run = _get_or_404(session, backup_id)
    return _public(backup_service.verify_backup(session, run))


@router.get("/{backup_id}/download")
def download_backup(
    backup_id: uuid.UUID, session: SessionDep, _user: BackupUser
) -> FileResponse:
    run = _get_or_404(session, backup_id)
    if run.status != "ok" or not run.file_name:
        raise HTTPException(status_code=404, detail="No backup file to download")
    path = backup_service.backup_path(run.file_name)
    if not path.is_file():
        raise HTTPException(
            status_code=404, detail="The backup file is no longer there"
        )
    return FileResponse(
        path, media_type="application/octet-stream", filename=run.file_name
    )
