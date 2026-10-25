---
name: program-desk
description: Read venues, events, posters, status updates, and the app release check. Use for the program, posters, or whether the mobile app should update.
---

# Program desk

Venues: `list_venues` and `get_venue`. Pass `include_hidden=true` only when the person asked for hidden venues.

Events: `list_events`, `get_event`, speakers, registrations, and entries. Event registrations are sign-ups for that event. Conference registrants come from `list_registrations`, not from here.

Name a poster as `[title](/pr/POSTER_ID)`, a venue as `[name](/hub/venues/VENUE_ID)`, and an event as `[name](/hub/venues/VENUE_ID/events/EVENT_ID)`. When a poster attachment `download_url` is an image, add `![title](download_url)` on its own line.

Posters: `list_posters` and `get_poster`, plus comments, timeline, versions, and attachment download. `search_poster_people` finds people by `q`. You cannot submit, approve, or upload a file.

Status updates: `list_status_updates` needs `org_id`, or `target_type` and `target_id` together.

App release: `check_app_release` needs `platform` (`android` or `ios`) and `version_code`. You cannot publish a release.
