import uuid

from fastapi.testclient import TestClient
from sqlmodel import Session

from app.core.config import settings
from app.models import UserRole
from tests.api.routes.test_students_filters import _add_student
from tests.utils.user import get_token_headers_for_role
from tests.utils.utils import random_email, random_lower_string


def _create_event(
    client: TestClient, headers: dict[str, str], *, status: str = "open"
) -> str:
    res = client.post(
        f"{settings.API_V1_STR}/events/",
        headers=headers,
        json={
            "event_name": f"Roster Event {random_lower_string()[:5]}",
            # Limited, so only the people the test registers are on the list.
            "eligible_section_ids": ["manual-list"],
            "event_date": "2026-09-15",
            "status": status,
        },
    )
    return res.json()["id"]


def _create_attendee(
    client: TestClient,
    headers: dict[str, str],
    attendee_type: str,
    *,
    student_number: str | None = None,
    credentials: list[tuple[str, str, bool]] | None = None,
) -> str:
    p_res = client.post(
        f"{settings.API_V1_STR}/people/",
        headers=headers,
        json={
            "first_name": f"First{random_lower_string()[:4]}",
            "last_name": f"Last{random_lower_string()[:4]}",
            "email": random_email(),
        },
    )
    person_id = p_res.json()["id"]

    if student_number is not None:
        client.post(
            f"{settings.API_V1_STR}/students/",
            headers=headers,
            json={"person_id": person_id, "student_number": student_number},
        )

    att_res = client.post(
        f"{settings.API_V1_STR}/attendees/",
        headers=headers,
        json={"person_id": person_id, "attendee_type": attendee_type},
    )
    att_id = att_res.json()["id"]

    for cred_type, cred_value, is_active in credentials or []:
        client.post(
            f"{settings.API_V1_STR}/attendee-credentials/",
            headers=headers,
            json={
                "attendee_id": att_id,
                "credential_type": cred_type,
                "credential_value": cred_value,
                "is_active": is_active,
            },
        )

    return att_id


def _register(
    client: TestClient,
    headers: dict[str, str],
    *,
    event_id: str,
    attendee_id: str,
    registration_status: str = "registered",
) -> None:
    client.post(
        f"{settings.API_V1_STR}/event-registrations/",
        headers=headers,
        json={
            "event_id": event_id,
            "attendee_id": attendee_id,
            "registration_status": registration_status,
        },
    )


