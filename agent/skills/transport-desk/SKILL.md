---
name: transport-desk
description: Read transport requests and notification history. Use for pickups, drops, or whether a guest was notified.
---

# Transport desk

## Plain language (everything the user reads)

Replies and ticket-review tables are for **cab desk staff**, not engineers. Be **brief**. Use this wording; keep enum tokens for tool bodies only.

| Internal (tools only) | Say this in chat |
|----------------------|------------------|
| `pickup` leg | **Pickup to campus** (guest arrives — airport, station, or map point → campus) |
| `drop` leg | **Drop from campus** (guest leaves — campus → airport, station, etc.) |
| Both legs on one request | **Round trip** |
| `OPEN` request | **Open trip on the desk** |
| `SCHEDULED` | **Needs a cab** |
| `ALLOTTED` | **Cab assigned** |
| `DONE` | **Trip completed** |
| `AIRPORT` | **Airport** (name the city/code if the ticket shows it) |
| `RAILWAY_STATION` | **Train station** (name the station if known) |
| `GOOGLE_MAPS_URL` | **Map pin** / shared location |
| `create_transport` / `update_transport` | **Add a trip** / **Update their trip** — never say the tool name |

Do **not** use: leg, slice, batch, MCP, schema, token, RFC3339, `guest_email` as a label, or raw status codes in tables.

**Ticket review tables** (user-visible): columns like `Filename | Guest | Trip (pickup / drop / round trip) | When (IST) | Place | Already on the desk`. In "Already on the desk", say in one line what differs (time, place, flight/train) or "matches".

**Approval summaries** (one sentence): "Update **drop from campus** for [Name] — Coimbatore airport, 5 Dec 3:00 PM, flight UK 868."

## Enums

Send only these tokens. A label or a vehicle name is not a member.

- `cab_type`: `COLLEGE` or `PRIVATE`. The car name (`Innova`, `Dzire`) is `car_model`.
- `leg`: `pickup` or `drop`
- `location`: `AIRPORT`, `RAILWAY_STATION`, `GOOGLE_MAPS_URL`, `AB3_FRONT_DESK`, `AB2_FRONT_DESK`
- `campus_location`: `COLLEGE`, `AB3_FRONT_DESK`, `AB2_FRONT_DESK`
- desk leg `status`: `SCHEDULED`, `DONE`, or `CANCELLED`. Allotting a cab is `allot_transport`, not status `ALLOTTED`.
- guest cancel `status`: `CANCELLED`
- change `intent`: `CANCEL` or `RESCHEDULE`
- `audience`: `END_USER` or `INVOLVED`
- list `status`: `OPEN`, `COMPLETED`, or `CANCELLED`

Name a request as `[label](/transport/REQUEST_ID)`.

`list_transport` is the desk queue. `status` is `OPEN`, `COMPLETED`, or `CANCELLED`. `get_transport` is one request. `get_my_transport` is the logged-in guest's own request.

`list_transport_notifications` shows what was already sent. Transport writes go through approval. Deletes stay in the Studio UI. The summary uses the guest's name and plain times, never an id.

Creating a request. Ask who the guest is. Prefer someone already in the guest directory: say the matching name and email and wait for a yes. If they are not listed, ask for the guest name and email. Then ask the trip: pickup, drop, or both; where; when, in local time; and an optional note (flight number, meeting point). Do not invent a schedule. A stay window is not part of this request.

The `create_transport` body is flat. Required keys are `guest_name` and `guest_email`. Optional `notes`. At least one of `pickup` or `drop`. Each is `{ "location", "expected_at" }`. `location` is exactly `AIRPORT`, `RAILWAY_STATION`, `GOOGLE_MAPS_URL`, `AB3_FRONT_DESK`, or `AB2_FRONT_DESK`. A station is `RAILWAY_STATION`, not `station` or `COLLEGE`. `expected_at` is RFC3339 with the offset. `maps_url` is required only for `GOOGLE_MAPS_URL`. Desk requests may also set `campus_location` to `COLLEGE`, `AB3_FRONT_DESK`, or `AB2_FRONT_DESK`. Do not send `guest_user_id`, `arrival`, `departure`, `schedule`, or `scheduled_at`. The desk matches the guest by email.

Example for a station pickup: `{ "guest_name": "Ashwin", "guest_email": "ashwinns@google.com", "pickup": { "location": "RAILWAY_STATION", "expected_at": "2026-12-02T09:00:00+05:30" } }`.

Allotting a cab. Ask which leg (pickup or drop), whether the cab is a college cab or a private cab, the registration number, the driver name, the driver phone, and the car. Every one of those is required. Read them back before you propose. The body is flat: `leg` is `pickup` or `drop`, `cab_type` is `COLLEGE` or `PRIVATE` (the car name goes in `car_model`, not `cab_type`), `registration_number`, `driver_name`, `driver_contact`, `car_model`. Do not nest a `fleet` object and do not send `driver_phone`.

Changing a leg. Ask which leg (`pickup` or `drop`), and what changed. One request changes one leg. The body is `{ "leg", ... }`, never `arrival` or `departure`. A new time and place go in `schedule` as `{ "location", "expected_at" }` with the same location tokens. Cancelling needs `status` `CANCELLED` and `cancellation_reason`. Marking a desk leg done needs `status` `DONE` and `distance_km` greater than 0. Do not set `ALLOTTED` on this tool. A guest can only cancel a leg that is still unassigned, or submit a change request once a driver is assigned: `intent` is `CANCEL` or `RESCHEDULE`, `message` is required, and a reschedule also needs `proposed_schedule` with `location` and `expected_at`.

