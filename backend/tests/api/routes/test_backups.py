from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app.core import backup as backup_service
from app.core.config import settings
from app.core.db import test_engine
from app.models import UserRole
from tests.utils.user import get_token_headers_for_role

URL = f"{settings.API_V1_STR}/backups/"


@pytest.fixture
def backup_folder(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[Path]:
    """Back up the test database into a temporary folder, never the real one."""
    assert test_engine is not None
    monkeypatch.setattr(settings, "BACKUP_DIR", str(tmp_path))
    monkeypatch.setattr(backup_service, "engine", test_engine)
    monkeypatch.setattr(
        backup_service, "_database_url", lambda: settings.TEST_DATABASE_URL
    )
    yield tmp_path


def test_backup_is_made_listed_checked_and_downloaded(
    client: TestClient,
    superuser_token_headers: dict[str, str],
    backup_folder: Path,
) -> None:
    made = client.post(URL, headers=superuser_token_headers)
    assert made.status_code == 201, made.text
    run = made.json()
    assert run["status"] == "ok"
    assert run["kind"] == "manual"
    assert run["file_exists"] is True
    assert run["size_bytes"] > 0
    assert len(run["sha256"]) == 64
    assert (backup_folder / run["file_name"]).is_file()
    assert not list(backup_folder.glob("*.part"))

    listed = client.get(URL, headers=superuser_token_headers).json()
    assert listed["tool_available"] is True
    assert listed["keep_copies"] == settings.BACKUP_KEEP_COPIES
    assert run["id"] in [item["id"] for item in listed["data"]]

    checked = client.post(f"{URL}{run['id']}/verify", headers=superuser_token_headers)
    assert checked.status_code == 200
    assert checked.json()["status"] == "ok"

    download = client.get(f"{URL}{run['id']}/download", headers=superuser_token_headers)
    assert download.status_code == 200
    assert download.content == (backup_folder / run["file_name"]).read_bytes()


def test_a_changed_file_fails_its_check(
    client: TestClient,
    superuser_token_headers: dict[str, str],
    backup_folder: Path,
) -> None:
    run = client.post(URL, headers=superuser_token_headers).json()
    path = backup_folder / run["file_name"]
    path.write_bytes(path.read_bytes() + b"tampered")
    checked = client.post(f"{URL}{run['id']}/verify", headers=superuser_token_headers)
    assert checked.status_code == 200
    assert checked.json()["status"] == "failed"
    assert checked.json()["error"]


def test_a_missing_file_is_shown_as_missing(
    client: TestClient,
    superuser_token_headers: dict[str, str],
    backup_folder: Path,
) -> None:
    run = client.post(URL, headers=superuser_token_headers).json()
    (backup_folder / run["file_name"]).unlink()
    checked = client.post(f"{URL}{run['id']}/verify", headers=superuser_token_headers)
    assert checked.json()["status"] == "ok"
    assert checked.json()["file_exists"] is False
    gone = client.get(f"{URL}{run['id']}/download", headers=superuser_token_headers)
    assert gone.status_code == 404


def test_retention_keeps_only_the_newest_files(
    db: Session, backup_folder: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "BACKUP_KEEP_COPIES", 2)
    names = [f"eat-db-20310101-00000{n}-000.dump" for n in range(4)]
    for name in names:
        (backup_folder / name).write_bytes(b"x")
    other = backup_folder / "notes.txt"
    other.write_text("keep me")
    removed = backup_service.apply_retention(db)
    assert sorted(removed) == names[:2]
    assert other.exists()
    assert (backup_folder / names[3]).exists()


def test_backup_file_names_cannot_escape_the_folder() -> None:
    for name in ("../secret.dump", "eat-db-1.dump", "/etc/passwd"):
        with pytest.raises(backup_service.BackupError):
            backup_service.backup_path(name)


def test_backups_are_for_super_admins(client: TestClient, db: Session) -> None:
    for role in (UserRole.admin, UserRole.class_representative):
        headers = get_token_headers_for_role(client, db, role)
        assert client.get(URL, headers=headers).status_code == 403
        assert client.post(URL, headers=headers).status_code == 403
    assert client.get(URL).status_code == 401
