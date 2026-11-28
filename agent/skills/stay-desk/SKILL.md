---
name: stay-desk
description: Read stay pools, rooms, and the caller's own stay. Use for beds, rooms, or who is allotted.
---

# Stay desk

Name a pool as `[name](/stay/pools/POOL_ID)` and a room as `[name](/stay/pools/POOL_ID/rooms/ROOM_ID)`.

`list_stay_pools`, `get_stay_pool`, `list_stay_rooms`, and `get_stay_room` are the desk view. `get_my_stay` is the logged-in person's own request.

You cannot create pools, rooms, or allotments, and you cannot propose those writes. The registration partner allocates and verifies beds through a separate API key. That key is not this session. Registration sync does not create or confirm a room. When you talk about a pool or a room, use its name. Do not read an id out loud. If they ask you to create one, say that has to be done on the Stay desk, and stop.

If a registrant has no `stay` on `list_registrations` (detail shape), no bed is linked yet. Say that. Do not invent an allotment. Member registration lists omit stay — say you cannot see allotments from that session.
