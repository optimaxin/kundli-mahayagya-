"""Event RSVPs ("will you attend?") for the three ceremonial days.

An RSVP is an expression of intent only. This module never touches bookings, booking_sessions, qr_passes,
attendance_checkins or Kund capacity, and nothing here may ever create one.

Duplicate protection (all enforced by the database, so it is race-free):

* ``UNIQUE (event_id, submission_key)``: a browser retry carrying the same Idempotency-Key replays the original
  answer instead of creating another row.
* Partial ``UNIQUE (event_id, mobile_number) WHERE response = 'YES'``: one YES per mobile number per event. A
  second YES for the same number is accepted silently and does NOT overwrite the stored details, so nobody can
  alter someone else's RSVP by typing their number, and the public reply is identical to a first-time YES (the
  endpoint is not an oracle for "has this number already said yes?").
"""

from __future__ import annotations

import io
from dataclasses import dataclass
from datetime import date
from typing import Any

from sqlalchemy import case, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, Conflict, NotFound, ValidationFailed
from app.models import EventRsvp
from app.schemas.event_rsvp import EventRsvpIn
from app.services.xlsx_stream import XlsxStream


@dataclass(frozen=True)
class RsvpEvent:
    event_id: str
    event_date: date
    title_en: str
    title_hi: str


# The event_id is the frontend route slug (/events/<event_id>). Keep in sync with models/event_rsvp.py
# (RSVP_EVENT_DATES, enforced by a CHECK constraint) and frontend/src/lib/events.js.
EVENTS: dict[str, RsvpEvent] = {
    e.event_id: e
    for e in (
        RsvpEvent("12-december-2026", date(2026, 12, 12), "Preliminary Rites (Prarambhik Anushthan)", "प्रारम्भिक अनुष्ठान"),
        RsvpEvent("13-december-2026", date(2026, 12, 13), "Mangal Kalash Yatra", "मंगल कलश यात्रा"),
        RsvpEvent("14-december-2026", date(2026, 12, 14), "Yagya Aarambh (start of the Yagya)", "यज्ञ आरम्भ"),
    )
}


@dataclass(frozen=True)
class SubmitResult:
    event: RsvpEvent
    response: str
    replayed: bool


