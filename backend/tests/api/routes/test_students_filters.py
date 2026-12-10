from fastapi.testclient import TestClient

from app.core.config import settings
from tests.utils.utils import random_email, random_lower_string


def _api(path: str) -> str:
    return f"{settings.API_V1_STR}{path}"


def _add_student(
    client: TestClient,
    headers: dict[str, str],
    *,
    first: str,
    last: str,
    status: str,
    number: str,
) -> str:
    years = client.get(_api("/academic-registry/academic-years"), headers=headers)
    year = next(y for y in years.json()["data"] if y["is_current"])
    sections = client.get(_api("/academic-registry/sections"), headers=headers)
    section = next(
        s
        for s in sections.json()["data"]
        if s["program_code"] == "BSIT" and s["academic_year_id"] == year["id"]
    )
    created = client.post(
        _api("/academic-registry/students"),
        headers=headers,
        json={
            "student_number": number,
            "first_name": first,
            "last_name": last,
            "email": random_email(),
            "section_id": section["id"],
            "academic_year_id": year["id"],
            "student_status": status,
        },
    )
    assert created.status_code == 200, created.text
    return str(created.json()["id"])


def _ids(client: TestClient, headers: dict[str, str], **params: str) -> set[str]:
    response = client.get(
        _api("/students/"), headers=headers, params={"limit": 100, **params}
    )
    assert response.status_code == 200
    return {row["id"] for row in response.json()["data"]}


def test_students_filter_by_status_and_words(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    headers = superuser_token_headers
    tag = random_lower_string()[:8].title()
    number = f"FLT-{random_lower_string()[:8].upper()}"
    regular = _add_student(
        client, headers, first="Casey", last=f"{tag}a", status="regular", number=number
    )
    irregular = _add_student(
        client,
        headers,
        first="Riley",
        last=f"{tag}b",
        status="irregular",
        number=f"{number}-2",
    )

    assert {regular, irregular} <= _ids(client, headers, search=tag)
    only_irregular = _ids(client, headers, search=tag, academic_status="irregular")
    assert irregular in only_irregular
    assert regular not in only_irregular

    # Words match across first and last name, in any order.
    assert _ids(client, headers, search=f"{tag}a casey") == {regular}
    assert _ids(client, headers, search=f"casey riley {tag}") == set()
    # Wildcards are searched for, not interpreted.
    assert _ids(client, headers, search="%") == set()

    counted = client.get(
        _api("/students/"),
        headers=headers,
        params={"search": f"{tag} casey", "academic_status": "regular"},
    ).json()
    assert counted["count"] == 1


def test_students_list_carries_the_email(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    headers = superuser_token_headers
    number = f"EML-{random_lower_string()[:8].upper()}"
    _add_student(
        client, headers, first="Morgan", last="Mail", status="regular", number=number
    )
    response = client.get(
        _api("/students/"), headers=headers, params={"search": number}
    )
    assert response.status_code == 200
    rows = response.json()["data"]
    assert len(rows) == 1
    assert "@" in rows[0]["email"]
