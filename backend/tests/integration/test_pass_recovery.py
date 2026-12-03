"""Volunteer-assisted pass recovery (staff only): search by registered mobile -> identity check -> existing pass.

Covers: authorised search (ADMIN, SUPERVISOR and every active SCANNER, no email allowlist), no existence oracle, authorisation, multiple bookings, identity check before any QR
disclosure, failed checks, recovery of the EXISTING pass, scanner + per-member check-in with the recovered QR,
no new booking / no capacity change, audit trail and rate limits.
"""

from __future__ import annotations

import json
from datetime import timedelta

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import get_settings
from app.services.qr_service import QrService
from tests.conftest import (
    BEFORE_EVENT,
    DURING_SESSION_1,
    assert_capacity_consistent,
    auth,
    make_staff,
    register_ok,
    registration_payload,
    unique_mobile,
)

BASE = "/api/v1/staff/pass-recovery"
GOOD = {"id_checked": True, "id_type": "AADHAAR", "coordinator_name": "Rahul Sharma", "city": "Agra"}


def search(client, token: str, mobile: str):  # type: ignore[no-untyped-def]
    return client.post(f"{BASE}/search", json={"mobile": mobile}, headers=auth(token))


def verify(client, token: str, ref: str, **answers):  # type: ignore[no-untyped-def]
    body = {"ref": ref, **(answers or GOOD)}
    return client.post(f"{BASE}/verify", json=body, headers=auth(token))


def find_ref(client, token: str, mobile: str, index: int = 0) -> str:  # type: ignore[no-untyped-def]
    r = search(client, token, mobile)
    assert r.status_code == 200, r.text
    return r.json()["data"]["results"][index]["ref"]


def grant_for(client, token: str, mobile: str) -> str:  # type: ignore[no-untyped-def]
    r = verify(client, token, find_ref(client, token, mobile))
    assert r.status_code == 200 and r.json()["data"]["verified"] is True, r.text
    return r.json()["data"]["grant"]


def family(client, **kw):  # type: ignore[no-untyped-def]
    mobile = unique_mobile()
    return mobile, register_ok(client, mobile=mobile, **kw)


# ----------------------------------------------------------------- 1. search
def test_authorised_staff_can_search_by_registered_mobile(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client, members=3, sessions=[1, 3])
    for role in ("SUPERVISOR", "ADMIN"):
        token = make_staff(role)[1]
        for typed in (mobile, f"+91 {mobile[:5]} {mobile[5:]}", f"0{mobile}", f"91{mobile}"):
            r = search(client, token, typed)
            assert r.status_code == 200, r.text
            out = r.json()["data"]
            assert out["result_count"] == 1
            b = out["results"][0]
            assert b["status"] == "CONFIRMED" and b["member_count"] == 3
            assert [s["event_date"] for s in b["sessions"]] == ["2026-12-14", "2026-12-15"]
            assert [s["slot"] for s in b["sessions"]] == ["MORNING", "MORNING"]
            assert len(b["members_masked"]) == 3
    assert data["booking_number"]


def test_search_response_is_masked_and_has_no_qr_or_kund(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client, members=2)
    token = make_staff("SUPERVISOR")[1]
    r = search(client, token, mobile)
    raw = r.text
    b = r.json()["data"]["results"][0]
    assert b["booking_number_masked"].startswith("MY26-") and "*" in b["booking_number_masked"]
    assert b["booking_number_masked"] != data["booking_number"]
    assert data["booking_number"] not in raw and mobile not in raw
    for secret in ("Rahul Sharma", "Priya Sharma", "Agra", "282001", data["qr_pass"]["token"], "token", "kund_number", "qr_payload"):
        assert secret not in raw, secret
    assert b["coordinator_name_masked"] == "R**** S*****"


def test_search_rejects_a_malformed_number_the_same_way_whether_registered_or_not(client) -> None:  # type: ignore[no-untyped-def]
    family(client)
    token = make_staff("SUPERVISOR")[1]
    assert search(client, token, "12345").status_code == 422
    assert search(client, token, "5876543210").status_code == 422  # does not start with 6-9


# ------------------------------------------------- 2. no existence oracle
def test_unknown_number_gives_the_same_status_and_shape_as_a_known_one(client) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client)
    token = make_staff("SUPERVISOR")[1]
    known = search(client, token, mobile)
    unknown = search(client, token, "9111111111")
    assert known.status_code == unknown.status_code == 200
    assert set(known.json()) == set(unknown.json()) and set(known.json()["data"]) == set(unknown.json()["data"])
    assert unknown.json()["data"] == {"results": [], "result_count": 0}
    assert "error" not in known.json() and "error" not in unknown.json()
    assert known.headers.get("content-type") == unknown.headers.get("content-type")


