"""Volunteer-assisted pass recovery (staff only).

A family that lost its pass can be helped at the help desk. This service never creates a booking and never touches
Kund allocation or capacity: it only READS bookings and either shows the family's existing QR pass or, when that is
impossible, lets an ADMIN / SUPERVISOR reissue it through the existing ``QrService.regenerate``.

Flow (each step is a separate staff-only endpoint and every step is audited):

1. ``search``  registered mobile -> MASKED booking summaries, each with an opaque signed ``ref``.
2. ``verify``  the volunteer checks a photo ID and enters what the family says (coordinator name, one member name,
               city, pincode). At least two must match. Success returns a short-lived, volunteer-bound ``grant``.
3. ``view`` / ``download``  the existing QR pass, only with a valid grant, and only if the original token can be
               proven to be the active pass's token (the database stores SHA-256(token) only).
4. ``reissue`` ADMIN / SUPERVISOR only, with an explicit confirmation: revokes the old pass and issues a new one
               for the SAME booking (same booking number, same Kund seats, same members).

``ref`` and ``grant`` are JWTs signed with the server secret, with their own audience so they can never be used as
a login token. They carry only a booking id, the volunteer's id and an expiry.
"""

from __future__ import annotations

import unicodedata
import uuid
from datetime import timedelta
from typing import Any

import jwt
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core import clock, security
from app.core.config import get_settings
from app.core.errors import AppError, Forbidden, TooManyRequests
from app.core.rate_limit import check_rate
from app.models import AdminUser, AuditLog, Booking
from app.models.enums import BookingStatus, Role
from app.repositories.booking_repository import BookingRepository
from app.schemas.pass_recovery import RecoveryVerifyIn
from app.services.audit_service import RequestContext, audit
from app.services.qr_service import QrService
from app.utils.identifiers import mask_mobile

REF_AUDIENCE = "mahayagya-recovery-ref"
GRANT_AUDIENCE = "mahayagya-recovery-grant"
REF_MINUTES = 30
MIN_MATCHES = 2
MAX_RESULTS = 20
ENTITY = "pass_recovery"


def _norm(value: str | None) -> str:
    """Case-, spacing- and punctuation-insensitive form of a name / city (keeps Devanagari vowel signs)."""
    text_ = unicodedata.normalize("NFKC", value or "").casefold()
    return "".join(ch for ch in text_ if ch.isalnum() or unicodedata.category(ch).startswith("M"))


def _same(a: str | None, b: str | None) -> bool:
    na, nb = _norm(a), _norm(b)
    return bool(na) and bool(nb) and security.constant_time_equals(na, nb)


def mask_name(name: str) -> str:
    """'Rahul Sharma' -> 'R**** S*****' (first letter of each word only)."""
    return " ".join(w[:1] + "*" * (len(w) - 1) for w in name.split())


def mask_booking_number(number: str) -> str:
    """'MY26-ABCD2345' -> 'MY26-******45'"""
    return number[:5] + "*" * max(0, len(number) - 7) + number[-2:]


def _sign(*, audience: str, user_id: uuid.UUID, booking_id: int, minutes: int, **extra: Any) -> tuple[str, Any]:
    s = get_settings()
    now = clock.now()
    expires = now + timedelta(minutes=minutes)
    payload = {
        "sub": str(user_id), "bid": booking_id, "iat": int(now.timestamp()), "exp": int(expires.timestamp()),
        "iss": s.JWT_ISSUER, "aud": audience, "jti": uuid.uuid4().hex, **extra,
    }  # fmt: skip
    return jwt.encode(payload, s.JWT_SECRET_KEY, algorithm=s.JWT_ALGORITHM), expires


def _read(token: str, *, audience: str, user: AdminUser) -> dict[str, Any]:
    """Validate a ref / grant: signature, audience, expiry (application clock) and that it belongs to ``user``."""
    s = get_settings()
    try:
        payload: dict[str, Any] = jwt.decode(
            token, s.JWT_SECRET_KEY, algorithms=[s.JWT_ALGORITHM], audience=audience, issuer=s.JWT_ISSUER,
            options={"require": ["exp", "sub", "bid"], "verify_exp": False, "verify_iat": False},
        )  # fmt: skip
        if int(payload["exp"]) <= int(clock.now().timestamp()):
            raise jwt.ExpiredSignatureError("expired")
        owner = uuid.UUID(str(payload["sub"]))
        int(payload["bid"])
    except (jwt.PyJWTError, ValueError, KeyError) as exc:
        code = "RECOVERY_EXPIRED" if isinstance(exc, jwt.ExpiredSignatureError) else "RECOVERY_INVALID"
        raise AppError(
            "This step has expired or is not valid. Please search again.", code=code, status_code=400
        ) from exc
    if owner != user.id:  # a ref / grant cannot be passed to another volunteer
        raise AppError("This step is not valid. Please search again.", code="RECOVERY_INVALID", status_code=400)
    return payload