def test_roster_returns_registered_attendees(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    # 1. Create open event
    event_id = _create_event(client, superuser_token_headers)

    # 2. Create registered attendees with credentials
    student_num = f"2026-{random_lower_string()[:5].upper()}"
    nfc_uid = f"NFC_{random_lower_string()[:8].upper()}"
    student_att = _create_attendee(
        client,
        superuser_token_headers,
        "student",
        student_number=student_num,
        credentials=[("nfc", nfc_uid, True)],
    )

    qr_code = f"QR_{random_lower_string()[:8].upper()}"
    faculty_att = _create_attendee(
        client,
        superuser_token_headers,
        "faculty",
        credentials=[("qr", qr_code, True)],
    )

    _register(
        client, superuser_token_headers, event_id=event_id, attendee_id=student_att
    )
    _register(
        client, superuser_token_headers, event_id=event_id, attendee_id=faculty_att
    )

    # 3. Fetch roster
    res = client.get(
        f"{settings.API_V1_STR}/events/{event_id}/roster",
        headers=superuser_token_headers,
    )
    assert res.status_code == 200, res.text
    payload = res.json()
    assert payload["count"] == 2

    by_attendee = {entry["attendee_id"]: entry for entry in payload["data"]}

    student_entry = by_attendee[student_att]
    assert student_entry["event_id"] == event_id
    assert student_entry["registration_status"] == "registered"
    assert student_entry["student_number"] == student_num
    assert student_entry["credentials"] == [
        {
            "credential_type": "qr",
            "credential_value": next(
                credential["credential_value"]
                for credential in student_entry["credentials"]
                if credential["credential_type"] == "qr"
            ),
            "is_active": True,
        },
        {"credential_type": "nfc", "credential_value": nfc_uid, "is_active": True},
    ]
    # PII pruning: email/contact_number must never leak into the roster
    assert "email" not in student_entry
    assert "contact_number" not in student_entry

    faculty_entry = by_attendee[faculty_att]
    assert faculty_entry["student_number"] is None
    assert faculty_entry["credentials"] == [
        {"credential_type": "qr", "credential_value": qr_code, "is_active": True}
    ]


def test_roster_excludes_cancelled_registrations(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    # 1. Create open event
    event_id = _create_event(client, superuser_token_headers)

    # 2. Registered attendee + cancelled attendee
    registered_att = _create_attendee(client, superuser_token_headers, "guest")
    cancelled_att = _create_attendee(client, superuser_token_headers, "guest")
    _register(
        client, superuser_token_headers, event_id=event_id, attendee_id=registered_att
    )
    _register(
        client,
        superuser_token_headers,
        event_id=event_id,
        attendee_id=cancelled_att,
        registration_status="cancelled",
    )

    # 3. Fetch roster -> only registered attendee returned
    res = client.get(
        f"{settings.API_V1_STR}/events/{event_id}/roster",
        headers=superuser_token_headers,
    )
    assert res.status_code == 200, res.text
    payload = res.json()
    assert payload["count"] == 1
    assert payload["data"][0]["attendee_id"] == registered_att


def test_roster_excludes_inactive_credentials(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    # 1. Create open event
    event_id = _create_event(client, superuser_token_headers)

    # 2. Attendee with one active and one inactive credential
    active_nfc = f"NFC_{random_lower_string()[:8].upper()}"
    inactive_qr = f"QR_{random_lower_string()[:8].upper()}"
    att_id = _create_attendee(
        client,
        superuser_token_headers,
        "student",
        credentials=[("nfc", active_nfc, True), ("qr", inactive_qr, False)],
    )
    _register(client, superuser_token_headers, event_id=event_id, attendee_id=att_id)

    # 3. Fetch roster -> only the active credential is exposed
    res = client.get(
        f"{settings.API_V1_STR}/events/{event_id}/roster",
        headers=superuser_token_headers,
    )
    assert res.status_code == 200, res.text
    creds = res.json()["data"][0]["credentials"]
    assert creds == [
        {"credential_type": "nfc", "credential_value": active_nfc, "is_active": True}
    ]


def test_roster_nonexistent_event_404(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    res = client.get(
        f"{settings.API_V1_STR}/events/{uuid.uuid4()}/roster",
        headers=superuser_token_headers,
    )
    assert res.status_code == 404
    assert "Event not found" in res.json()["detail"]


def test_roster_rbac(
    client: TestClient, db: Session, superuser_token_headers: dict[str, str]
) -> None:
    # 1. Create open event with one registered attendee
    event_id = _create_event(client, superuser_token_headers)
    att_id = _create_attendee(client, superuser_token_headers, "student")
    _register(client, superuser_token_headers, event_id=event_id, attendee_id=att_id)

    url = f"{settings.API_V1_STR}/events/{event_id}/roster"

    # 2. Unauthenticated -> 401
    r_unauth = client.get(url)
    assert r_unauth.status_code == 401

    # 3. User without scanner permission -> 403
    no_scan_headers = get_token_headers_for_role(
        client, db, role=UserRole.student, can_scan=False
    )
    r_forbidden = client.get(url, headers=no_scan_headers)
    assert r_forbidden.status_code == 403
    assert "The user does not have scanner permissions" in r_forbidden.json()["detail"]

    # 4. User with can_scan=True -> 200
    officer_headers = get_token_headers_for_role(
        client, db, role=UserRole.class_representative, can_scan=True
    )
    r_authorized = client.get(url, headers=officer_headers)
    assert r_authorized.status_code == 200
    assert r_authorized.json()["count"] == 1

    # 5. Email and section are for administrators only, not for scanners.
    r_details = client.get(url, headers=officer_headers, params={"include_details": 1})
    assert r_details.status_code == 403


def test_roster_carries_email_and_section(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    headers = superuser_token_headers
    number = f"RST-{random_lower_string()[:8].upper()}"
    _add_student(
        client, headers, first="Robin", last="Roster", status="regular", number=number
    )
    found = client.get(
        f"{settings.API_V1_STR}/students/", headers=headers, params={"search": number}
    )
    student = found.json()["data"][0]
    attendee = client.post(
        f"{settings.API_V1_STR}/attendees/",
        headers=headers,
        json={"person_id": student["person_id"], "attendee_type": "student"},
    ).json()["id"]
    walk_in = _create_attendee(client, headers, "faculty")
    event_id = _create_event(client, headers)
    _register(client, headers, event_id=event_id, attendee_id=attendee)
    _register(client, headers, event_id=event_id, attendee_id=walk_in)

    # Without the flag (the scanner's download) nothing personal is sent.
    plain = client.get(
        f"{settings.API_V1_STR}/events/{event_id}/roster", headers=headers
    )
    assert plain.status_code == 200, plain.text
    assert all(
        "email" not in entry and "section" not in entry
        for entry in plain.json()["data"]
    )

    res = client.get(
        f"{settings.API_V1_STR}/events/{event_id}/roster",
        headers=headers,
        params={"include_details": "true"},
    )
    assert res.status_code == 200, res.text
    by_attendee = {entry["attendee_id"]: entry for entry in res.json()["data"]}

    enrolled = by_attendee[attendee]
    assert enrolled["email"] == student["email"]
    assert enrolled["section"].startswith("BSIT")

    # Someone with no student record has an email (from the person) but no section.
    assert by_attendee[walk_in]["section"] is None
    assert "@" in by_attendee[walk_in]["email"]


def test_roster_and_records_carry_the_same_details(
    client: TestClient, db: Session, superuser_token_headers: dict[str, str]
) -> None:
    headers = superuser_token_headers
    number = f"SAM-{random_lower_string()[:8].upper()}"
    _add_student(
        client, headers, first="Sam", last="Same", status="regular", number=number
    )
    student = client.get(
        f"{settings.API_V1_STR}/students/", headers=headers, params={"search": number}
    ).json()["data"][0]
    attendee = client.post(
        f"{settings.API_V1_STR}/attendees/",
        headers=headers,
        json={"person_id": student["person_id"], "attendee_type": "student"},
    ).json()["id"]
    event_id = _create_event(client, headers)
    _register(client, headers, event_id=event_id, attendee_id=attendee)
    scan = client.post(
        f"{settings.API_V1_STR}/attendance/scan-manual",
        headers=headers,
        json={"event_id": event_id, "attendee_id": attendee, "scan_method": "manual"},
    )
    assert scan.status_code == 200, scan.text
    attendance = scan.json()["attendance"]
    session_id = attendance["attendance_session_id"]

    # Live Roster (administrator, details): the record, its scanner and time.
    roster = client.get(
        f"{settings.API_V1_STR}/events/{event_id}/roster",
        headers=headers,
        params={"attendance_session_id": session_id, "include_details": "true"},
    )
    assert roster.status_code == 200, roster.text
    entry = roster.json()["data"][0]
    assert entry["attendance_id"] == attendance["id"]
    assert entry["scanned_by_name"]
    assert entry["recorded_at"]

    # No session picked: the Live Roster still shows who was recorded, and the
    # registered attendee without a record has no status (the table says Absent).
    absent = _create_attendee(client, headers, "faculty")
    _register(client, headers, event_id=event_id, attendee_id=absent)
    everyone = client.get(
        f"{settings.API_V1_STR}/events/{event_id}/roster",
        headers=headers,
        params={"include_details": "true"},
    ).json()["data"]
    by_attendee = {item["attendee_id"]: item for item in everyone}
    assert by_attendee[attendee]["attendance_status"] == "present"
    assert by_attendee[absent].get("attendance_status") is None

    # The scanner's download carries none of it.
    plain = client.get(
        f"{settings.API_V1_STR}/events/{event_id}/roster",
        headers=headers,
        params={"attendance_session_id": session_id},
    ).json()["data"][0]
    assert not {"attendance_id", "scanned_by_name", "recorded_at"} & set(plain)

    # Records > Attendee (administrator, details): email, section, registration.
    records = client.get(
        f"{settings.API_V1_STR}/attendance/",
        headers=headers,
        params={"event_id": event_id, "include_details": "true"},
    )
    assert records.status_code == 200, records.text
    row = records.json()["data"][0]
    assert row["email"] == student["email"]
    assert row["section"].startswith("BSIT")
    assert row["registration_status"] == "registered"
    assert row["scanned_by_name"] == entry["scanned_by_name"]

    # Without the flag, or as a Class Representative, no personal details.
    plain_row = client.get(
        f"{settings.API_V1_STR}/attendance/",
        headers=headers,
        params={"event_id": event_id},
    ).json()["data"][0]
    assert plain_row["email"] is None and plain_row["section"] is None
    rep_headers = get_token_headers_for_role(
        client, db, role=UserRole.class_representative, can_scan=True
    )
    denied = client.get(
        f"{settings.API_V1_STR}/attendance/",
        headers=rep_headers,
        params={"include_details": "true"},
    )
    assert denied.status_code == 403


def test_records_search_finds_one_student(
    client: TestClient, superuser_token_headers: dict[str, str]
) -> None:
    headers = superuser_token_headers
    event_id = _create_event(client, headers)
    tag = random_lower_string()[:6].capitalize()
    numbers = {}
    for first in ("Zelda", "Yara"):
        number = f"SRC-{random_lower_string()[:8].upper()}"
        _add_student(
            client, headers, first=first, last=tag, status="regular", number=number
        )
        student = client.get(
            f"{settings.API_V1_STR}/students/",
            headers=headers,
            params={"search": number},
        ).json()["data"][0]
        attendee = client.post(
            f"{settings.API_V1_STR}/attendees/",
            headers=headers,
            json={"person_id": student["person_id"], "attendee_type": "student"},
        ).json()["id"]
        _register(client, headers, event_id=event_id, attendee_id=attendee)
        scan = client.post(
            f"{settings.API_V1_STR}/attendance/scan-manual",
            headers=headers,
            json={
                "event_id": event_id,
                "attendee_id": attendee,
                "scan_method": "manual",
            },
        )
        assert scan.status_code == 200, scan.text
        numbers[first] = number

    def found(**params: str) -> list[str]:
        res = client.get(
            f"{settings.API_V1_STR}/attendance/",
            headers=headers,
            params={"event_id": event_id, **params},
        )
        assert res.status_code == 200, res.text
        body = res.json()
        assert body["count"] == len(body["data"])
        return [row["student_number"] for row in body["data"]]

    assert len(found()) == 2
    assert found(search=numbers["Zelda"]) == [numbers["Zelda"]]
    assert found(search=numbers["Yara"].lower()) == [numbers["Yara"]]
    assert found(search="zel") == [numbers["Zelda"]]
    assert found(search=f"yara {tag.lower()}") == [numbers["Yara"]]
    assert len(found(search=tag)) == 2
    assert found(search="nobody-here") == []
    # Wildcard characters are plain text, not "match everything".
    assert found(search="%") == []
    assert found(search="_") == []
    assert len(found(search="   ")) == 2

    # The CSV export follows the same Search, Status and Method.
    def exported(**params: str) -> list[str]:
        res = client.get(
            f"{settings.API_V1_STR}/attendance/export",
            headers=headers,
            params={"event_id": event_id, **params},
        )
        assert res.status_code == 200, res.text
        return res.text.strip().splitlines()[1:]

    assert len(exported()) == 2
    rows = exported(search=numbers["Zelda"])
    assert len(rows) == 1 and numbers["Zelda"] in rows[0]
    assert len(exported(search=f"yara {tag.lower()}")) == 1
    assert exported(search="nobody-here") == []
    assert exported(search="%") == []
    assert len(exported(search="   ")) == 2
    assert len(exported(scan_method="manual")) == 2
    assert exported(scan_method="nfc") == []