def test_verification_failure_is_identical_for_wrong_details_on_any_booking(client) -> None:  # type: ignore[no-untyped-def]
    mobile_a, _ = family(client)
    mobile_b, _ = family(client)
    token = make_staff("SUPERVISOR")[1]
    wrong = {"id_checked": True, "id_type": "PAN", "coordinator_name": "Nobody", "city": "Nowhere"}
    out = []
    for m in (mobile_a, mobile_b):
        r = verify(client, token, find_ref(client, token, m), **wrong)
        assert r.status_code == 200
        out.append(r.json()["data"])
    assert set(out[0]) == set(out[1]) == {"verified", "attempts_left"}


# ------------------------------------------------------- 3. authorisation
def test_recovery_endpoints_need_a_staff_login(client) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client)
    calls = [
        ("get", "/access", None), ("post", "/search", {"mobile": mobile}),
        ("post", "/verify", {"ref": "x" * 30, **GOOD}), ("post", "/pass", {"grant": "x" * 30}),
        ("post", "/pass/image", {"grant": "x" * 30}), ("post", "/reissue", {"grant": "x" * 30, "confirm": True}),
    ]  # fmt: skip
    for method, path, body in calls:
        r = getattr(client, method)(BASE + path, **({"json": body} if body is not None else {}))
        assert r.status_code == 401, (path, r.status_code)
        bad = getattr(client, method)(BASE + path, headers=auth("not-a-token"), **({"json": body} if body is not None else {}))
        assert bad.status_code == 401, path


def test_every_active_scanner_gets_recovery_access_without_any_email_allowlist(client) -> None:  # type: ignore[no-untyped-def]
    assert not hasattr(get_settings(), "PASS_RECOVERY_SCANNER_EMAILS")  # the allowlist setting is gone
    mobile, data = family(client, members=2)
    for email in ("gate1@example.org", None, "someone.else@example.org"):  # arbitrary, never configured anywhere
        _, tok = make_staff("SCANNER", session_id=1, email=email)
        assert client.get(f"{BASE}/access", headers=auth(tok)).json()["data"] == {"allowed": True, "can_reissue": False}
        r = search(client, tok, mobile)
        assert r.status_code == 200 and r.json()["data"]["result_count"] == 1
        assert data["booking_number"] not in r.text and mobile not in r.text  # still masked for a volunteer
    # staff roles are unchanged
    for role in ("SUPERVISOR", "ADMIN"):
        tok = make_staff(role)[1]
        assert client.get(f"{BASE}/access", headers=auth(tok)).json()["data"] == {"allowed": True, "can_reissue": True}


def test_a_scanner_can_run_the_whole_recovery_flow_and_download_the_existing_pass(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client, members=3, sessions=[1, 3])
    _, gate = make_staff("SCANNER", session_id=1)
    ref = find_ref(client, gate, mobile)
    v = verify(client, gate, ref).json()["data"]
    assert v["verified"] is True and v["recoverable"] is True and v["booking_number"] == data["booking_number"]
    shown = client.post(f"{BASE}/pass", json={"grant": v["grant"]}, headers=auth(gate)).json()["data"]
    assert shown["recoverable"] is True and shown["can_reissue"] is False
    assert shown["pass"]["qr_payload"] == data["qr_pass"]["qr_payload"]  # the same QR, not a new one
    img = client.post(f"{BASE}/pass/image", json={"grant": v["grant"]}, headers=auth(gate))
    assert img.status_code == 200 and img.headers["content-type"] == "image/png" and img.headers["cache-control"] == "no-store"
    assert img.content == QrService.render(data["qr_pass"]["token"], "png", 8)
    assert client.post("/api/v1/qr/pass", json={"token": data["qr_pass"]["token"]}).status_code == 200  # still valid


def test_two_scanners_use_recovery_independently(client) -> None:  # type: ignore[no-untyped-def]
    mobile_a, data_a = family(client, members=2)
    mobile_b, data_b = family(client, members=3)
    g1, g2 = make_staff("SCANNER", session_id=1)[1], make_staff("SCANNER", session_id=3)[1]
    ref1, ref2 = find_ref(client, g1, mobile_a), find_ref(client, g2, mobile_b)
    grant1 = verify(client, g1, ref1).json()["data"]["grant"]
    grant2 = verify(client, g2, ref2).json()["data"]["grant"]
    one = client.post(f"{BASE}/pass", json={"grant": grant1}, headers=auth(g1)).json()["data"]["pass"]
    two = client.post(f"{BASE}/pass", json={"grant": grant2}, headers=auth(g2)).json()["data"]["pass"]
    assert one["booking_number"] == data_a["booking_number"] and two["booking_number"] == data_b["booking_number"]
    assert client.post(f"{BASE}/pass/image", json={"grant": grant1}, headers=auth(g1)).status_code == 200
    assert client.post(f"{BASE}/pass/image", json={"grant": grant2}, headers=auth(g2)).status_code == 200


