"""Event RSVPs for 12 / 13 / 14 December 2026.

An RSVP is an intention to attend. It must never create a Kund booking, a reservation, a QR pass or an
attendance record, and the personal data in it must never be readable without an ADMIN login.
"""

from __future__ import annotations

import io
import uuid
from datetime import date

import pytest
from openpyxl import load_workbook
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rate_limit import reset_rate_limits
from tests.conftest import auth, make_staff, register_ok

URL = "/api/v1/event-rsvps"
ADMIN = "/api/v1/admin/event-rsvps"
EVENTS = {
    "12-december-2026": date(2026, 12, 12),
    "13-december-2026": date(2026, 12, 13),
    "14-december-2026": date(2026, 12, 14),
}


def key() -> str:
    return uuid.uuid4().hex


def yes_body(event_id: str = "12-december-2026", **over) -> dict:  # type: ignore[no-untyped-def]
    body = {"event_id": event_id, "response": "YES", "full_name": "Ramesh Sharma", "mobile_number": "9876543210",
            "age": 45, "member_count": 3}
    body.update(over)
    return body


def no_body(event_id: str = "12-december-2026") -> dict:
    return {"event_id": event_id, "response": "NO"}


def post(client, body: dict, k: str | None = None):  # type: ignore[no-untyped-def]
    return client.post(URL, json=body, headers={"Idempotency-Key": k or key()})


def rows(db: Session, where: str = "true") -> list:
    return db.execute(text(f"SELECT * FROM event_rsvps WHERE {where} ORDER BY id")).mappings().all()  # noqa: S608


def count(db: Session, table: str) -> int:
    return db.execute(text(f"SELECT count(*) FROM {table}")).scalar_one()  # noqa: S608


# ================================================================ persistence and event association
@pytest.mark.parametrize(("event_id", "event_date"), list(EVENTS.items()))
def test_yes_is_saved_against_the_right_event_and_date(client, db: Session, event_id: str, event_date: date) -> None:  # type: ignore[no-untyped-def]
    r = post(client, yes_body(event_id))
    assert r.status_code == 201, r.text
    assert r.json()["data"] == {"event_id": event_id, "event_date": event_date.isoformat(), "response": "YES",
                                "status": "RECORDED"}
    (row,) = rows(db)
    assert (row["event_id"], row["event_date"], row["response"]) == (event_id, event_date, "YES")
    assert (row["full_name"], row["mobile_number"], row["age"], row["member_count"]) == ("Ramesh Sharma", "9876543210", 45, 3)
    assert row["created_at"] is not None and row["updated_at"] is not None


def test_public_reply_contains_no_personal_data_or_record_id(client) -> None:  # type: ignore[no-untyped-def]
    raw = post(client, yes_body()).text
    for private in ("Ramesh", "9876543210", "45", '"id"'):
        assert private not in raw.replace("12-december-2026", "").replace("2026-12-12", "")


