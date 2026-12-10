from fastapi.testclient import TestClient

from app.core.config import settings
from tests.api.routes.test_class_representatives import _create_representative


def _api(path: str) -> str:
    return f"{settings.API_V1_STR}{path}"


def test_sections_list_shows_the_class_representative(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    _, year, section_id = _create_representative(client, superuser_token_headers)

    response = client.get(
        _api(f"/academic-registry/sections?academic_year_id={year['id']}"),
        headers=superuser_token_headers,
    )
    assert response.status_code == 200
    rows = {row["id"]: row for row in response.json()["data"]}
    assert all("class_representative" in row for row in rows.values())
    assert "Taylor" in (rows[section_id]["class_representative"] or "")

    one = client.get(
        _api(f"/academic-registry/sections/{section_id}"),
        headers=superuser_token_headers,
    )
    assert one.status_code == 200
    assert "Taylor" in (one.json()["class_representative"] or "")