def test_inactive_scanner_is_denied_everywhere(client, admin_token: str) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client)
    user, gate = make_staff("SCANNER", session_id=1)
    grant = grant_for(client, gate, mobile)  # works while the account is active
    off = client.patch(f"/api/v1/admin/users/{user.id}", json={"is_active": False}, headers=auth(admin_token))
    assert off.status_code == 200 and off.json()["data"]["is_active"] is False
    for method, path, body in [
        ("get", "/access", None), ("post", "/search", {"mobile": mobile}), ("post", "/verify", {"ref": "x" * 30, **GOOD}),
        ("post", "/pass", {"grant": grant}), ("post", "/pass/image", {"grant": grant}),
        ("post", "/reissue", {"grant": grant, "confirm": True}),
    ]:  # fmt: skip
        r = getattr(client, method)(BASE + path, headers=auth(gate), **({"json": body} if body is not None else {}))
        assert r.status_code == 401, (path, r.status_code)  # a deactivated account's token is refused outright


def test_unauthorised_roles_and_callers_are_denied(client) -> None:  # type: ignore[no-untyped-def]
    from types import SimpleNamespace

    import pytest

    from app.core.errors import Forbidden
    from app.core.permissions import can_recover_passes, require_pass_recovery

    assert [can_recover_passes(SimpleNamespace(role=r)) for r in ("ADMIN", "SUPERVISOR", "SCANNER")] == [True] * 3  # type: ignore[arg-type]
    for role in ("GUEST", "VOLUNTEER", "", "scanner", "PUBLIC"):  # any other / mis-cased role
        assert can_recover_passes(SimpleNamespace(role=role)) is False  # type: ignore[arg-type]
        with pytest.raises(Forbidden):
            require_pass_recovery(SimpleNamespace(role=role))  # type: ignore[arg-type]
    mobile, _ = family(client)
    assert search(client, "", mobile).status_code == 401  # empty bearer
    assert client.post(f"{BASE}/search", json={"mobile": mobile}).status_code == 401  # public
    assert client.get(f"{BASE}/access").status_code == 401


def test_a_scanner_cannot_use_another_volunteers_ref_or_grant(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client)
    a, b = make_staff("SCANNER", session_id=1)[1], make_staff("SCANNER", session_id=1)[1]
    ref = find_ref(client, a, mobile)
    assert verify(client, b, ref).status_code == 400  # B cannot verify with A's ref
    grant = verify(client, a, ref).json()["data"]["grant"]
    for path in ("/pass", "/pass/image"):
        r = client.post(BASE + path, json={"grant": grant}, headers=auth(b))
        assert r.status_code == 400 and r.json()["error"]["code"] == "RECOVERY_INVALID", path
        assert data["qr_pass"]["token"] not in r.text
    # even a supervisor cannot ride on a gate volunteer's grant
    sup = make_staff("SUPERVISOR")[1]
    assert client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(sup)).status_code == 400
    assert client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(a)).status_code == 200  # the owner still can


def test_scanner_recovery_still_needs_the_identity_check_and_expires(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client)
    gate = make_staff("SCANNER", session_id=1)[1]
    ref = find_ref(client, gate, mobile)
    for path in ("/pass", "/pass/image"):  # no grant at all, or the ref instead of a grant
        assert client.post(BASE + path, json={}, headers=auth(gate)).status_code == 422
        forged = client.post(BASE + path, json={"grant": ref}, headers=auth(gate))
        assert forged.status_code == 400 and data["qr_pass"]["token"] not in forged.text
    assert verify(client, gate, ref, **{**GOOD, "id_checked": False}).status_code == 422  # photo-ID tick is mandatory
    wrong = verify(client, gate, ref, id_checked=True, id_type="PAN", coordinator_name="Nobody", city="Nowhere")
    assert wrong.status_code == 200 and wrong.json()["data"]["verified"] is False and "grant" not in wrong.json()["data"]
    grant = verify(client, gate, ref).json()["data"]["grant"]
    clock.freeze(BEFORE_EVENT + timedelta(minutes=get_settings().RECOVERY_GRANT_MINUTES + 1))
    for path in ("/pass", "/pass/image"):  # an expired grant cannot retrieve the pass
        r = client.post(BASE + path, json={"grant": grant}, headers=auth(gate))
        assert r.status_code == 400 and r.json()["error"]["code"] == "RECOVERY_EXPIRED", path