def test_client_cannot_choose_the_event_date(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    r = post(client, yes_body("12-december-2026", event_date="2026-12-14"))
    assert r.status_code == 422
    assert rows(db) == []


def test_unknown_event_is_rejected(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    r = post(client, yes_body("15-december-2026"))
    assert r.status_code == 404 and r.json()["error"]["code"] == "EVENT_NOT_FOUND"
    assert rows(db) == []


def test_no_is_recorded_without_personal_details(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    r = post(client, no_body("13-december-2026"))
    assert r.status_code == 201 and r.json()["data"]["response"] == "NO"
    (row,) = rows(db)
    assert (row["event_id"], row["event_date"], row["response"]) == ("13-december-2026", date(2026, 12, 13), "NO")
    assert (row["full_name"], row["mobile_number"], row["age"], row["member_count"]) == (None, None, None, None)


def test_no_with_personal_details_is_rejected(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    assert post(client, {**no_body(), "full_name": "Ramesh Sharma"}).status_code == 422
    assert post(client, {**no_body(), "mobile_number": "9876543210"}).status_code == 422
    assert rows(db) == []


def test_member_count_defaults_to_one_and_mobile_is_normalised(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    body = yes_body(mobile_number="+91 98765-43210")
    del body["member_count"]
    assert post(client, body).status_code == 201
    (row,) = rows(db)
    assert row["mobile_number"] == "9876543210" and row["member_count"] == 1


def test_hindi_name_is_accepted(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    assert post(client, yes_body(full_name="रमेश शर्मा")).status_code == 201
    assert rows(db)[0]["full_name"] == "रमेश शर्मा"


# ================================================================ validation
@pytest.mark.parametrize("name", [None, "", "   ", "R", "Ram<script>", "1234", "Ramesh@Sharma"])
def test_name_validation(client, db: Session, name) -> None:  # type: ignore[no-untyped-def]
    assert post(client, yes_body(full_name=name)).status_code == 422
    assert rows(db) == []


@pytest.mark.parametrize("mobile", [None, "", "12345", "5876543210", "98765432101", "abcdefghij", "0000000000", "98765 4321"])
def test_indian_mobile_validation(client, db: Session, mobile) -> None:  # type: ignore[no-untyped-def]
    assert post(client, yes_body(mobile_number=mobile)).status_code == 422
    assert rows(db) == []


@pytest.mark.parametrize("age", [None, "", 0, -3, 111, 200, 4.5, "abc", "-5", "४५"])
def test_age_validation(client, db: Session, age) -> None:  # type: ignore[no-untyped-def]
    assert post(client, yes_body(age=age)).status_code == 422
    assert rows(db) == []


@pytest.mark.parametrize("age", [1, 45, 110, "45"])
def test_valid_ages(client, age) -> None:  # type: ignore[no-untyped-def]
    assert post(client, yes_body(age=age, mobile_number=f"98{uuid.uuid4().int % 10**8:08d}")).status_code == 201


@pytest.mark.parametrize("n", [0, -1, 21, "x", 2.5])
def test_member_count_validation(client, n) -> None:  # type: ignore[no-untyped-def]
    assert post(client, yes_body(member_count=n)).status_code == 422


@pytest.mark.parametrize("response", ["MAYBE", "yes", "", None])
def test_response_must_be_yes_or_no(client, response) -> None:  # type: ignore[no-untyped-def]
    assert post(client, {**yes_body(), "response": response}).status_code == 422


def test_validation_errors_do_not_echo_personal_data(client) -> None:  # type: ignore[no-untyped-def]
    r = post(client, yes_body(mobile_number="1234567890"))
    assert r.status_code == 422 and "1234567890" not in r.text and "Ramesh" not in r.text


def test_idempotency_key_is_required_and_checked(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    r = client.post(URL, json=yes_body())
    assert r.status_code == 400 and r.json()["error"]["code"] == "IDEMPOTENCY_KEY_REQUIRED"
    r = client.post(URL, json=yes_body(), headers={"Idempotency-Key": "short"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "IDEMPOTENCY_KEY_INVALID"
    assert rows(db) == []


# ================================================================ duplicate protection
def test_retry_with_same_key_is_replayed_not_duplicated(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    k = key()
    first = post(client, yes_body(), k)
    second = post(client, yes_body(), k)
    assert first.status_code == 201 and second.status_code == 200
    assert second.headers["Idempotent-Replayed"] == "true"
    assert first.json() == second.json()
    assert len(rows(db)) == 1


def test_retry_of_a_no_with_same_key_is_not_duplicated(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    k = key()
    assert post(client, no_body(), k).status_code == 201
    assert post(client, no_body(), k).status_code == 200
    assert len(rows(db)) == 1


def test_same_key_for_a_different_answer_is_a_conflict(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    k = key()
    assert post(client, yes_body(), k).status_code == 201
    r = post(client, no_body(), k)
    assert r.status_code == 409 and r.json()["error"]["code"] == "IDEMPOTENCY_KEY_REUSED"
    r = post(client, yes_body(mobile_number="9123456789"), k)
    assert r.status_code == 409
    assert len(rows(db)) == 1


def test_same_mobile_twice_for_one_event_keeps_one_row_and_does_not_overwrite(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    first = post(client, yes_body(full_name="Ramesh Sharma", age=45))
    second = post(client, yes_body(full_name="Someone Else", age=20, member_count=9))
    assert first.status_code == second.status_code == 201
    assert first.json() == second.json()  # indistinguishable: not an "is this number registered?" oracle
    (row,) = rows(db)
    assert (row["full_name"], row["age"], row["member_count"]) == ("Ramesh Sharma", 45, 3)


def test_same_mobile_may_rsvp_to_each_event(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    for event_id in EVENTS:
        assert post(client, yes_body(event_id)).status_code == 201
    assert sorted(r["event_id"] for r in rows(db)) == sorted(EVENTS)


def test_distinct_declines_are_all_counted(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    for _ in range(3):
        assert post(client, no_body()).status_code == 201
    assert len(rows(db, "response = 'NO'")) == 3


def test_concurrent_identical_submissions_create_one_row(db: Session) -> None:
    from concurrent.futures import ThreadPoolExecutor

    from app.core.database import get_sessionmaker
    from app.schemas.event_rsvp import EventRsvpIn
    from app.services.event_rsvp_service import EventRsvpService

    k = key()
    body = EventRsvpIn(**yes_body())

    def go(_: int) -> bool:
        with get_sessionmaker()() as s:
            return EventRsvpService(s).submit(body, k).replayed

    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(go, range(8)))
    assert results.count(False) == 1 and results.count(True) == 7
    assert len(rows(db)) == 1


def test_rate_limited(client, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_EVENT_RSVP", "3/minute")
    reset_rate_limits()
    codes = [post(client, no_body()).status_code for _ in range(5)]
    assert codes[:3] == [201] * 3 and codes[3:] == [429, 429]


# ================================================================ separation from the booking system
BOOKING_TABLES = ["bookings", "family_members", "booking_sessions", "qr_passes", "attendance_checkins",
                  "cancellation_events", "idempotency_records"]


def snapshot(db: Session) -> dict:
    out = {t: count(db, t) for t in BOOKING_TABLES}
    out["reserved"] = db.execute(text("SELECT coalesce(sum(reserved_count), 0) FROM kund_session_capacity")).scalar_one()
    out["sessions"] = db.execute(text("SELECT string_agg(id || status, ',' ORDER BY id) FROM event_sessions")).scalar_one()
    return out


def test_rsvp_creates_no_booking_reservation_qr_pass_or_attendance(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    register_ok(client, members=2, sessions=[1, 2])  # an unrelated, real booking must stay exactly as it is
    before = snapshot(db)
    assert before["bookings"] == 1 and before["qr_passes"] == 1 and before["reserved"] == 4
    for event_id in EVENTS:
        assert post(client, yes_body(event_id)).status_code == 201
        assert post(client, no_body(event_id)).status_code == 201
    assert snapshot(db) == before
    # No foreign key links RSVPs to the booking tables.
    fks = db.execute(text("SELECT count(*) FROM information_schema.table_constraints "
                          "WHERE table_name = 'event_rsvps' AND constraint_type = 'FOREIGN KEY'")).scalar_one()
    assert fks == 0


def test_rsvp_does_not_touch_the_14_to_21_december_sessions(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    before = snapshot(db)
    assert post(client, yes_body("14-december-2026")).status_code == 201
    assert snapshot(db)["sessions"] == before["sessions"]
    sessions = client.get("/api/v1/sessions?family_size=1")
    assert sessions.status_code == 200 and len(sessions.json()["data"]) == 16


# ================================================================ database constraints
def raw_insert(db: Session, **v) -> None:  # type: ignore[no-untyped-def]
    base = {"event_id": "12-december-2026", "event_date": date(2026, 12, 12), "response": "YES", "full_name": "Ramesh Sharma",
            "mobile_number": "9876543210", "age": 40, "member_count": 2, "submission_key": key()}
    base.update(v)
    db.execute(text("INSERT INTO event_rsvps (event_id, event_date, response, full_name, mobile_number, age, member_count, "
                    "submission_key) VALUES (:event_id, :event_date, :response, :full_name, :mobile_number, :age, "
                    ":member_count, :submission_key)"), base)
    db.commit()


@pytest.mark.parametrize("override", [
    {"event_date": date(2026, 12, 14)},                     # wrong date for the event
    {"event_id": "15-december-2026", "event_date": date(2026, 12, 15)},
    {"response": "XX"},
    {"full_name": None},                                    # YES needs every detail
    {"mobile_number": None},
    {"age": None},
    {"member_count": None},
    {"response": "NO"},                                     # NO must carry no details
    {"mobile_number": "1234567890"},
    {"age": 0},
    {"age": 111},
    {"member_count": 0},
    {"member_count": 21},
    {"submission_key": "short"},
])
def test_database_rejects_invalid_rows(db: Session, override: dict) -> None:
    with pytest.raises(IntegrityError):
        raw_insert(db, **override)
    db.rollback()
    assert rows(db) == []


def test_database_enforces_uniqueness(db: Session) -> None:
    raw_insert(db, submission_key="key-number-one")
    with pytest.raises(IntegrityError):
        raw_insert(db, submission_key="key-number-one", mobile_number="9123456789")  # same event + key
    db.rollback()
    with pytest.raises(IntegrityError):
        raw_insert(db, submission_key="key-number-two")  # same event + mobile, both YES
    db.rollback()
    raw_insert(db, submission_key="key-number-three", event_id="13-december-2026", event_date=date(2026, 12, 13))
    assert len(rows(db)) == 2


def test_row_level_security_is_enabled(db: Session) -> None:
    assert db.execute(text("SELECT relrowsecurity FROM pg_class WHERE relname = 'event_rsvps'")).scalar_one() is True
    indexes = {r[0] for r in db.execute(text("SELECT indexname FROM pg_indexes WHERE tablename = 'event_rsvps'"))}
    assert {"uq_event_rsvps_yes_mobile", "ix_event_rsvps_event_response", "ix_event_rsvps_created_at"} <= indexes


# ================================================================ no public read, admin-only reporting
ADMIN_GETS = [ADMIN, f"{ADMIN}/summary", f"{ADMIN}/export"]


@pytest.mark.parametrize("path", ADMIN_GETS)
def test_admin_endpoints_require_login(client, path: str) -> None:  # type: ignore[no-untyped-def]
    post(client, yes_body())
    r = client.get(path)
    assert r.status_code == 401 and "Ramesh" not in r.text and "9876543210" not in r.text


@pytest.mark.parametrize("path", ADMIN_GETS)
def test_public_cannot_read_rsvps_with_a_forged_or_garbage_token(client, path: str) -> None:  # type: ignore[no-untyped-def]
    post(client, yes_body())
    r = client.get(path, headers=auth("not-a-real-token"))
    assert r.status_code == 401 and "Ramesh" not in r.text


def test_there_is_no_public_read_endpoint(client) -> None:  # type: ignore[no-untyped-def]
    post(client, yes_body())
    for path in (URL, f"{URL}/1", f"{URL}/summary", f"{URL}/12-december-2026", f"{URL}/export"):
        r = client.get(path)
        assert r.status_code in (404, 405), path
        assert "Ramesh" not in r.text and "9876543210" not in r.text


def test_scanner_cannot_read_rsvps(client) -> None:  # type: ignore[no-untyped-def]
    _, token = make_staff("SCANNER", session_id=1)
    for path in ADMIN_GETS:
        assert client.get(path, headers=auth(token)).status_code == 403


def test_supervisor_sees_counts_but_not_personal_data(client, supervisor_token: str) -> None:  # type: ignore[no-untyped-def]
    post(client, yes_body())
    r = client.get(f"{ADMIN}/summary", headers=auth(supervisor_token))
    assert r.status_code == 200 and "Ramesh" not in r.text and "9876543210" not in r.text
    assert client.get(ADMIN, headers=auth(supervisor_token)).status_code == 403
    assert client.get(f"{ADMIN}/export", headers=auth(supervisor_token)).status_code == 403


def test_summary_counts(client, admin_token: str) -> None:  # type: ignore[no-untyped-def]
    post(client, yes_body("12-december-2026", mobile_number="9000000001", member_count=3))
    post(client, yes_body("12-december-2026", mobile_number="9000000002", member_count=2))
    post(client, yes_body("12-december-2026", mobile_number="9000000002", member_count=9))  # duplicate: ignored
    post(client, no_body("12-december-2026"))
    post(client, no_body("13-december-2026"))
    post(client, no_body("13-december-2026"))
    data = client.get(f"{ADMIN}/summary", headers=auth(admin_token)).json()["data"]
    by = {e["event_id"]: e for e in data["events"]}
    assert list(by) == list(EVENTS)  # always all three, in date order, even with no responses
    first = by["12-december-2026"]
    assert (first["yes_count"], first["no_count"], first["expected_attendees"], first["families"],
            first["total_responses"]) == (2, 1, 5, 2, 3)
    assert (by["13-december-2026"]["yes_count"], by["13-december-2026"]["no_count"]) == (0, 2)
    assert by["14-december-2026"]["total_responses"] == 0 and by["14-december-2026"]["event_date"] == "2026-12-14"
    assert data["totals"] == {"yes_count": 2, "no_count": 3, "total_responses": 5, "families": 2, "expected_attendees": 5}


def test_admin_list_with_filters_and_pagination(client, admin_token: str) -> None:  # type: ignore[no-untyped-def]
    for i in range(5):
        post(client, yes_body("12-december-2026", mobile_number=f"900000000{i}", full_name=f"Visitor Number {chr(65 + i)}"))
    post(client, yes_body("14-december-2026", mobile_number="9000000009"))
    post(client, no_body("12-december-2026"))
    h = auth(admin_token)
    r = client.get(f"{ADMIN}?event_id=12-december-2026&response=YES&page_size=2&page=1", headers=h).json()
    assert r["meta"]["total"] == 5 and len(r["data"]) == 2 and r["meta"]["total_pages"] == 3
    item = r["data"][0]
    assert item["full_name"].startswith("Visitor Number") and item["mobile_number"].startswith("900000000")
    assert item["event_date"] == "2026-12-12" and "submission_key" not in item
    assert client.get(f"{ADMIN}?response=NO", headers=h).json()["meta"]["total"] == 1
    assert client.get(f"{ADMIN}", headers=h).json()["meta"]["total"] == 7
    assert client.get(f"{ADMIN}?event_id=nope", headers=h).status_code == 422
    assert client.get(f"{ADMIN}?response=MAYBE", headers=h).status_code == 422


def test_admin_excel_export(client, admin_token: str, db: Session) -> None:  # type: ignore[no-untyped-def]
    post(client, yes_body("12-december-2026", full_name="Ramesh Sharma", mobile_number="9000000001", member_count=4))
    post(client, yes_body("13-december-2026", full_name="रमेश शर्मा", mobile_number="9000000002", member_count=2))
    post(client, no_body("14-december-2026"))
    r = client.get(f"{ADMIN}/export", headers=auth(admin_token))
    assert r.status_code == 200
    assert "spreadsheetml" in r.headers["content-type"] and r.headers["cache-control"] == "no-store"
    assert "event-rsvps.xlsx" in r.headers["content-disposition"]
    wb = load_workbook(io.BytesIO(r.content))
    assert wb.sheetnames == ["Summary", "RSVPs"]
    summary = list(wb["Summary"].iter_rows(values_only=True))
    assert summary[0][0] == "Event date" and len(summary) == 5  # header, three events, total
    assert summary[-1][0] == "Total" and summary[-1][2:] == (2, 1, 3, 6)
    data = list(wb["RSVPs"].iter_rows(values_only=True))
    assert len(data) == 4 and data[0][3] == "Full name"
    by_name = {row[3]: row for row in data[1:]}
    assert by_name["Ramesh Sharma"][4] == "9000000001" and by_name["Ramesh Sharma"][6] == 4
    assert "रमेश शर्मा" in by_name
    assert by_name[None][2] == "NO" and by_name[None][4] is None
    audit_rows = db.execute(text("SELECT count(*) FROM audit_logs WHERE action = 'EVENT_RSVPS_EXPORTED'")).scalar_one()
    assert audit_rows == 1
    # The audit row records only a row count, no personal data.
    payload = db.execute(text("SELECT new_values::text FROM audit_logs WHERE action = 'EVENT_RSVPS_EXPORTED'")).scalar_one()
    assert "Ramesh" not in payload and "9000000001" not in payload


def test_export_neutralises_spreadsheet_formulas(client, admin_token: str) -> None:  # type: ignore[no-untyped-def]
    # Names may not start with "=" (validation), but the export guard is verified on the writer directly.
    from app.services.xlsx_stream import XlsxStream

    buf = io.BytesIO()
    with XlsxStream(buf) as book, book.sheet("T", ["a"]) as sheet:
        sheet.append(["=HYPERLINK(\"http://evil\")"])
    assert load_workbook(io.BytesIO(buf.getvalue()))["T"]["A2"].value.startswith("'")
    assert post(client, yes_body(full_name="=cmd|' /C calc'!A0")).status_code == 422


def test_empty_export_is_valid(client, admin_token: str) -> None:  # type: ignore[no-untyped-def]
    r = client.get(f"{ADMIN}/export", headers=auth(admin_token))
    wb = load_workbook(io.BytesIO(r.content))
    assert len(list(wb["RSVPs"].iter_rows(values_only=True))) == 1
