---
name: program-desk
description: Read venues, events, posters, status updates, and the app release check. Use for the program, posters, or whether the mobile app should update.
---

# Program desk

## Enums

- `poster_type`: `BANNER`, `FLEX`, `STANDEE`, `BACKDROP`, `DIGITAL_DISPLAY`, `SOCIAL`, `BADGE`, `SIGNAGE`, `ID_CARD`
- `audience_type`, only when `poster_type` is `ID_CARD`: `STUDENT`, `FACULTY`, `INDUSTRY`, `OTHER`, or a conference-role token (`PAPER_AUTHOR`, `WORKING_GROUP`, `KEYNOTE_SPEAKER`, `CONFERENCE_CHAIR`, `PROGRAM_CHAIR`, `LOCAL_ORGANIZING_CHAIR`, `PUBLICATION_CHAIR`, `SPONSORSHIP_INDUSTRY_CHAIR`, `WORKSHOP_CHAIR`, `WORKING_GROUP_CHAIR`, `POSTERS_CHAIR`, `WEBSITE_CHAIR`, `OUTREACH_SOCIAL_MEDIA_CHAIR`, `LOCAL_ORGANIZING_COMMITTEE`, `STEERING_COMMITTEE`)
- entry `kind`: `REGISTERED` or `AD_HOC`
- status `target_type`: `venue`, `event`, `transport_request`, `accommodation_pool`, `accommodation_room`, `poster`
- `category`: `INFO`, `WARNING`, `BLOCKER`, `FINANCE`, `ACCOMMODATION`, `TRANSPORT`. Stay is `ACCOMMODATION`.
- `severity`: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`
- Food venue menu meal: `BREAKFAST`, `LUNCH`, `DINNER`, `SNACKS`
- poster list `status`: `DRAFT`, `IN_REVIEW`, `APPROVED`, `REJECTED`, `CANCELLED`
- app `platform`: `android` or `ios`

Venues: `list_venues` and `get_venue`. Pass `include_hidden=true` only when the person asked for hidden venues.

Events: `list_events`, `get_event`, speakers, registrations, and entries. Event registrations are sign-ups for that event. Conference registrants come from `list_registrations`, not from here.

Name a poster as `[title](/pr/POSTER_ID)`, a venue as `[name](/hub/venues/VENUE_ID)`, and an event as `[name](/hub/venues/VENUE_ID/events/EVENT_ID)`. When a poster attachment `download_url` is an image, add `![title](download_url)` on its own line.

Posters: `list_posters` and `get_poster`, plus comments, timeline, versions, and attachment download. `search_poster_people` finds people by `q`.

Venue, event, poster, and status-update writes go through approval. Deletes and file uploads stay in the Studio UI. Do not propose one until you have asked the choices below, in one message, and they have answered. The summary names the desk and the place. It never contains an id.

Creating a venue. The owning desk cannot be changed later, so it is their choice, not yours. Ask which desk owns it, and say what each one is:

- Hall — auditoriums and seminar rooms that host events
- Food — food courts, counters, and menus
- PR — registration, media, and outreach spots
- Design — studios, print rooms, and install spaces
- Sponsor — sponsor booths and lounges

Also ask the name if they have not given one, a description (what happens there, capacity, landmarks — they can say none), and whether desk members should see it or it should be hidden. Hidden venues only show for admins, under "Show hidden". If they skip the description, the summary says "No description". If they skip visibility, say it will be visible on the Hub and let them correct you before you propose. Map the desk they named onto `org_id` yourself. Do not ask them for an org id, and do not pick Hall because it is first.

Editing a venue. You can change the name, the description, and hidden or visible. You cannot change who owns it. Say the current owner by desk name and leave it out of the update.

Creating or editing an event. Ask the venue by name (look it up; do not invent a venue id), the event name, a description (they can say none), the date, the start, and the end. A multi-day event needs an end date, and it has to end after it starts. The venue has to belong to Hall. Talk in local time ("tomorrow 10:00 to 11:30"). Put RFC3339 only in `start_at` and `end_at`. Do not send `org_id`. Do not set a poster image. That upload stays in the UI.

Creating or editing a poster. Ask the title, what it is for, and the type in these words: Banner, Flex, Standee, Backdrop, Digital display, Social, Badge, Signage, or ID card. In the tool body `poster_type` is exactly `BANNER`, `FLEX`, `STANDEE`, `BACKDROP`, `DIGITAL_DISPLAY`, `SOCIAL`, `BADGE`, `SIGNAGE`, or `ID_CARD`. An ID card also needs who it is for. `audience_type` is required only for `ID_CARD` and must be omitted for every other type. Its token is `STUDENT`, `FACULTY`, `INDUSTRY`, `OTHER`, or a conference role with underscores (`KEYNOTE_SPEAKER`, `PROGRAM_CHAIR`, and the same list as staff). Ask the venue or event by name, who is designing it, and when it is due, in plain language. `assigned_designer` is the person's name, not a user id. `due_at` is RFC3339. They can skip the designer, the place, and the due date. Changing the venue or event on an existing poster requires `update_links` true in the same body; `venue_id` or `event_id` alone is ignored. Do not upload a file.

A status update. Ask which venue, event, transport request, stay pool, stay room, or poster it belongs to, by name, and look that record up. Ask what is happening, and the category in these words: Info, Warning, Blocker, Finance, Stay, or Transport. A title is optional. The org id goes in the tool body from the record you looked up. Do not ask them for it. `target_type` is exactly `venue`, `event`, `transport_request`, `accommodation_pool`, `accommodation_room`, or `poster`. `category` is exactly `INFO`, `WARNING`, `BLOCKER`, `FINANCE`, `ACCOMMODATION`, or `TRANSPORT`. Stay is `ACCOMMODATION`, not `Stay`. `severity`, when they name one, is `LOW`, `MEDIUM`, `HIGH`, or `CRITICAL`.

App release: `check_app_release` needs `platform` (`android` or `ios`) and `version_code`. You cannot publish a release.