def test_scanner_recovery_is_audited_with_the_volunteers_identity_and_no_secrets(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client, members=2)
    user, gate = make_staff("SCANNER", session_id=1)
    search(client, gate, mobile)
    ref = find_ref(client, gate, mobile)
    verify(client, gate, ref, id_checked=True, id_type="PAN", coordinator_name="Wrong", city="Wrong")
    grant = grant_for(client, gate, mobile)
    client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(gate))
    client.post(f"{BASE}/pass/image", json={"grant": grant}, headers=auth(gate))
    rows = db.execute(
        text("SELECT action, actor_id, actor_role, entity_id, new_values FROM audit_logs WHERE action LIKE 'PASS_RECOVERY_%' ORDER BY id")
    ).all()
    actions = {r[0] for r in rows}
    assert {
        "PASS_RECOVERY_SEARCH", "PASS_RECOVERY_VERIFY_FAILED", "PASS_RECOVERY_VERIFIED",
        "PASS_RECOVERY_PASS_VIEWED", "PASS_RECOVERY_PASS_DOWNLOADED",
    } <= actions  # fmt: skip
    assert all(str(r[1]) == str(user.id) and r[2] == "SCANNER" for r in rows)  # who did it, as a volunteer
    dump = json.dumps([[str(c) for c in r] for r in rows])
    for secret in (data["qr_pass"]["token"], mobile, "Rahul Sharma", "Agra", "Wrong", grant, ref):
        assert secret not in dump, secret


def test_scanner_search_and_verify_remain_rate_limited(client, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client)
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_RECOVERY_SEARCH", "100/minute")
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_RECOVERY_SEARCH_HOURLY", "3/hour")
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_RECOVERY_VERIFY", "2/minute")
    gate = make_staff("SCANNER", session_id=1)[1]
    ref = find_ref(client, gate, mobile)  # search 1
    assert search(client, gate, mobile).status_code == 200  # search 2
    assert search(client, gate, mobile).status_code == 200  # search 3
    r = search(client, gate, mobile)
    assert r.status_code == 429 and r.json()["error"]["code"] == "RATE_LIMITED"
    for _ in range(2):
        assert verify(client, gate, ref).status_code == 200
    assert verify(client, gate, ref).status_code == 429


def test_a_scanner_cannot_reissue_and_nothing_changes(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client)
    db.execute(text("UPDATE idempotency_records SET encrypted_secret = NULL"))  # token not retained: a reissue would be offered
    db.commit()
    gate = make_staff("SCANNER", session_id=1)[1]
    grant = grant_for(client, gate, mobile)
    shown = client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(gate)).json()["data"]
    assert shown["recoverable"] is False and shown["can_reissue"] is False
    assert client.post(f"{BASE}/reissue", json={"grant": grant, "confirm": True}, headers=auth(gate)).status_code == 403
    assert client.post("/api/v1/qr/pass", json={"token": data["qr_pass"]["token"]}).status_code == 200  # old pass not revoked
    assert db.execute(text("SELECT count(*) FROM audit_logs WHERE action IN ('QR_REGENERATED', 'PASS_RECOVERY_REISSUED')")).scalar() == 0


def test_ref_and_grant_cannot_be_used_as_a_login_and_are_bound_to_the_volunteer(client) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client)
    a, b = make_staff("SUPERVISOR")[1], make_staff("SUPERVISOR")[1]
    ref = find_ref(client, a, mobile)
    assert client.get("/api/v1/auth/me", headers=auth(ref)).status_code == 401
    # Volunteer B cannot use volunteer A's ref or grant.
    assert verify(client, b, ref).status_code == 400
    grant = verify(client, a, ref).json()["data"]["grant"]
    assert client.get("/api/v1/auth/me", headers=auth(grant)).status_code == 401
    r = client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(b))
    assert r.status_code == 400 and r.json()["error"]["code"] == "RECOVERY_INVALID"
    # A ref is not a grant.
    assert client.post(f"{BASE}/pass", json={"grant": ref}, headers=auth(a)).status_code == 400


def test_public_pass_endpoints_are_unchanged_and_no_public_recovery_route_exists(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client)
    assert client.post("/api/v1/qr/pass", json={"token": data["qr_pass"]["token"]}).status_code == 200
    for path in ("/search", "/pass"):
        assert client.post(f"/api/v1/qr{path}", json={"mobile": mobile}).status_code in (404, 405, 422)


# ----------------------------------------------- 4. multiple bookings
def test_search_lists_every_booking_for_the_number(client) -> None:  # type: ignore[no-untyped-def]
    mobile = unique_mobile()
    first = register_ok(client, mobile=mobile, members=2, sessions=[1])
    second = register_ok(client, mobile=mobile, members=4, sessions=[3, 5])
    token = make_staff("SUPERVISOR")[1]
    out = search(client, token, mobile).json()["data"]
    assert out["result_count"] == 2
    by_members = {r["member_count"]: r for r in out["results"]}
    assert set(by_members) == {2, 4}
    assert len(by_members[4]["sessions"]) == 2 and len(by_members[2]["sessions"]) == 1
    assert len({r["ref"] for r in out["results"]}) == 2
    # Each result verifies and recovers ITS OWN pass.
    for r, expected in ((by_members[2], first), (by_members[4], second)):
        g = verify(client, token, r["ref"]).json()["data"]["grant"]
        shown = client.post(f"{BASE}/pass", json={"grant": g}, headers=auth(token)).json()["data"]
        assert shown["pass"]["booking_number"] == expected["booking_number"]


