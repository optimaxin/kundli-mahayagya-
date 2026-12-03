"""Event RSVPs for the three ceremonial days (12, 13 and 14 December 2026).

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-03

Additive only: one NEW table, ``event_rsvps``. No existing table, row, trigger or constraint is touched, so the
Kund booking system (bookings, booking_sessions, qr_passes, attendance_checkins, kund_session_capacity and the
14-21 December session locks) is unaffected.

* ``event_rsvps`` records an *intention* to attend (YES / NO). It is not a booking: it has no foreign key to
  any booking table and nothing here reserves capacity, issues a QR pass or counts as attendance.
* CHECK constraints: response in (YES, NO); (event_id, event_date) must be one of the three known pairs; a YES
  carries name + mobile + age + member_count, a NO carries none of them; mobile, age and member_count ranges.
* UNIQUE (event_id, submission_key) makes a browser retry idempotent; a partial UNIQUE index allows one YES per
  mobile number per event.
* Row level security is enabled with no policy for anon / authenticated, like every other table (migration 0002),
  so Supabase's auto-generated REST API cannot read or write RSVPs. If the optional least-privilege role
  ``mahayagya_app`` already exists (scripts/sql/least_privilege.sql) it is granted exactly what the API needs.

Rollback: ``alembic downgrade 0004`` DROPS the table and every RSVP in it. Export the RSVPs from the Organizer
Console (Event RSVPs -> Excel) first. See DEPLOY.md.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

EVENT_DATE_MATCHES = (
    "(event_id = '12-december-2026' AND event_date = DATE '2026-12-12') OR "
    "(event_id = '13-december-2026' AND event_date = DATE '2026-12-13') OR "
    "(event_id = '14-december-2026' AND event_date = DATE '2026-12-14')"
)
DETAILS_MATCH_RESPONSE = (
    "(response = 'YES' AND full_name IS NOT NULL AND mobile_number IS NOT NULL "
    "AND age IS NOT NULL AND member_count IS NOT NULL) "
    "OR (response = 'NO' AND full_name IS NULL AND mobile_number IS NULL "
    "AND age IS NULL AND member_count IS NULL)"
)

GRANT_TO_APP_ROLE = """
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mahayagya_app') THEN
    GRANT SELECT, INSERT ON event_rsvps TO mahayagya_app;
    GRANT USAGE, SELECT ON SEQUENCE event_rsvps_id_seq TO mahayagya_app;
    DROP POLICY IF EXISTS app_all ON event_rsvps;
    CREATE POLICY app_all ON event_rsvps TO mahayagya_app USING (true) WITH CHECK (true);
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON event_rsvps FROM anon;
    REVOKE ALL ON SEQUENCE event_rsvps_id_seq FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON event_rsvps FROM authenticated;
    REVOKE ALL ON SEQUENCE event_rsvps_id_seq FROM authenticated;
  END IF;
END $$;
"""


def upgrade() -> None:
    op.create_table(
        "event_rsvps",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("event_id", sa.String(length=40), nullable=False),
        sa.Column("event_date", sa.Date(), nullable=False),
        sa.Column("response", sa.String(length=3), nullable=False),
        sa.Column("full_name", sa.String(length=100), nullable=True),
        sa.Column("mobile_number", sa.String(length=10), nullable=True),
        sa.Column("age", sa.SmallInteger(), nullable=True),
        sa.Column("member_count", sa.SmallInteger(), nullable=True),
        sa.Column("submission_key", sa.String(length=128), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("response IN ('YES', 'NO')", name=op.f("ck_event_rsvps_response_valid")),
        sa.CheckConstraint(EVENT_DATE_MATCHES, name=op.f("ck_event_rsvps_event_date_matches")),
        sa.CheckConstraint(DETAILS_MATCH_RESPONSE, name=op.f("ck_event_rsvps_details_match_response")),
        sa.CheckConstraint(
            "mobile_number IS NULL OR mobile_number ~ '^[6-9][0-9]{9}$'", name=op.f("ck_event_rsvps_mobile_format")
        ),
        sa.CheckConstraint("age IS NULL OR age BETWEEN 1 AND 110", name=op.f("ck_event_rsvps_age_range")),
        sa.CheckConstraint(
            "member_count IS NULL OR member_count BETWEEN 1 AND 20", name=op.f("ck_event_rsvps_member_count_range")
        ),
        sa.CheckConstraint(
            "char_length(submission_key) BETWEEN 8 AND 128", name=op.f("ck_event_rsvps_submission_key_length")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_event_rsvps")),
        sa.UniqueConstraint("event_id", "submission_key", name="uq_event_rsvps_event_submission"),
    )
    op.create_index(
        "uq_event_rsvps_yes_mobile",
        "event_rsvps",
        ["event_id", "mobile_number"],
        unique=True,
        postgresql_where=sa.text("response = 'YES'"),
    )
    op.create_index("ix_event_rsvps_event_response", "event_rsvps", ["event_id", "response"], unique=False)
    op.create_index("ix_event_rsvps_created_at", "event_rsvps", ["created_at"], unique=False)
    op.execute("ALTER TABLE event_rsvps ENABLE ROW LEVEL SECURITY;")
    op.execute(GRANT_TO_APP_ROLE)


def downgrade() -> None:
    # Destroys every stored RSVP: export them first (see the module docstring).
    op.drop_table("event_rsvps")
