"""Event RSVP endpoints.

Public:  ``POST /event-rsvps``: record a YES / NO answer. There is NO public read endpoint.
Admin:   ``GET /admin/event-rsvps/summary`` (ADMIN + SUPERVISOR, aggregate counts only),
         ``GET /admin/event-rsvps`` and ``GET /admin/event-rsvps/export`` (ADMIN only: personal data).
"""

from __future__ import annotations

import re
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Request, Response, status
from fastapi.responses import Response as RawResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import AppError
from app.core.permissions import request_context, require_admin, require_staff
from app.core.rate_limit import rate_limit
from app.models import AdminUser
from app.schemas.common import ApiResponse, ErrorResponse, Pagination, ok, pagination_params
from app.schemas.event_rsvp import EventRsvpIn, EventRsvpReceipt
from app.services.audit_service import audit
from app.services.event_rsvp_service import EVENTS, EventRsvpService, require_key

router = APIRouter(prefix="/event-rsvps", tags=["event-rsvps"])
admin_router = APIRouter(prefix="/admin/event-rsvps", tags=["event-rsvps (admin)"])

_KEY_RE = re.compile(r"^[A-Za-z0-9_\-:.]{8,128}$")
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[EventRsvpReceipt],
    dependencies=[Depends(rate_limit("event_rsvp", "RATE_LIMIT_EVENT_RSVP"))],
    responses={
        400: {"model": ErrorResponse, "description": "IDEMPOTENCY_KEY_REQUIRED / IDEMPOTENCY_KEY_INVALID"},
        404: {"model": ErrorResponse, "description": "EVENT_NOT_FOUND"},
        409: {"model": ErrorResponse, "description": "IDEMPOTENCY_KEY_REUSED"},
        422: {"model": ErrorResponse, "description": "Validation error"},
        429: {"model": ErrorResponse, "description": "Rate limited"},
    },
)
def submit_event_rsvp(
    body: EventRsvpIn,
    response: Response,
    idempotency_key: Annotated[
        str | None,
        Header(alias="Idempotency-Key", description="Unique per answer (e.g. a UUID). A retry with the same key never creates a second RSVP."),
    ] = None,
    db: Session = Depends(get_db),
) -> dict:
    """Record whether the visitor will attend one event day.

    The event DATE is derived on the server from ``event_id``; the client never sends it. This creates an RSVP
    only: no Kund booking, no capacity reservation, no QR pass, no attendance record. The reply contains no
    personal data and no record id.
    """
    key = require_key(idempotency_key)
    if not _KEY_RE.match(key):
        raise AppError(
            "Idempotency-Key must be 8-128 characters of letters, digits, '-', '_', ':' or '.'",
            code="IDEMPOTENCY_KEY_INVALID",
            status_code=400,
        )
    result = EventRsvpService(db).submit(body, key)
    if result.replayed:
        response.status_code = status.HTTP_200_OK
        response.headers["Idempotent-Replayed"] = "true"
    receipt = EventRsvpReceipt(
        event_id=result.event.event_id, event_date=result.event.event_date.isoformat(), response=result.response
    )
    return ok(receipt.model_dump())


@admin_router.get("/summary")
def rsvp_summary(_: AdminUser = Depends(require_staff), db: Session = Depends(get_db)) -> dict:
    """Per-event YES / NO counts, families and expected attendees (no personal data)."""
    return ok(EventRsvpService(db).summary())


@admin_router.get("")
def list_rsvps(
    page: Pagination = Depends(pagination_params),
    event_id: str | None = Query(None, max_length=40, description=f"One of: {', '.join(EVENTS)}"),
    response: str | None = Query(None, pattern="^(YES|NO)$"),
    _: AdminUser = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Individual RSVPs (personal data: ADMIN only), newest first."""
    total, rows = EventRsvpService(db).list_rsvps(
        event_id=event_id, response=response, offset=page.offset, limit=page.page_size
    )
    items = [
        {
            "id": r.id, "event_id": r.event_id, "event_date": r.event_date, "response": r.response,
            "full_name": r.full_name, "mobile_number": r.mobile_number, "age": r.age,
            "member_count": r.member_count, "created_at": r.created_at,
        }
        for r in rows
    ]
    return ok(items, page.meta(total))


@admin_router.get("/export")
def export_rsvps(
    request: Request, user: AdminUser = Depends(require_admin), db: Session = Depends(get_db)
) -> RawResponse:
    """Excel workbook of every RSVP (personal data: ADMIN only, audited, never cached)."""
    data, rows = EventRsvpService(db).export_xlsx()
    audit(db, request_context(request, user), action="EVENT_RSVPS_EXPORTED", entity_type="event_rsvps",
          entity_id=None, new={"rows": rows})
    db.commit()
    return RawResponse(
        content=data,
        media_type=XLSX,
        headers={"Content-Disposition": 'attachment; filename="event-rsvps.xlsx"', "Cache-Control": "no-store"},
    )