class EventRsvpService:
    def __init__(self, db: Session) -> None:
        self.db = db

    # --------------------------------------------------------------- public
    def submit(self, body: EventRsvpIn, submission_key: str) -> SubmitResult:
        event = EVENTS.get(body.event_id)
        if event is None:
            raise NotFound("Unknown event", code="EVENT_NOT_FOUND")

        values: dict[str, Any] = {
            "event_id": event.event_id,
            "event_date": event.event_date,
            "response": body.response,
            "full_name": body.full_name,
            "mobile_number": body.mobile_number,
            "age": body.age,
            "member_count": body.member_count,
            "submission_key": submission_key,
        }
        # ON CONFLICT DO NOTHING without a target covers both unique indexes in one atomic statement.
        inserted = self.db.execute(
            pg_insert(EventRsvp).values(**values).on_conflict_do_nothing().returning(EventRsvp.id)
        ).scalar_one_or_none()
        if inserted is not None:
            self.db.commit()
            return SubmitResult(event, body.response, replayed=False)

        # Nothing inserted: either this exact submission was already stored (a retry) or the mobile number has
        # already said YES for this event.
        existing = self.db.scalars(
            select(EventRsvp).where(EventRsvp.event_id == event.event_id, EventRsvp.submission_key == submission_key)
        ).first()
        self.db.rollback()
        if existing is not None:
            if existing.response != body.response or existing.mobile_number != body.mobile_number:
                raise Conflict(
                    "This Idempotency-Key was already used for a different answer.", code="IDEMPOTENCY_KEY_REUSED"
                )
            return SubmitResult(event, body.response, replayed=True)
        return SubmitResult(event, body.response, replayed=False)  # duplicate YES for the same mobile

    # ---------------------------------------------------------------- admin
    def summary(self) -> dict[str, Any]:
        yes = EventRsvp.response == "YES"
        rows = {
            r.event_id: r
            for r in self.db.execute(
                select(
                    EventRsvp.event_id,
                    func.count().filter(yes).label("yes_count"),
                    func.count().filter(EventRsvp.response == "NO").label("no_count"),
                    func.coalesce(func.sum(case((yes, EventRsvp.member_count), else_=0)), 0).label("expected"),
                    func.max(EventRsvp.created_at).label("last_at"),
                ).group_by(EventRsvp.event_id)
            )
        }
        events = []
        for e in EVENTS.values():
            r = rows.get(e.event_id)
            yes_n, no_n = (r.yes_count, r.no_count) if r else (0, 0)
            events.append(
                {
                    "event_id": e.event_id,
                    "event_date": e.event_date,
                    "title_en": e.title_en,
                    "title_hi": e.title_hi,
                    "yes_count": yes_n,
                    "no_count": no_n,
                    "total_responses": yes_n + no_n,
                    "families": yes_n,
                    "expected_attendees": int(r.expected) if r else 0,
                    "last_response_at": r.last_at if r else None,
                }
            )
        totals = {
            "yes_count": sum(x["yes_count"] for x in events),
            "no_count": sum(x["no_count"] for x in events),
            "total_responses": sum(x["total_responses"] for x in events),
            "families": sum(x["families"] for x in events),
            "expected_attendees": sum(x["expected_attendees"] for x in events),
        }
        return {"events": events, "totals": totals}

    def list_rsvps(
        self, *, event_id: str | None, response: str | None, offset: int, limit: int
    ) -> tuple[int, list[EventRsvp]]:
        if event_id is not None and event_id not in EVENTS:
            raise ValidationFailed("Unknown event", code="EVENT_NOT_FOUND")
        where = []
        if event_id:
            where.append(EventRsvp.event_id == event_id)
        if response:
            where.append(EventRsvp.response == response)
        total = self.db.scalar(select(func.count()).select_from(EventRsvp).where(*where)) or 0
        rows = self.db.scalars(
            select(EventRsvp)
            .where(*where)
            .order_by(EventRsvp.created_at.desc(), EventRsvp.id.desc())
            .offset(offset)
            .limit(limit)
        ).all()
        return total, list(rows)

    def export_xlsx(self) -> tuple[bytes, int]:
        """Workbook with a Summary sheet and an RSVPs sheet. Returns (bytes, rows). RSVP data is small (one row
        per answer), so the file is built in memory in a single pass."""
        buf = io.BytesIO()
        summary = self.summary()
        rows = 0
        with XlsxStream(buf, tz=clock.event_tz()) as book:
            with book.sheet(
                "Summary",
                ["Event date", "Event", "YES responses (families)", "NO responses", "Total responses",
                 "Expected attendees"],
                widths=[14, 44, 24, 14, 16, 18],
            ) as sheet:
                for e in summary["events"]:
                    sheet.append([e["event_date"], e["title_hi"], e["yes_count"], e["no_count"],
                                  e["total_responses"], e["expected_attendees"]])
                t = summary["totals"]
                sheet.append(["Total", "", t["yes_count"], t["no_count"], t["total_responses"],
                              t["expected_attendees"]])
            with book.sheet(
                "RSVPs",
                ["Event date", "Event", "Response", "Full name", "Mobile number", "Age",
                 "Attendees (incl. respondent)", "Submitted at (IST)"],
                widths=[14, 28, 10, 28, 16, 8, 26, 22],
            ) as sheet:
                stmt = (
                    select(EventRsvp)
                    .order_by(EventRsvp.event_date, EventRsvp.created_at, EventRsvp.id)
                    .execution_options(yield_per=2000)
                )
                for r in self.db.scalars(stmt):
                    sheet.append([
                        r.event_date, EVENTS[r.event_id].title_hi, r.response, r.full_name, r.mobile_number,
                        r.age, r.member_count, r.created_at,
                    ])
                    rows += 1
        return buf.getvalue(), rows


def require_key(value: str | None) -> str:
    if value is None:
        raise AppError("Idempotency-Key header is required", code="IDEMPOTENCY_KEY_REQUIRED", status_code=400)
    return value
