"""Event RSVPs: a visitor's stated intention to attend one of the three ceremonial event days.

This table is deliberately separate from ``bookings`` / ``booking_sessions``: an RSVP never reserves Kund
capacity, never creates a QR pass and never counts as attendance.
"""

from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import BigInteger, CheckConstraint, Date, Index, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, created_at_column, updated_at_column

# (event_id, event_date) pairs the database accepts. event_id is the page slug used by the frontend route
# ``/events/<event_id>``. The same registry lives in app/services/event_rsvp_service.py; adding an event needs a
# migration that widens this CHECK, which is intentional: it makes a wrong event/date association impossible.
RSVP_EVENT_DATES: tuple[tuple[str, str], ...] = (
    ("12-december-2026", "2026-12-12"),
    ("13-december-2026", "2026-12-13"),
    ("14-december-2026", "2026-12-14"),
)
EVENT_DATE_MATCHES_SQL = " OR ".join(
    f"(event_id = '{eid}' AND event_date = DATE '{d}')" for eid, d in RSVP_EVENT_DATES
)
DETAILS_MATCH_RESPONSE_SQL = (
    "(response = 'YES' AND full_name IS NOT NULL AND mobile_number IS NOT NULL "
    "AND age IS NOT NULL AND member_count IS NOT NULL) "
    "OR (response = 'NO' AND full_name IS NULL AND mobile_number IS NULL "
    "AND age IS NULL AND member_count IS NULL)"
)


class EventRsvp(Base):
    __tablename__ = "event_rsvps"
    __table_args__ = (
        CheckConstraint("response IN ('YES', 'NO')", name="response_valid"),
        CheckConstraint(EVENT_DATE_MATCHES_SQL, name="event_date_matches"),
        CheckConstraint(DETAILS_MATCH_RESPONSE_SQL, name="details_match_response"),
        CheckConstraint("mobile_number IS NULL OR mobile_number ~ '^[6-9][0-9]{9}$'", name="mobile_format"),
        CheckConstraint("age IS NULL OR age BETWEEN 1 AND 110", name="age_range"),
        CheckConstraint("member_count IS NULL OR member_count BETWEEN 1 AND 20", name="member_count_range"),
        CheckConstraint("char_length(submission_key) BETWEEN 8 AND 128", name="submission_key_length"),
        # A browser retry (same Idempotency-Key) can never create a second row for the same event.
        UniqueConstraint("event_id", "submission_key", name="uq_event_rsvps_event_submission"),
        # One YES per mobile number per event. NO answers carry no mobile number, so they are not constrained.
        Index(
            "uq_event_rsvps_yes_mobile",
            "event_id",
            "mobile_number",
            unique=True,
            postgresql_where=text("response = 'YES'"),
        ),
        Index("ix_event_rsvps_event_response", "event_id", "response"),
        Index("ix_event_rsvps_created_at", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    event_id: Mapped[str] = mapped_column(String(40), nullable=False)
    event_date: Mapped[date] = mapped_column(Date, nullable=False)
    response: Mapped[str] = mapped_column(String(3), nullable=False)
    full_name: Mapped[str | None] = mapped_column(String(100))
    mobile_number: Mapped[str | None] = mapped_column(String(10))
    age: Mapped[int | None] = mapped_column(SmallInteger)
    member_count: Mapped[int | None] = mapped_column(SmallInteger)
    submission_key: Mapped[str] = mapped_column(String(128), nullable=False)
    created_at: Mapped[datetime] = created_at_column()
    updated_at: Mapped[datetime] = updated_at_column()