# --------------------------- 5 + 6. identity check before any QR disclosure
def test_no_qr_data_without_a_verified_grant(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client)
    token = make_staff("SUPERVISOR")[1]
    ref = find_ref(client, token, mobile)
    for path, body in (("/pass", {}), ("/pass/image", {}), ("/reissue", {"confirm": True})):
        missing = client.post(BASE + path, json=body, headers=auth(token))
        assert missing.status_code == 422, path
        forged = client.post(BASE + path, json={"grant": "a.b.c" * 8, **body}, headers=auth(token))
        assert forged.status_code == 400 and data["qr_pass"]["token"] not in forged.text, path
        with_ref = client.post(BASE + path, json={"grant": ref, **body}, headers=auth(token))
        assert with_ref.status_code == 400, path


def test_photo_id_confirmation_is_mandatory(client) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client)
    token = make_staff("SUPERVISOR")[1]
    ref = find_ref(client, token, mobile)
    r = verify(client, token, ref, **{**GOOD, "id_checked": False})
    assert r.status_code == 422
    r = client.post(f"{BASE}/verify", json={"ref": ref, "coordinator_name": "Rahul Sharma", "city": "Agra"}, headers=auth(token))
    assert r.status_code == 422  # id_checked / id_type missing


def test_failed_verification_reveals_nothing(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client)
    token = make_staff("SUPERVISOR")[1]
    ref = find_ref(client, token, mobile)
    for answers in (
        {"coordinator_name": "Rahul Sharma"},  # only one detail
        {"coordinator_name": "Rahul Sharma", "city": "Mathura"},  # one right, one wrong
        {"coordinator_name": "Someone", "member_name": "Else", "city": "Elsewhere", "pincode": "110001"},
    ):
        r = verify(client, token, ref, **{"id_checked": True, "id_type": "PAN", **answers})
        assert r.status_code == 200 and r.json()["data"]["verified"] is False
        body = r.text
        assert "grant" not in r.json()["data"]
        for leak in (data["qr_pass"]["token"], data["booking_number"], "qr_payload", "Agra", "282001"):
            assert leak not in body, leak


def test_booking_is_locked_after_repeated_wrong_answers_even_for_another_volunteer(client) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client)
    a, b = make_staff("SUPERVISOR")[1], make_staff("SUPERVISOR")[1]
    ref_a, ref_b = find_ref(client, a, mobile), find_ref(client, b, mobile)
    wrong = {"id_checked": True, "id_type": "PAN", "coordinator_name": "No One", "city": "Nowhere"}
    left = None
    for _ in range(get_settings().RECOVERY_VERIFY_MAX_FAILURES):
        r = verify(client, a, ref_a, **wrong)
        assert r.status_code == 200
        left = r.json()["data"]["attempts_left"]
    assert left == 0
    for tok, ref in ((a, ref_a), (b, ref_b)):  # even the CORRECT answers are refused while locked
        r = verify(client, tok, ref)
        assert r.status_code == 429 and r.json()["error"]["code"] == "VERIFICATION_LOCKED"


def test_verification_needs_two_matching_details_and_matching_is_forgiving_about_case_and_spacing(client) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client, members=2)
    token = make_staff("SUPERVISOR")[1]
    ref = find_ref(client, token, mobile)
    base = {"id_checked": True, "id_type": "VOTER_ID"}
    ok = verify(client, token, ref, **base, member_name="  priya   SHARMA ", pincode="282001")
    assert ok.json()["data"]["verified"] is True


def test_verification_and_grant_expire(client) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client)
    token = make_staff("SUPERVISOR")[1]
    ref = find_ref(client, token, mobile)
    grant = verify(client, token, ref).json()["data"]["grant"]
    clock.freeze(BEFORE_EVENT + timedelta(minutes=get_settings().RECOVERY_GRANT_MINUTES + 1))
    r = client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(token))
    assert r.status_code == 400 and r.json()["error"]["code"] == "RECOVERY_EXPIRED"
    clock.freeze(BEFORE_EVENT + timedelta(minutes=45))
    assert verify(client, token, ref).json()["error"]["code"] == "RECOVERY_EXPIRED"


