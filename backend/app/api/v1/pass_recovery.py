"""Volunteer Find / Recover Pass (STAFF ONLY).

Nothing here is public: every endpoint needs an active staff login (ADMIN, SUPERVISOR or SCANNER; every gate
volunteer qualifies, SCANNER accounts just cannot reissue). A mobile number alone never reveals a QR pass:
the volunteer must first pass an identity check (photo ID + family details), see ``PassRecoveryService``.

None of these endpoints creates a booking or changes Kund allocation or capacity.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import can_recover_passes, get_current_user, request_context, require_pass_recovery
from app.core.rate_limit import check_rate, client_ip
from app.models import AdminUser
from app.schemas.common import ok
from app.schemas.pass_recovery import (
    RecoveryGrantIn,
    RecoveryImageIn,
    RecoveryReissueIn,
    RecoverySearchIn,
    RecoveryVerifyIn,
)
from app.services.pass_recovery_service import PassRecoveryService

router = APIRouter(prefix="/staff/pass-recovery", tags=["pass-recovery (staff)"])


@router.get("/access")
def recovery_access(user: AdminUser = Depends(get_current_user)) -> dict:
    """Does THIS staff account get the Find / Recover Pass screen? (The server re-checks on every call.)"""
    allowed = can_recover_passes(user)
    return ok({"allowed": allowed, "can_reissue": allowed and PassRecoveryService.can_reissue(user)})


@router.post("/search")
def search(
    body: RecoverySearchIn, request: Request, user: AdminUser = Depends(require_pass_recovery), db: Session = Depends(get_db)
) -> dict:
    """Masked booking summaries for a registered mobile number.

    An unknown number returns the same envelope with an empty list (HTTP 200, no error code), so the response
    status and shape never differ. Rate limited per account (per minute and per hour) and per client IP.
    """
    check_rate("recovery-search-user", str(user.id), "RATE_LIMIT_RECOVERY_SEARCH")
    check_rate("recovery-search-hour", str(user.id), "RATE_LIMIT_RECOVERY_SEARCH_HOURLY")
    check_rate("recovery-search-ip", client_ip(request), "RATE_LIMIT_RECOVERY_SEARCH")
    return ok(PassRecoveryService(db).search(user, request_context(request, user), body.mobile))


@router.post("/verify")
def verify(
    body: RecoveryVerifyIn, request: Request, user: AdminUser = Depends(require_pass_recovery), db: Session = Depends(get_db)
) -> dict:
    """Identity check. Success returns a short-lived, volunteer-bound ``grant``; failure never says which detail was wrong."""
    check_rate("recovery-verify-user", str(user.id), "RATE_LIMIT_RECOVERY_VERIFY")
    check_rate("recovery-verify-ip", client_ip(request), "RATE_LIMIT_RECOVERY_VERIFY")
    return ok(PassRecoveryService(db).verify(user, request_context(request, user), body))


@router.post("/pass")
def view_pass(
    body: RecoveryGrantIn, request: Request, user: AdminUser = Depends(require_pass_recovery), db: Session = Depends(get_db)
) -> dict:
    """The family's EXISTING QR pass (same token, same booking number) after a successful identity check."""
    check_rate("recovery-pass-user", str(user.id), "RATE_LIMIT_RECOVERY_PASS")
    return ok(PassRecoveryService(db).view(user, request_context(request, user), body.grant))


@router.post("/pass/image", responses={200: {"content": {"image/png": {}, "image/svg+xml": {}}}})
def download_pass(
    body: RecoveryImageIn, request: Request, user: AdminUser = Depends(require_pass_recovery), db: Session = Depends(get_db)
) -> Response:
    """Download / print image of the existing pass (audited)."""
    check_rate("recovery-pass-user", str(user.id), "RATE_LIMIT_RECOVERY_PASS")
    data, booking_number = PassRecoveryService(db).download(
        user, request_context(request, user), body.grant, body.format, body.scale
    )
    media = "image/png" if body.format == "png" else "image/svg+xml"
    return Response(
        content=data,
        media_type=media,
        headers={
            "Content-Disposition": f'attachment; filename="mahayagya-pass-{booking_number}.{body.format}"',
            "Cache-Control": "no-store",
        },
    )


@router.post("/reissue")
def reissue(
    body: RecoveryReissueIn, request: Request, user: AdminUser = Depends(require_pass_recovery), db: Session = Depends(get_db)
) -> dict:
    """ADMIN / SUPERVISOR only: when the original token cannot be recovered, issue a replacement for the SAME booking.

    The old pass stops working (existing ``QrService.regenerate``); the booking number, members, Kund seats and
    capacity are unchanged.
    """
    check_rate("recovery-pass-user", str(user.id), "RATE_LIMIT_RECOVERY_PASS")
    return ok(PassRecoveryService(db).reissue(user, request_context(request, user), body.grant))
