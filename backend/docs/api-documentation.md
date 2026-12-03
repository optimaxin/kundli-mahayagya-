# API documentation

* Interactive docs: `http://localhost:8000/docs` (Swagger UI) and `/redoc`.
* Machine-readable spec: [`docs/openapi.json`](openapi.json). To regenerate it:
  `python -c "import json; from app.main import app; json.dump(app.openapi(), open('docs/openapi.json','w'), indent=2)"`.
* Base path: `/api/v1`. All bodies are JSON (UTF-8). All timestamps are ISO-8601 UTC. Dates
  and times of sessions are in IST (Asia/Kolkata).

## Conventions

**Success envelope**

```json
{ "success": true, "data": { ... }, "meta": { "page": 1, "page_size": 25, "total": 120, "total_pages": 5 } }
```

`meta` appears only on paginated lists. Pagination uses `?page=1&page_size=25` (maximum
200). Sorting uses `?sort=<field>&order=asc|desc` where it is supported.

**Error envelope**

```json
{ "success": false,
  "error": { "code": "CAPACITY_UNAVAILABLE", "message": "No Kund has 4 free place(s) together in session 2",
             "details": { "unavailable_sessions": [2],
                          "availability": [ { "session_id": 2, "availability": "NOT_FOR_THIS_FAMILY",
                                              "fits_this_family": false } ] } },
  "request_id": "6f1c…" }
```

Every response carries an `X-Request-ID` header. Quote it in support requests.