def test_cancelled_booking_cannot_be_verified_or_recovered(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client)
    sup = make_staff("SUPERVISOR")[1]
    grant = grant_for(client, sup, mobile)
    ref = find_ref(client, sup, mobile)
    assert client.post(f"/api/v1/bookings/{data['booking_number']}/cancel", json={"reason": "test"}, headers=auth(sup)).status_code == 200
    assert search(client, sup, mobile).json()["data"]["results"][0]["status"] == "CANCELLED"
    assert verify(client, sup, ref).status_code == 409
    assert client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(sup)).status_code == 409


# ----------------------------------- 7. the EXISTING pass is recovered
def test_successful_recovery_returns_the_existing_qr_pass(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client, members=3, sessions=[1, 3])
    token = make_staff("SUPERVISOR")[1]
    ref = find_ref(client, token, mobile)
    v = verify(client, token, ref).json()["data"]
    assert v["verified"] is True and v["recoverable"] is True and v["booking_number"] == data["booking_number"]
    shown = client.post(f"{BASE}/pass", json={"grant": v["grant"]}, headers=auth(token)).json()["data"]
    assert shown["recoverable"] is True
    p = shown["pass"]
    assert p["booking_number"] == data["booking_number"]
    assert p["qr_payload"] == data["qr_pass"]["qr_payload"]  # same QR token, not a new one
    assert [m["full_name"] for m in p["members"]] == [m["full_name"] for m in register_family_members(data)]
    assert [r["session_id"] for r in p["reservations"]] == [1, 3]
    assert [r["kund_number"] for r in p["reservations"]] == [r["kund_number"] for r in data["reservations"]]
    # The image is the very QR image of the original token.
    img = client.post(f"{BASE}/pass/image", json={"grant": v["grant"]}, headers=auth(token))
    assert img.status_code == 200 and img.headers["content-type"] == "image/png" and img.headers["cache-control"] == "no-store"
    assert img.content == QrService.render(data["qr_pass"]["token"], "png", 8)
    svg = client.post(f"{BASE}/pass/image", json={"grant": v["grant"], "format": "svg"}, headers=auth(token))
    assert svg.status_code == 200 and b"<svg" in svg.content


def register_family_members(data: dict) -> list[dict]:
    return [{"full_name": n} for n in ("Rahul Sharma", "Priya Sharma", "Aarav Sharma")]


def test_when_the_original_token_is_gone_recovery_says_so_and_never_invents_one(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client)
    token = make_staff("SUPERVISOR")[1]
    db.execute(text("UPDATE idempotency_records SET encrypted_secret = NULL"))  # what the purge job does after 24 h
    db.commit()
    v = verify(client, token, find_ref(client, token, mobile)).json()["data"]
    assert v["verified"] is True and v["recoverable"] is False and v["not_recoverable_reason"] == "TOKEN_NOT_RETAINED"
    shown = client.post(f"{BASE}/pass", json={"grant": v["grant"]}, headers=auth(token)).json()["data"]
    assert shown["recoverable"] is False and shown["can_reissue"] is True and shown["pass"]["qr_payload"] is None
    assert shown["pass"]["booking_number"] == data["booking_number"]  # the family details are still shown
    img = client.post(f"{BASE}/pass/image", json={"grant": v["grant"]}, headers=auth(token))
    assert img.status_code == 409 and img.json()["error"]["code"] == "PASS_NOT_RECOVERABLE"
    # nothing changed: the original pass still works
    assert client.post("/api/v1/qr/pass", json={"token": data["qr_pass"]["token"]}).status_code == 200


def test_reissue_keeps_the_booking_and_seats_and_replaces_only_the_pass(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client, members=3, sessions=[1, 3])
    sup = make_staff("SUPERVISOR")[1]
    db.execute(text("UPDATE idempotency_records SET encrypted_secret = NULL"))
    db.commit()
    grant = grant_for(client, sup, mobile)
    assert client.post(f"{BASE}/reissue", json={"grant": grant, "confirm": False}, headers=auth(sup)).status_code == 422
    r = client.post(f"{BASE}/reissue", json={"grant": grant, "confirm": True}, headers=auth(sup))
    assert r.status_code == 200, r.text
    out = r.json()["data"]
    assert out["reissued"] is True and out["token"] != data["qr_pass"]["token"]
    assert out["pass"]["booking_number"] == data["booking_number"]
    assert [x["kund_number"] for x in out["pass"]["reservations"]] == [x["kund_number"] for x in data["reservations"]]
    assert client.post("/api/v1/qr/pass", json={"token": data["qr_pass"]["token"]}).status_code == 404  # old pass revoked
    assert client.post("/api/v1/qr/pass", json={"token": out["token"]}).status_code == 200
    assert db.execute(text("SELECT count(*) FROM qr_passes WHERE is_active")).scalar() == 1


