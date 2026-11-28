---
name: transport-desk
description: Read transport requests and notification history. Use for pickups, drops, or whether a guest was notified.
---

# Transport desk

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