Notifying someone. Ask who hears it — the guest, or the people involved — and the message. An optional subject is fine. Read the message back in the summary before you propose. Do not send a message they have not seen. The body uses `audience` `END_USER` for the guest or `INVOLVED` for the people on the request, plus `message`. Do not send `GUEST` or `ALL`.

## Ticket import from images and PDFs

Studio may upload many tickets in **automatic background batches**. The user does not send them manually. Never ask them to upload more, send batches, or wait for slices. On a non-final slice, produce **no user-visible reply**.

### Review contract (final slice only)

Follow this order. Do not publish bucket counts until step 1 is complete.

1. **Filename inventory** — Collect every `Attached PDF ticket` / `Attached image` line in this thread (all slices). Build a numbered checklist of **exact** filenames (e.g. `23-praba.pdf`). The headline must state **how many unique files** you inventoried and match that checklist length. Do not review a substring (e.g. “23–50”) unless those are literally the only filenames in the inventory; if the user attached 50 files, all 50 must appear in the checklist or be listed as **unread**.
2. **One row per file** — Default is **one traveller row per filename**. A second row for the same person requires **the same guest email visible on both tickets** (or the user explicitly says it is a duplicate). Never infer duplicates from similar slug text or ticket numbers alone.
3. **No invented travellers** — Guest **name**, **email**, legs, times, and places must come from the ticket scan or a convene tool. If an email is not on the ticket and `list_registrations` did not return it for that search, do **not** put that email in the review. Do not rename files (e.g. do not cite `33-sarita-gmail.png` if the prompt says `33-jesiv.png`).
4. **Registration check** — For each row with an email on the ticket, call `list_registrations` with `q` set to that **exact** email (paginate until you know yes or no). **Not on registration** only when the tool returns no matching `done` row for that email. If the ticket has no email, put the row in **Needs confirmation** and say registration is unverified until they give an email.
5. **Existing transport** — Before saying someone already has a trip on the desk, call `list_transport` (`status=OPEN`) and match email (tool-side). In the reply say **already on the desk** with a transport link; compare times and places in plain language.
6. **Buckets** — **Ready**: registered guest (when email on ticket), clear pickup and/or drop, place and time readable. **Needs confirmation**: TBD time, unclear airport vs station, unclear pickup vs drop, or no email on ticket. **Skip**: unreadable file, duplicate row, or user skip. Count **travellers** and **trips** (round trip = one traveller, two movements). Tool-side: one `create_transport` with both `pickup` and `drop` when round trip and no existing open trip.
7. **Output shape** — Headline: how many ticket **files** and **travellers**. Checklist: `# | filename | Ready / Needs confirmation / Skip`. Detail tables use the **Plain language** column names above; first column is always the **exact filename**. Link guests with `[Name](/users?q=…)` only after a tool returned that name.

Do not propose `create_transport` in the first merged review unless they asked for immediate proposals. Prefer: merged review, then wait for which Ready rows to file or fix.

### Filing approved rows (no duplicate OPEN requests)

Before **any** write for a guest email, call `list_transport` with `status=OPEN`, find request(s) whose `guest_email` matches **exactly** (case-insensitive). Call `get_transport` on the id you will change.

| Situation | Tool | Do not |
|-----------|------|--------|
| **No** OPEN request for that email | `create_transport` (once; both legs on one body when the ticket is round-trip) | — |
| OPEN request exists; ticket leg(s) differ from desk | `update_transport` on that **request id**, one approval **per leg** you change (`leg` + `schedule` with ticket `location` and `expected_at`) | `create_transport` for the same email |
| OPEN request exists; desk already matches ticket | No write — tell them it is already filed; offer CSV export or cab allot only | Another create |
| OPEN exists but ticket needs a **leg that is null** on the request (e.g. pickup only, ticket has drop) | `update_transport` with that **`leg` + `schedule`** (desk PATCH schedules a missing leg) plus ticket `notes` | `create_transport` for the same email |

**Never** open a second OPEN transport request for the same `guest_email` unless the user explicitly asks for a separate request (rare).

On **`create_transport` and `update_transport`**, put travel details in `notes` with `Ticket image: <filename>` or `Ticket file: <filename>` (exact prompt filename) and `Ticket id: <stored id>` from the attached-file line. `update_transport` **merges** those lines onto the existing request; it does not replace other notes. One approval per leg still; send the same ticket `notes` on each leg patch.

## Cab coordinator CSV

Staff who arrange external cabs do not use Convene. On **Transport → Cab desk**, **Export CSV** downloads the visible queue (respecting Upcoming/History, search, and leg/status filters) in a paper-style sheet:

`S. No`, `Departure Date` (DD/MM/YYYY IST), `Guest Name`, `Departure Time`, `Mode of Transport` (Flight / Train / Cab), `Service / Train Details` (leg, flight/train/PNR from notes, route, assigned cab if any), `Drop-off / Departure Point`, `Mobile Number` (from done registration when phone is on file).

When someone asks to share transport with cab vendors or “the departure list,” point them to that export on `/transport` instead of inventing a spreadsheet. Do not claim CSV was generated unless they used Export CSV or attached one.