def test_only_supervisors_and_admins_can_reissue(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client)
    db.execute(text("UPDATE idempotency_records SET encrypted_secret = NULL"))
    db.commit()
    _, gate = make_staff("SCANNER", session_id=1)
    grant = grant_for(client, gate, mobile)
    assert client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(gate)).json()["data"]["can_reissue"] is False
    r = client.post(f"{BASE}/reissue", json={"grant": grant, "confirm": True}, headers=auth(gate))
    assert r.status_code == 403
    assert client.post("/api/v1/qr/pass", json={"token": "x" * 43}).status_code == 404


# --------------- 8 + 9. recovered QR works with the scanner, per member
def test_recovered_qr_works_with_the_scanner_and_individual_checkins(client) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client, members=3, sessions=[1, 3])
    sup = make_staff("SUPERVISOR")[1]
    grant = grant_for(client, sup, mobile)
    recovered = client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(sup)).json()["data"]["pass"]["qr_payload"]
    clock.freeze(DURING_SESSION_1)
    gate = make_staff("SCANNER", session_id=1)[1]
    scan = client.post("/api/v1/scanner/scan", json={"qr_payload": recovered}, headers=auth(gate)).json()["data"]
    assert scan["status"] == "VALID" and scan["booking_number"] == data["booking_number"]
    assert scan["kund_number"] == data["reservations"][0]["kund_number"]
    assert [m["member_number"] for m in scan["roster"]] == [1, 2, 3]
    first = client.post("/api/v1/scanner/checkin", json={"qr_payload": recovered, "member_number": 1}, headers=auth(gate)).json()["data"]
    assert first["status"] == "CHECKIN_SUCCESS" and first["checked_in_count"] == 1
    roster = client.post("/api/v1/scanner/scan", json={"qr_payload": recovered}, headers=auth(gate)).json()["data"]["roster"]
    assert [m["checked_in"] for m in roster] == [True, False, False]  # members check in one by one, not the whole family
    dup = client.post("/api/v1/scanner/checkin", json={"qr_payload": recovered, "member_number": 1}, headers=auth(gate)).json()["data"]
    assert dup["status"] == "ALREADY_CHECKED_IN"
    assert client.post("/api/v1/scanner/checkin", json={"qr_payload": recovered, "member_number": 2}, headers=auth(gate)).json()["data"]["status"] == "CHECKIN_SUCCESS"


def test_reissued_qr_scans_and_the_old_one_does_not(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client, members=2, sessions=[1])
    sup = make_staff("SUPERVISOR")[1]
    db.execute(text("UPDATE idempotency_records SET encrypted_secret = NULL"))
    db.commit()
    out = client.post(f"{BASE}/reissue", json={"grant": grant_for(client, sup, mobile), "confirm": True}, headers=auth(sup)).json()["data"]
    clock.freeze(DURING_SESSION_1)
    gate = make_staff("SCANNER", session_id=1)[1]
    ok = client.post("/api/v1/scanner/scan", json={"qr_payload": out["qr_payload"]}, headers=auth(gate)).json()["data"]
    assert ok["status"] == "VALID" and ok["booking_number"] == data["booking_number"]
    old = client.post("/api/v1/scanner/scan", json={"qr_payload": data["qr_pass"]["qr_payload"]}, headers=auth(gate)).json()["data"]
    assert old["status"] != "VALID"


# ---------------------- 10 + 11. no booking created, no capacity consumed
def _counts(db: Session) -> tuple:
    db.rollback()
    return (
        db.execute(text("SELECT count(*) FROM bookings")).scalar(),
        db.execute(text("SELECT count(*) FROM booking_sessions")).scalar(),
        db.execute(text("SELECT count(*) FROM family_members")).scalar(),
        db.execute(text("SELECT coalesce(sum(reserved_count), 0) FROM kund_session_capacity")).scalar(),
        db.execute(text("SELECT string_agg(kund_id::text || ':' || session_id::text || ':' || status, ',' ORDER BY id) FROM booking_sessions")).scalar(),
    )


def test_recovery_creates_no_booking_and_consumes_no_capacity(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client, members=4, sessions=[1, 3])
    sup = make_staff("SUPERVISOR")[1]
    before = _counts(db)
    assert before[0] == 1 and before[3] == 8  # one family, 4 people x 2 sessions
    search(client, sup, mobile)
    search(client, sup, "9222222222")
    ref = find_ref(client, sup, mobile)
    verify(client, sup, ref, id_checked=True, id_type="PAN", coordinator_name="Wrong", city="Wrong")
    grant = grant_for(client, sup, mobile)
    client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(sup))
    client.post(f"{BASE}/pass/image", json={"grant": grant}, headers=auth(sup))
    db.execute(text("UPDATE idempotency_records SET encrypted_secret = NULL"))
    db.commit()
    client.post(f"{BASE}/reissue", json={"grant": grant, "confirm": True}, headers=auth(sup))
    after = _counts(db)
    assert after == before
    assert_capacity_consistent(db)


