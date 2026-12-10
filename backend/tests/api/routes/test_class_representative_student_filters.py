from fastapi.testclient import TestClient

from tests.api.routes.test_class_representatives import (
    _api,
    _create_representative,
    _representative_headers,
)
from tests.utils.utils import random_email, random_lower_string


def _numbers(response) -> set[str]:  # type: ignore[no-untyped-def]
    assert response.status_code == 200
    return {row["student_number"] for row in response.json()["data"]}


def test_my_students_filters(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    representative, year, _ = _create_representative(client, superuser_token_headers)
    headers = _representative_headers(client, representative["email"])
    url = _api("/class-representatives/me/students")

    def add(first: str, last: str) -> dict:
        number = f"FL-{random_lower_string()[:10].upper()}"
        created = client.post(
            url,
            headers=headers,
            json={
                "student_number": number,
                "first_name": first,
                "last_name": last,
                "email": random_email(),
            },
        )
        assert created.status_code == 200
        rows = client.get(url, headers=headers, params={"search": number}).json()
        return rows["data"][0]

    casey = add("Casey", "Learner")
    robin = add("Robin", "Percent_Name")

    card = client.post(
        _api("/attendee-credentials/"),
        headers=headers,
        json={
            "attendee_id": casey["attendee_id"],
            "credential_type": "nfc",
            "credential_value": f"04CC{random_lower_string()[:8].upper()}",
            "is_active": True,
        },
    )
    assert card.status_code == 200

    irregular = client.patch(
        _api(f"/academic-registry/enrollments/{robin['enrollment_id']}"),
        headers=superuser_token_headers,
        json={"student_status": "irregular"},
    )
    assert irregular.status_code == 200

    both = {casey["student_number"], robin["student_number"]}
    assert _numbers(client.get(url, headers=headers)) == both

    # Every word must match the number or a part of the name.
    full_name = client.get(url, headers=headers, params={"search": "casey learner"})
    assert _numbers(full_name) == {casey["student_number"]}
    assert full_name.json()["filtered_count"] == 1
    mixed = client.get(url, headers=headers, params={"search": "casey percent"})
    assert _numbers(mixed) == set()
    # "_" is matched literally, not as a wildcard.
    literal = client.get(url, headers=headers, params={"search": "t_n"})
    assert _numbers(literal) == {robin["student_number"]}
    wildcard = client.get(url, headers=headers, params={"search": "e_r"})
    assert _numbers(wildcard) == set()

    registered = client.get(url, headers=headers, params={"card_status": "registered"})
    assert _numbers(registered) == {casey["student_number"]}
    unregistered = client.get(
        url, headers=headers, params={"card_status": "unregistered"}
    )
    assert _numbers(unregistered) == {robin["student_number"]}
    legacy = client.get(url, headers=headers, params={"unregistered_only": True})
    assert _numbers(legacy) == {robin["student_number"]}

    status = client.get(url, headers=headers, params={"student_status": "irregular"})
    assert _numbers(status) == {robin["student_number"]}
    assert status.json()["count"] == 2
    combined = client.get(
        url,
        headers=headers,
        params={"student_status": "regular", "card_status": "unregistered"},
    )
    assert _numbers(combined) == set()

    bad = client.get(url, headers=headers, params={"card_status": "maybe"})
    assert bad.status_code == 422

    # Other tests expect this shared section to start empty.
    for student in (casey, robin):
        archived = client.delete(
            _api(f"/students/{student['id']}"),
            headers=headers,
            params={"academic_year_id": year["id"]},
        )
        assert archived.status_code == 200