| HTTP | Typical codes |
|---|---|
| 400 | `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_KEY_INVALID` |
| 401 | `UNAUTHORIZED`, `INVALID_TOKEN`, `INVALID_CREDENTIALS` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND`, `INVALID_QR` |
| 409 | `CAPACITY_UNAVAILABLE`, `DUPLICATE_BOOKING`, `RESERVATION_HAS_CHECKINS`, `SESSION_COMPLETED`, `EMAIL_EXISTS`, `IDEMPOTENCY_IN_PROGRESS` |
| 422 | `VALIDATION_ERROR` (with per-field `details`), `INVALID_SESSION`, `SESSION_NOT_BOOKABLE` (`details.sessions[]` = `{session_id, reason, reason_code}`; the whole booking is refused and nothing is reserved), `IDEMPOTENCY_KEY_REUSED`, `INVALID_BOOKING_NUMBER` |
| 429 | `RATE_LIMITED`, `ACCOUNT_LOCKED` (both send `Retry-After`) |
| 503 | `SERVICE_BUSY` (admission control or lock contention), `DATABASE_UNAVAILABLE` (both send `Retry-After`; safe to retry with the same `Idempotency-Key`) |

**Authentication:** `Authorization: Bearer <JWT>` from `POST /auth/login`. Staff tokens
last 30 min; scanner tokens last 8 h.

## Permission matrix

| Endpoint group | Public | SCANNER | SUPERVISOR | ADMIN |
|---|:-:|:-:|:-:|:-:|
| `GET /health`, `GET /health/ready` | ✓ | ✓ | ✓ | ✓ |
| `POST /registrations`, `GET /sessions` | ✓ | ✓ | ✓ | ✓ |
| `POST /qr/pass`, `/qr/pass/image`, `/qr/status` (token or booking number + mobile) | ✓ | ✓ | ✓ | ✓ |
| `GET /scanner/me`, `GET /scanner/recent`, `POST /scanner/scan`, `POST /scanner/checkin` | | ✓ (own session) | ✓ (`session_id` required) | ✓ (`session_id` required) |
| `POST /qr/validate` | | ✓ | ✓ | ✓ |
| `GET /bookings…`, `GET /family-members`, `POST /bookings/{bn}/cancel` | | | ✓ | ✓ |
| `GET /sessions/capacity`, `GET /sessions/{id}`, `/sessions/{id}/kunds`, `/kunds/{n}`, `GET /checkins` | | | ✓ | ✓ |
| `POST /qr/{bn}/regenerate`, `POST /qr/{bn}/revoke` | | | ✓ | ✓ |
| `GET /admin/dashboard`, `GET /admin/analytics` | | | ✓ | ✓ |
| `/reports/*` (Excel exports, downloads, summary): personal data of every family | | | | ✓ |
| `GET /sessions/{id}/kund-map`, `POST /sessions/{id}/kunds/{n}/block`, `POST /bookings/{bn}/checkin` | | | ✓ | ✓ |
| `GET /offline/snapshot/{id}`, `POST /offline/sync/checkins` | | | ✓ | ✓ |
| `PATCH /sessions/{id}`, `/admin/users*`, `/admin/audit-logs`, `/admin/integrity`, `/admin/maintenance/*` | | | | ✓ |
| `POST /offline/local/*` (venue node only) | | ✓ | | |
| `POST /event-rsvps` (answer on an event page) | ✓ | ✓ | ✓ | ✓ |
| `GET /admin/event-rsvps/summary` (counts only) | | | ✓ | ✓ |
| `GET /admin/event-rsvps`, `GET /admin/event-rsvps/export` (names and mobile numbers) | | | | ✓ |
| `GET /staff/pass-recovery/access` | | ✓ | ✓ | ✓ |
| `POST /staff/pass-recovery/search`, `/verify`, `/pass`, `/pass/image` (Find / Recover Pass) | | ✓ (cannot reissue) | ✓ | ✓ |
| `POST /staff/pass-recovery/reissue` | | | ✓ | ✓ |

## Endpoints

### Health

* `GET /health`: liveness.
* `GET /health/ready`: 200 when the database is reachable, migrated and seeded; 503
  otherwise.

### Auth

* `POST /auth/login` `{email, password}` returns `{access_token, token_type, expires_at, role}`.
* `POST /auth/token`: OAuth2 password form, used by the Swagger "Authorize" button.
* `GET /auth/me`, `POST /auth/logout` (revokes all of the user's tokens),
  `POST /auth/change-password`.

### Registration

`POST /registrations` requires the header `Idempotency-Key: <uuid>`.

```json
{
  "coordinator": {
    "name": "Rahul Sharma", "primary_mobile": "9876543210", "secondary_mobile": "",
    "email": "rahul@example.com", "address": "12 Civil Lines", "city": "Agra",
    "state": "Uttar Pradesh", "pincode": "282001", "gotra": "Bharadwaj",
    "sankalp_purpose": "Family wellbeing"
  },
  "members": [
    {"full_name": "Rahul Sharma", "age": 38, "gender": "male", "relationship": "Self"},
    {"full_name": "Priya Sharma", "age": 35, "gender": "female", "relationship": "Spouse", "mobile": ""}
  ],
  "selected_sessions": [1, 2, 3]
}
```

`201` response (abridged):

```json
{ "success": true, "data": {
  "booking_number": "MY26-7K3QX9PD", "status": "CONFIRMED", "coordinator_name": "Rahul Sharma",
  "primary_mobile_masked": "98******10", "member_count": 2,
  "members": [{"member_number": 1, "full_name": "Rahul Sharma", "age": 38, "gender": "male", "relationship": "Self"}, ...],
  "reservations": [{"session_id": 1, "event_date": "2026-12-14", "slot": "MORNING", "start_time": "08:00:00",
                    "end_time": "11:00:00", "kund_number": 101, "member_count": 2, "status": "CONFIRMED"}],
  "qr_pass": {"token": "<43+ chars>", "qr_payload": "MY26.<token>", "expires_at": "2026-12-22T14:30:00Z",
              "image_endpoint": "/api/v1/qr/pass/image", "note": null},
  "created_at": "2026-11-10T04:30:00Z" } }
```

Validation rules:

* Coordinator: `name`, `primary_mobile`, `city` and `state` are required. `secondary_mobile`, `email`,
  `address`, `pincode`, `gotra` and `sankalp_purpose` are optional (blank strings are accepted as empty).
  `state` also accepts `"Other"`.
* Members: `full_name`, `age` (1–110) and `gender` (`male` / `female` / `other`) are required;
  `relationship` (for example Self, Spouse, Child) and `mobile` are optional.

* 1-8 members, with no duplicate names.
* Indian mobile numbers, normalised (`+91`, a leading `0` and spaces are accepted).
* 6-digit PIN code; a valid Indian state or UT.
* Names may contain letters of any script plus `. ' -`.
* Session ids must exist, be unique, and be open (status SCHEDULED, active, at least 60 min
  before the start).
* **Morning, afternoon or both:** a booking may include the morning session, the afternoon
  session or both sessions of any date, on as many dates as wanted (up to all 16 sessions). Each
  selected session gets its own Kund; the whole family sits in one Kund per session.
* Unknown fields are rejected.

Behaviour:

* Retrying with the same key and body returns the same booking and token, with the header
  `Idempotent-Replayed: true`.
* If any selected session cannot fit the whole family in one Kund, the response is
  `409 CAPACITY_UNAVAILABLE` and **nothing** is booked. `details.availability` lists
  `largest_family_bookable` per session.
* `409 DUPLICATE_BOOKING` means this primary mobile already holds a confirmed reservation in one
  of the selected sessions (`details.sessions`). Booking a *different* session, including the other
  session of the same date, is allowed. A cancelled reservation frees the session again.

### Sessions and Kunds

* `GET /sessions?family_size=N` (public, `N` = 1–8, default 1; anything else → 422): the 16
  sessions with `booking_open`, `family_size`, `fits_family` and `availability`:
  `AVAILABLE` (at least one Kund can seat the whole family together), `NOT_FOR_THIS_FAMILY`
  (places remain, but no single Kund fits this family; a smaller family may still fit), `FULL`
  (no Kund has any free place) or `CLOSED` (not open for booking). `closed_reason` says why a
  session is closed (`null` while open): `SESSION_FULL` (an administrator closed it to new
  bookings; shown as "सत्र पूर्ण" / "Session Full" with a lock; the 14 Dec 2026 MORNING session),
  `CUTOFF` (booking cut-off passed) or `NOT_OPEN` (inactive, completed, cancelled). **No capacity numbers are
  returned** (no remaining or reserved places, no Kund occupancy). The frontend passes the number
  of family members already entered on the form. This is informational only: the Kund is picked
  by best fit and locked inside the booking transaction, which re-checks everything.
* `GET /sessions/capacity` (ADMIN, SUPERVISOR): exact per-session capacity — `total_capacity`,
  `reserved`, `remaining`, `kunds_empty`, `kunds_full`, `kunds_blocked`,
  `largest_family_bookable`, `booking_open`. Used by the organiser Kund map.
* `GET /sessions/{id}`: adds families, check-ins and, after the session ends, `no_shows`.
* `PATCH /sessions/{id}` `{status?, is_active?}` (ADMIN, audited). Capacity is not editable
  through the API.
* `GET /sessions/{id}/kunds?only_occupied=true&page=…`: Kund-wise allocation with the
  families in each Kund.
* `GET /kunds/{kund_number}`: one Kund across all 16 sessions.

### Bookings (staff)

* `GET /bookings?booking_number=&mobile=&status=&session_id=&city=&sort=created_at|booking_number|member_count|coordinator_name&order=`.
  Mobile numbers are masked in the results, and searching by mobile is audited.
* `GET /bookings/{bn}`: full details including contact data (audited).
* `GET /bookings/{bn}/members`, `GET /bookings/{bn}/sessions`,
  `GET /family-members?booking_number=`.
* `POST /bookings/{bn}/cancel` `{reason, session_ids?}`. Idempotent: a repeated call
  returns `already_cancelled: true` and `released_capacity: 0`. Reservations with check-ins
  or for completed sessions cannot be cancelled.

### QR passes

* `POST /qr/pass` `{token}`: the family pass (members, sessions, Kunds) for the token
  holder.
* `POST /qr/pass/image` `{token, format: "png"|"svg", scale}`: download the QR image.
* `POST /qr/status` `{booking_number, primary_mobile}`: public status with no names.
* `POST /qr/validate` `{token}` (staff/scanner): `{valid, booking_number, booking_status, pass_active, expired}`.
* `POST /qr/{bn}/regenerate`: returns a new token once and revokes the old one.
* `POST /qr/{bn}/revoke` `{reason}`.

### Scanner

* `GET /scanner/me`: the scanner's assigned session and whether its check-in window is open.
* `POST /scanner/scan` `{qr_payload}` returns `status` = `VALID | INVALID_QR |
  INVALID_SESSION | BOOKING_CANCELLED`. On `VALID` the response includes `kund_number`,
  `roster[] {member_number, full_name, checked_in, checked_in_at}` and `checked_in_count`.
* A pass can be given as `qr_payload` (camera) **or** `booking_number` (typed Pass ID when a camera
  fails; tighter rate limit; the volunteer checks names against photo ID). Exactly one is required.
* SCANNER accounts must not send `session_id` (422 `SESSION_NOT_ALLOWED`). ADMIN/SUPERVISOR may scan
  from the console and must send `session_id` (422 `SESSION_REQUIRED` otherwise).
* Results include a `reason`: `SCANNER_UNASSIGNED`, `SESSION_INACTIVE`, `UNKNOWN_PASS`, `PASS_REVOKED`,
  `BOOKING_CANCELLED`, `RESERVATION_CANCELLED`, `NO_RESERVATION` (with `booked_sessions`),
  `SESSION_NOT_OPEN`, `SESSION_OVER`, or `ALL_CHECKED_IN`. The check-in window is ±15 minutes around
  the session.
* `GET /scanner/recent?limit=`: the caller's own latest check-ins.
* `POST /scanner/checkin` `{qr_payload | booking_number, member_number, event_id?}` returns `status` =
  `CHECKIN_SUCCESS | ALREADY_CHECKED_IN | INVALID_QR | INVALID_SESSION | INVALID_MEMBER |
  BOOKING_CANCELLED`.

Scanner outcomes come back as HTTP 200 with a `status` field so that scanner apps can show
them uniformly. 401 and 403 are used only for authentication and permission failures.

### Check-ins, admin, reports

* `GET /checkins?session_id=&booking_number=`: paginated, newest first.
* `GET /admin/dashboard`: registrations, confirmed and cancelled bookings, unique members,
  attendee reservations, check-ins, capacity.
* `GET /admin/analytics`: the admin console's dashboard data (per-session used/capacity/attended,
  ages, gender, family sizes, cities, 14-day trend, entries by volunteer, relationships); cached ~10 s.
  Counts: `families` = confirmed bookings, `uniqueFamilies` = distinct primary mobile numbers among
  them, `familySessions` = confirmed family-session reservations (a family booking both sessions of
  a date counts once in `families` and twice here), `people` = registered members,
  `seatsUsed` = attendee-session reservations, `entered` = per-session check-ins.
* `GET /sessions/{id}/kund-map`: `{occ: {kund: reserved}, blocked: [...], inactive: [...]}` for all Kunds.
* `POST /sessions/{id}/kunds/{kund_number}/block` `{blocked}`: block or unblock an **empty** Kund for
  one session (409 `KUND_NOT_EMPTY` otherwise). Blocked Kunds are skipped by allocation. Audited.
* `POST /bookings/{bn}/checkin` `{session_id, member_numbers?}`: organiser marks members as entered
  (help desk). Allowed from 15 minutes before the session starts. Each member gets an individual,
  permanent check-in row. Audited.
* `GET /bookings?q=&event_date=&slot=MORNING|AFTERNOON&expand=true`: `q` matches a booking-number
  prefix, a mobile prefix, or a coordinator/member name. `expand=true` adds members, reservations
  (with check-in counts and who checked in) and the full mobile number. Audited.
* `GET /admin/integrity`: reconciliation report (`ok` should always be `true`).
* `GET /admin/audit-logs?action=&entity_type=&entity_id=&actor_id=`.
* `GET|POST /admin/users`, `PATCH /admin/users/{id}` (ADMIN): staff accounts and scanner session
  assignment. `PATCH` accepts `full_name`, `is_active` (activate/deactivate; deactivation revokes
  tokens), `assigned_session_id` (SCANNER only, 1-16) and `clear_assigned_session`. A role cannot be
  changed (422). You cannot deactivate yourself.
* `POST /admin/users/{id}/reset-password` `{new_password}` (ADMIN): sets a new password for a
  SCANNER/SUPERVISOR account (12+ chars, upper, lower, digit). Revokes all of that user's tokens and
  clears any login lockout; audited as `STAFF_PASSWORD_RESET` (password never logged). Refused for
  ADMIN accounts (`403 ADMIN_PASSWORD_RESET`) and for your own account (`422 OWN_ACCOUNT`).
* **ADMIN only** (SUPERVISOR and SCANNER get 403): `POST /reports/exports` `{report_type: "DAILY"|"FINAL", report_date?}` returns 202 with a
  job. Then call `GET /reports/exports/{id}`, and `GET /reports/exports/{id}/download` once
  it is `COMPLETED`. The download is `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  named `Mahayagya_Registration_Report_YYYYMMDD.xlsx` (FINAL; generation date in IST) or
  `Mahayagya_Daily_Report_YYYYMMDD.xlsx` (DAILY; the event date). The `.xlsx` has the sheets
  Dashboard, Family Bookings, Family Members, Session Attendance, Kund Allocation, Cancellations and
  No Shows. Report files live on the server's local disk and are deleted after 1 hour; after a Render
  restart or once deleted, `download` returns `410 REPORT_EXPIRED`. Generate again. A job still
  `PENDING`/`RUNNING` 15 minutes after it was created (e.g. the server restarted mid-run) is reported
  as `FAILED` with `error: "ABANDONED"`. A `COMPLETED` job's `summary.timings` holds the generation
  time per stage, the file size and the row count per sheet (no personal data). See
  [report-performance.md](report-performance.md).

Staff accounts are created only by an ADMIN through this API, or with the
`python -m scripts.create_admin` CLI for the very first ADMIN. There is no public registration
endpoint for staff.
* `GET /reports/summary?report_date=`: the same session-wise numbers as JSON.

### Event RSVPs (12, 13, 14 December pages)

These endpoints are separate from Kund bookings: they never create a booking, reserve capacity, issue a QR
pass or record attendance.

* `POST /event-rsvps` (public, rate limited by `RATE_LIMIT_EVENT_RSVP`, default 20/minute per client).
  **Requires an `Idempotency-Key` header** (8-128 chars of letters, digits, `-_:.`). Body:
  * YES: `{"event_id": "13-december-2026", "response": "YES", "full_name": "...", "mobile_number": "9876543210",
    "age": 45, "member_count": 3}` (`member_count` optional, default 1, max 20).
  * NO: `{"event_id": "13-december-2026", "response": "NO"}`. Name, mobile, age and member count are rejected
    for a NO.

  The event **date is derived on the server** from `event_id`; sending `event_date` is rejected (unknown field).
  `201` with `{event_id, event_date, response}` and no personal data. The same key with the same answer
  replays as `200` with `Idempotent-Replayed: true`. A repeat YES from the same mobile for the same event
  returns the same success reply and stores nothing new, so the endpoint cannot be used to find out which numbers
  have already answered. Errors: `400 IDEMPOTENCY_KEY_REQUIRED | IDEMPOTENCY_KEY_INVALID`,
  `404 EVENT_NOT_FOUND`, `409 IDEMPOTENCY_KEY_REUSED` (same key, different answer), `422` validation, `429`.
* `GET /admin/event-rsvps/summary` (SUPERVISOR or ADMIN): per event and in total, `yes_count`, `no_count`,
  `total_responses`, `expected_attendees` (sum of the stated head-counts of YES answers).
* `GET /admin/event-rsvps?event_id=&response=YES|NO&page=&page_size=` (ADMIN): individual answers, newest first.
* `GET /admin/event-rsvps/export` (ADMIN): `event-rsvps.xlsx` (streamed, `Cache-Control: no-store`, audited as
  `EVENT_RSVPS_EXPORTED`).

### Find / Recover Pass (staff only)

Help-desk recovery for a family that lost its pass. **Nothing here is public**, a mobile number alone never reveals a
QR pass, and none of it creates a booking or changes a Kund allocation or any capacity. Every endpoint needs a staff
login; every active ADMIN, SUPERVISOR and SCANNER (gate volunteer) account qualifies, with no email allowlist. Only
ADMIN and SUPERVISOR can reissue; a SCANNER gets `403` on `/reissue`. Inactive accounts get `401`, any other role `403`.

1. `POST /staff/pass-recovery/search` `{"mobile": "+91 98765 43210"}`: masked summaries of every booking whose
   **registered (primary)** mobile matches (booking number `MY26-******45`, names `R**** S*****`, status, dates and
   sessions, no Kund numbers, no QR). Each result carries an opaque signed `ref` (30 minutes, bound to the volunteer).
   An unknown number returns the same `200` envelope with `"results": []`. Limits: per account `RATE_LIMIT_RECOVERY_SEARCH`
   (20/min) and `RATE_LIMIT_RECOVERY_SEARCH_HOURLY` (200/h), and per client IP.
2. `POST /staff/pass-recovery/verify` `{"ref", "id_checked": true, "id_type": "AADHAAR|VOTER_ID|DRIVING_LICENCE|PAN|PASSPORT|OTHER",
   "coordinator_name"?, "member_name"?, "city"?, "pincode"?}`: the volunteer attests that a photo ID was checked (the
   type is recorded, never the number) and at least **two** of the four details must match the booking (case and
   spacing ignored). Success: `{"verified": true, "grant", "grant_expires_at", "recoverable", "can_reissue", ...}`;
   the `grant` lasts `RECOVERY_GRANT_MINUTES` (10) and only works for the volunteer who earned it. Failure:
   `{"verified": false, "attempts_left": n}` and never says which detail was wrong. After
   `RECOVERY_VERIFY_MAX_FAILURES` (5) wrong checks on one booking in `RECOVERY_VERIFY_LOCK_MINUTES` (15), by any
   volunteer, further checks get `429 VERIFICATION_LOCKED`. Cancelled booking: `409 BOOKING_CANCELLED`.
3. `POST /staff/pass-recovery/pass` `{"grant"}`: the booking details and, when it can be proven to be the active
   pass's token, the **existing** QR pass (same token, same booking number) in `pass.qr_payload`.
   `POST /staff/pass-recovery/pass/image` `{"grant", "format": "png|svg", "scale"}` downloads its image
   (`409 PASS_NOT_RECOVERABLE` otherwise).
4. `POST /staff/pass-recovery/reissue` `{"grant", "confirm": true}` (ADMIN / SUPERVISOR only): when the original token
   cannot be recovered, revokes the old pass and issues a new one for the **same** booking (existing
   `QrService.regenerate`): booking number, members, Kund seats and capacity are unchanged.

**Why the existing token is not always recoverable.** The database stores only `SHA-256(token)` (design rule, see
`qr_service.py`), so a lost token cannot be read back. The one surviving copy is the encrypted replay secret of the
booking's registration idempotency record, which exists for `IDEMPOTENCY_TTL_HOURS` (24) until the purge job
(`POST /admin/maintenance/purge-idempotency-secrets`) clears it. The service returns that token only if its hash equals the
active pass's hash. After that, recovery shows the booking but not the QR, and a supervisor can reissue. The QR format and
the "hash only" storage are unchanged.

**Audit** (`audit_logs`, entity `pass_recovery`, with actor id and role, request id and timestamp):
`PASS_RECOVERY_SEARCH` (masked mobile, result count), `PASS_RECOVERY_VERIFIED` / `PASS_RECOVERY_VERIFY_FAILED` /
`PASS_RECOVERY_VERIFY_BLOCKED` (booking number, details matched, ID type), `PASS_RECOVERY_PASS_VIEWED`,
`PASS_RECOVERY_PASS_DOWNLOADED`, `PASS_RECOVERY_NOT_RECOVERABLE`, `PASS_RECOVERY_REISSUED` (plus the existing
`QR_REGENERATED`). What the volunteer typed, full mobile numbers, tokens, refs and grants are never stored.

### Offline sync

* `GET /offline/snapshot/{session_id}` (SUPERVISOR+): roster with token hashes.
* `POST /offline/sync/checkins` `{node_id, events[≤500]: {event_id, session_id, booking_number, member_number, checked_in_at}}`
  returns a per-event `result` of `ACCEPTED | DUPLICATE_EVENT | ALREADY_CHECKED_IN | REJECTED`
  plus `replayed`.
* Venue node only (`OFFLINE_NODE_MODE=true`): `POST /offline/local/scan`,
  `POST /offline/local/checkin`, `GET /offline/local/status`.

## Frontend integration notes (React + Vite, a separate phase)

1. Set `CORS_ALLOWED_ORIGINS` to the site origin(s). The API uses bearer tokens, not
   cookies.
2. **Registration form:** fetch `GET /sessions` and disable sessions where
   `largest_family_bookable < members.length` or `booking_open` is false. Generate **one**
   `crypto.randomUUID()` per submit attempt and reuse it on network retries. Show
   `error.details[]` next to the matching fields (`field` is a dotted path such as
   `coordinator.primary_mobile`).
3. **Confirmation page:** keep `qr_pass.token` only in memory. Immediately call
   `POST /qr/pass/image` to render or download the PNG. Never put the token in a URL.
4. On 409 `CAPACITY_UNAVAILABLE`, show `details.availability` and let the family change
   their sessions. On 429 or 503, honour `Retry-After`.
5. The admin dashboard and the scanner PWA authenticate with `/auth/login` and store the
   JWT in memory (or sessionStorage). Expect 401 and send the user back to log in.