# ------------------------------------------------------------- 12. audit
def test_every_recovery_action_is_audited_without_secrets(client, db: Session) -> None:  # type: ignore[no-untyped-def]
    mobile, data = family(client, members=2)
    user, sup = make_staff("SUPERVISOR")
    search(client, sup, mobile)
    search(client, sup, "9333333333")  # an empty search is an attempt too
    ref = find_ref(client, sup, mobile)
    verify(client, sup, ref, id_checked=True, id_type="PAN", coordinator_name="Wrong", city="Wrong")
    grant = grant_for(client, sup, mobile)
    client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(sup))
    client.post(f"{BASE}/pass/image", json={"grant": grant}, headers=auth(sup))
    db.execute(text("UPDATE idempotency_records SET encrypted_secret = NULL"))
    db.commit()
    client.post(f"{BASE}/pass", json={"grant": grant}, headers=auth(sup))
    client.post(f"{BASE}/reissue", json={"grant": grant, "confirm": True}, headers=auth(sup))

    rows = db.execute(
        text("SELECT action, actor_id, actor_role, entity_id, new_values, created_at FROM audit_logs WHERE action LIKE 'PASS_RECOVERY_%' ORDER BY id")
    ).all()
    actions = [r[0] for r in rows]
    for needed in (
        "PASS_RECOVERY_SEARCH", "PASS_RECOVERY_VERIFY_FAILED", "PASS_RECOVERY_VERIFIED", "PASS_RECOVERY_PASS_VIEWED",
        "PASS_RECOVERY_PASS_DOWNLOADED", "PASS_RECOVERY_NOT_RECOVERABLE", "PASS_RECOVERY_REISSUED",
    ):  # fmt: skip
        assert needed in actions, needed
    assert actions.count("PASS_RECOVERY_SEARCH") == 4  # search, search, find_ref, find_ref (grant_for)
    assert all(str(r[1]) == str(user.id) and r[2] == "SUPERVISOR" and r[5] is not None for r in rows)  # who + when
    for r in rows:
        if r[0] != "PASS_RECOVERY_SEARCH":
            assert r[3] == data["booking_number"]  # booking reference
    verified = [r for r in rows if r[0] == "PASS_RECOVERY_VERIFIED"][0][4]
    failed = [r for r in rows if r[0] == "PASS_RECOVERY_VERIFY_FAILED"][0][4]
    assert verified["result"] == "VERIFIED" and verified["id_checked"] is True and verified["id_type"] == "AADHAAR"
    assert failed["result"] == "FAILED" and failed["details_matched"] == 0
    # The existing QR_REGENERATED audit row is written by the reused reissue code as well.
    assert db.execute(text("SELECT count(*) FROM audit_logs WHERE action = 'QR_REGENERATED'")).scalar() == 1
    dump = json.dumps([[str(c) for c in r] for r in rows])
    for secret in (data["qr_pass"]["token"], mobile, "Rahul Sharma", "Agra", "Wrong", grant, ref):
        assert secret not in dump, secret


# ---------------------------------------------------------- 13. rate limits
def test_search_is_rate_limited_per_account(client, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_RECOVERY_SEARCH", "3/minute")
    a, _b = make_staff("SUPERVISOR")[1], make_staff("SUPERVISOR")[1]
    for _ in range(3):
        assert search(client, a, "9444444444").status_code == 200
    r = search(client, a, "9444444444")
    assert r.status_code == 429 and r.json()["error"]["code"] == "RATE_LIMITED" and r.headers.get("Retry-After")


def test_search_is_rate_limited_per_ip_across_accounts(client, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_RECOVERY_SEARCH", "3/minute")
    tokens = [make_staff("SUPERVISOR")[1] for _ in range(5)]
    codes = [search(client, t, "9555555555").status_code for t in tokens]  # a different account each time
    assert codes[:3] == [200, 200, 200] and codes[3] == 429


def test_hourly_search_cap_and_verify_limit(client, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    mobile, _ = family(client)
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_RECOVERY_SEARCH", "100/minute")
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_RECOVERY_SEARCH_HOURLY", "2/hour")
    monkeypatch.setattr(get_settings(), "RATE_LIMIT_RECOVERY_VERIFY", "2/minute")
    sup = make_staff("SUPERVISOR")[1]
    ref = find_ref(client, sup, mobile)
    assert search(client, sup, mobile).status_code == 200  # second search this hour
    assert search(client, sup, mobile).status_code == 429  # third search this hour
    for _ in range(2):
        assert verify(client, sup, ref).status_code == 200
    assert verify(client, sup, ref).status_code == 429
    assert registration_payload()  # (keeps the import used)