class PassRecoveryService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.bookings = BookingRepository(db)
        self.qr = QrService(db)

    # ------------------------------------------------------------ helpers
    def _booking_from(self, token: str, *, audience: str, user: AdminUser) -> Booking:
        payload = _read(token, audience=audience, user=user)
        booking = self.bookings.get(int(payload["bid"]))
        if booking is None:
            raise AppError("This step is not valid. Please search again.", code="RECOVERY_INVALID", status_code=400)
        return booking

    @staticmethod
    def can_reissue(user: AdminUser) -> bool:
        return user.role in (Role.ADMIN.value, Role.SUPERVISOR.value)

    def _limit(self, rule: str, user: AdminUser, setting: str) -> None:
        check_rate(rule, str(user.id), setting)

    # -------------------------------------------------------------- search
    def search(self, user: AdminUser, ctx: RequestContext, mobile: str) -> dict[str, Any]:
        """Masked summaries of every booking registered with this mobile. Unknown number -> empty list (same shape)."""
        bookings = list(
            self.db.scalars(
                select(Booking).where(Booking.primary_mobile == mobile).order_by(Booking.created_at.desc()).limit(MAX_RESULTS)
            )
        )
        reservations = self.bookings.reservations_for_bookings([b.id for b in bookings])
        results = []
        for b in bookings:
            ref, _ = _sign(audience=REF_AUDIENCE, user_id=user.id, booking_id=b.id, minutes=REF_MINUTES)
            results.append(
                {
                    "ref": ref,
                    "booking_number_masked": mask_booking_number(b.booking_number),
                    "status": b.status,
                    "member_count": b.member_count,
                    "coordinator_name_masked": mask_name(b.coordinator_name),
                    "members_masked": [mask_name(m.full_name) for m in b.members],
                    "booked_on": b.created_at.date().isoformat(),
                    # Dates and sessions only: no Kund numbers before the identity check.
                    "sessions": [
                        {"event_date": r["event_date"], "slot": r["slot"], "start_time": r["start_time"],
                         "end_time": r["end_time"], "status": r["status"]}
                        for r in reservations.get(b.id, [])
                    ],  # fmt: skip
                }
            )
        audit(
            self.db, ctx, action="PASS_RECOVERY_SEARCH", entity_type=ENTITY, entity_id=None,
            new={"mobile": mask_mobile(mobile), "result_count": len(results)},
        )  # fmt: skip
        self.db.commit()
        return {"results": results, "result_count": len(results)}

    # -------------------------------------------------------------- verify
    def _recent_failures(self, booking_number: str) -> int:
        s = get_settings()
        return int(
            self.db.scalar(
                select(func.count())
                .select_from(AuditLog)
                .where(
                    AuditLog.action == "PASS_RECOVERY_VERIFY_FAILED",
                    AuditLog.entity_id == booking_number,
                    AuditLog.created_at > func.now() - text(f"interval '{int(s.RECOVERY_VERIFY_LOCK_MINUTES)} minutes'"),
                )
            )
            or 0
        )

    def verify(self, user: AdminUser, ctx: RequestContext, body: RecoveryVerifyIn) -> dict[str, Any]:
        s = get_settings()
        booking = self._booking_from(body.ref, audience=REF_AUDIENCE, user=user)
        if booking.status != BookingStatus.CONFIRMED.value:
            raise AppError("This booking is cancelled, so its pass cannot be recovered.", code="BOOKING_CANCELLED", status_code=409)

        # Lock the booking after repeated wrong answers, whichever volunteer entered them (no guessing at a desk).
        if self._recent_failures(booking.booking_number) >= s.RECOVERY_VERIFY_MAX_FAILURES:
            audit(
                self.db, ctx, action="PASS_RECOVERY_VERIFY_BLOCKED", entity_type=ENTITY,
                entity_id=booking.booking_number, new={"reason": "too_many_failures"},
            )  # fmt: skip
            self.db.commit()
            raise TooManyRequests(
                "Too many unsuccessful checks for this booking. Please ask a supervisor, or try again later.",
                code="VERIFICATION_LOCKED",
                headers={"Retry-After": str(s.RECOVERY_VERIFY_LOCK_MINUTES * 60)},
            )

        matched = 0
        matched += _same(body.coordinator_name, booking.coordinator_name)
        matched += any(_same(body.member_name, m.full_name) for m in booking.members)
        matched += _same(body.city, booking.city)
        matched += bool(body.pincode and booking.pincode and security.constant_time_equals(body.pincode, booking.pincode))
        ok = matched >= MIN_MATCHES

        # What the volunteer typed is never stored: only how many details matched, and the kind of ID shown.
        audit(
            self.db, ctx, action="PASS_RECOVERY_VERIFIED" if ok else "PASS_RECOVERY_VERIFY_FAILED", entity_type=ENTITY,
            entity_id=booking.booking_number,
            new={"result": "VERIFIED" if ok else "FAILED", "details_matched": matched, "id_checked": True, "id_type": body.id_type},
        )  # fmt: skip
        self.db.commit()
        if not ok:
            left = max(0, s.RECOVERY_VERIFY_MAX_FAILURES - self._recent_failures(booking.booking_number))
            return {"verified": False, "attempts_left": left}  # never says WHICH detail was wrong

        grant, expires = _sign(
            audience=GRANT_AUDIENCE, user_id=user.id, booking_id=booking.id, minutes=s.RECOVERY_GRANT_MINUTES, typ="grant"
        )
        token, _, reason = self.qr.existing_token(booking)
        return {
            "verified": True,
            "grant": grant,
            "grant_expires_at": expires,
            "booking_number": booking.booking_number,
            "recoverable": token is not None,
            "not_recoverable_reason": None if token else reason,
            "can_reissue": self.can_reissue(user),
        }

    # ---------------------------------------------------------------- pass
    def _grant_booking(self, user: AdminUser, grant: str) -> Booking:
        booking = self._booking_from(grant, audience=GRANT_AUDIENCE, user=user)
        if booking.status != BookingStatus.CONFIRMED.value:
            raise AppError("This booking is cancelled, so its pass cannot be recovered.", code="BOOKING_CANCELLED", status_code=409)
        return booking

    def view(self, user: AdminUser, ctx: RequestContext, grant: str) -> dict[str, Any]:
        """Booking details after verification, plus the EXISTING QR pass when it can be proven to be the active one."""
        booking = self._grant_booking(user, grant)
        token, active, reason = self.qr.existing_token(booking)
        if token is not None and active is not None:
            view = self.qr.pass_view(booking, active, token)
            audit(self.db, ctx, action="PASS_RECOVERY_PASS_VIEWED", entity_type=ENTITY, entity_id=booking.booking_number,
                  new={"pass_id": active.id})  # fmt: skip
            self.db.commit()
            return {"recoverable": True, "pass": view, "can_reissue": self.can_reissue(user)}
        audit(self.db, ctx, action="PASS_RECOVERY_NOT_RECOVERABLE", entity_type=ENTITY, entity_id=booking.booking_number,
              new={"reason": reason})  # fmt: skip
        self.db.commit()
        details = (
            self.qr.pass_view(booking, active, None) if active is not None else self._details_without_pass(booking)
        )
        return {
            "recoverable": False, "reason": reason, "pass": details, "can_reissue": self.can_reissue(user),
        }  # fmt: skip

    def _details_without_pass(self, booking: Booking) -> dict[str, Any]:
        reservations = self.bookings.reservations_detailed(booking.id)
        return {
            "booking_number": booking.booking_number, "booking_status": booking.status,
            "coordinator_name": booking.coordinator_name, "primary_mobile_masked": mask_mobile(booking.primary_mobile),
            "city": booking.city, "pass_active": False, "expires_at": None, "qr_payload": None,
            "created_at": booking.created_at, "member_count": booking.member_count,
            "members": [{"member_number": m.member_number, "full_name": m.full_name} for m in booking.members],
            "reservations": [{k: r[k] for k in ("session_id", "event_date", "slot", "start_time", "end_time",
                                                "kund_number", "status", "checked_in_count", "first_checked_in_at")}
                             for r in reservations],
        }  # fmt: skip

    def download(self, user: AdminUser, ctx: RequestContext, grant: str, fmt: str, scale: int) -> tuple[bytes, str]:
        booking = self._grant_booking(user, grant)
        token, active, reason = self.qr.existing_token(booking)
        if token is None or active is None:
            raise AppError(
                "The original pass cannot be recovered. It can be reissued instead.",
                code="PASS_NOT_RECOVERABLE", status_code=409, details={"reason": reason, "can_reissue": self.can_reissue(user)},
            )  # fmt: skip
        data = self.qr.render(token, "png" if fmt == "png" else "svg", scale)  # type: ignore[arg-type]
        audit(self.db, ctx, action="PASS_RECOVERY_PASS_DOWNLOADED", entity_type=ENTITY, entity_id=booking.booking_number,
              new={"pass_id": active.id, "format": fmt})  # fmt: skip
        self.db.commit()
        return data, booking.booking_number

    # ------------------------------------------------------------- reissue
    def reissue(self, user: AdminUser, ctx: RequestContext, grant: str) -> dict[str, Any]:
        """ADMIN / SUPERVISOR only. Same booking, same seats; the previous pass stops working."""
        if not self.can_reissue(user):
            raise Forbidden("Only a supervisor or administrator can reissue a pass")
        booking = self._grant_booking(user, grant)
        booking_after, issued = self.qr.regenerate(booking.booking_number, ctx)  # audits QR_REGENERATED, revokes the old pass
        audit(self.db, ctx, action="PASS_RECOVERY_REISSUED", entity_type=ENTITY, entity_id=booking.booking_number,
              new={"pass_id": issued.pass_id})  # fmt: skip
        self.db.commit()
        active = self.qr.repo.active_for_booking(booking_after.id)
        assert active is not None
        return {
            "reissued": True,
            "pass": self.qr.pass_view(booking_after, active, issued.token),
            "token": issued.token,
            "qr_payload": issued.qr_payload,
        }

