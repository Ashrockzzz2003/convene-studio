---
name: roster-desk
description: Read the staff directory and staff duty allotments. Use for who works which desk or which org a person belongs to.
---

# Roster desk

## Enums

- `type`: `STUDENT`, `FACULTY`, `INDUSTRY`, `OTHER`
- `org_role`: `admin` or `member`
- `conference_role`: `PAPER_AUTHOR`, `WORKING_GROUP`, `KEYNOTE_SPEAKER`, `CONFERENCE_CHAIR`, `PROGRAM_CHAIR`, `LOCAL_ORGANIZING_CHAIR`, `PUBLICATION_CHAIR`, `SPONSORSHIP_INDUSTRY_CHAIR`, `WORKSHOP_CHAIR`, `WORKING_GROUP_CHAIR`, `POSTERS_CHAIR`, `WEBSITE_CHAIR`, `OUTREACH_SOCIAL_MEDIA_CHAIR`, `LOCAL_ORGANIZING_COMMITTEE`, `STEERING_COMMITTEE`. An empty string clears it on update.
- duty `target_type`: `venue`, `event`, `poster`, `transport_request`, `accommodation_pool`, `accommodation_room`
- duty `status`: `upcoming`, `active`, `done`, `cancelled`

Name a staff member as `[Name](/staff/USER_ID)` and a duty as `[label](/staff/allotments/ALLOTMENT_ID)`.

`list_staff` and `get_staff` are the directory. `q` matches name or email. `org_id` limits one organisation. The directory does not list what they did. For recent actions, identify them here, then read spends, posters, duties, and transport as AGENTS.md describes. `orgs.member_id` is how a duty's `org_member_id` points back at them.

`list_staff_allotments` and `get_staff_allotment` are duty assignments. `mine=true` returns the caller's own duties.

You can propose staff and duty writes through approval. Deleting a person or a duty stays in the Studio UI. The summary uses names and desk names, never an id.

Adding a person. Ask, in one message: name, email, phone (they can skip it), type (Student, Faculty, Industry, or Other), affiliation (university or organization, or none), which desks they join, and whether they are an admin or a member. One `org_role` (`admin` or `member`) applies to every desk in `org_ids`. Do not send a nested membership list. A general admin is cross-desk access with no desk membership — only offer that when this session is a platform admin, and ask before you set `is_general_admin`. Conference role is optional. In the body it is a token with underscores, such as `PROGRAM_CHAIR` or `KEYNOTE_SPEAKER`, never a label with spaces. Do not turn on the shared demo password unless they asked for a demo account. If `demo_password` is true, that person is still on the shared demo password until they reset it. Do not reveal a provisional password unless the tool response included one for a user this caller is allowed to see, and do not repeat it unprompted.

Changing a person. Ask which fields change. Adding or removing a desk is a choice you confirm by desk name, then send `add_org_ids` or `remove_org_ids`. Do not send `org_ids` on an update. Do not change their email, desk role, general-admin flag, or demo password through this write. Clearing a conference role is `conference_role` set to an empty string.

Assigning a duty. Ask the title (door captain, usher, runner, or their words), which person, which venue by name, and whether it is the whole venue or one event at that venue. Status is Upcoming, Active, Done, or Cancelled — ask, and do not assume Upcoming. In the body `status` is `upcoming`, `active`, `done`, or `cancelled`. Notes are optional and go in `description`, not `notes`. The schedule is optional: start date and time, end date and time, or no fixed time, as RFC3339 in `start_at` and `end_at`. The body still needs `org_id` (the venue's owning desk), `target_type` (`venue` or `event`), `target_id`, `user_id` from `list_staff` (not `org_member_id`), and `title`. Look the person and the venue up. Do not ask them for an org id or a user id.
