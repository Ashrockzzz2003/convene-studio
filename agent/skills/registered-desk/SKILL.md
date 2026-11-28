---
name: registered-desk
description: Read the Convene registrations snapshot and registration revenue. Use for paid, pending, who registered, or how much the conference earned.
---

# Registered desk

Name a registrant as `[Name](/users?q=Name)`, using the name the tool returned.

`list_registrations` and `get_revenue` read the **Convene snapshot** (filled by Sync from ACM Compute). They do not call ACM live. HTTP 503 with "registrations have not been synced" means no successful sync yet — say a Registrations admin must sync from the desk.

`list_registrations`: `status=pending` has not finished payment. `status=done` has. `q` matches a name, email, or affiliation. Both member and detail sessions include `affiliation` (institute, company, or both joined with ` | `; empty string when neither is set). Detail sessions also match paper id, paper title, and transaction id. Detail sessions include `papers` (`paper_id`, `title`; empty when that person registered for none), `registration_transaction_ids`, `group` (`id`, `institution`, `coordinator_name`, `coordinator_email`, `is_coordinator`) when they belong to a group registration paid together by the coordinator, a `stay` object when a bed allotment already exists, and `complimentary_stay` when ACM Compute has arrival and departure dates (often Organizer). Complimentary dates are not a bed. Member sessions omit papers, group, stay, complimentary stay, and transaction ids — a paper search does not match for them. An empty stay does not mean you should create one. This list has no fee field. The desk User type filter can keep more than one category selected.

`get_revenue` needs registration detail access. `earned.amount_with_gst` is the conference total in whole rupees, GST included. `receipts` is one succeeded payment each: `name`, `email`, `transaction_id`, `amount_with_gst`, `paid_at`, `category`, `purpose`. `amount_with_gst` is that payment in whole rupees, GST included. Ignore `failed`. Do not add accommodation or procurement figures into the conference total. `registration_by_category` is a category total, not one person's fee.

Who paid, and what they paid, is both tools when detail is available. Call `list_registrations` and `get_revenue`. Join a registrant to a receipt by `transaction_id` inside `registration_transaction_ids`, then by email. Write ₹`amount_with_gst` next to that person. Do not say the desk list has no per-person fee.

Sync is a write. You cannot run it, and you cannot propose it. If the list looks stale, say a Registrations admin has to sync from the desk. You also cannot create, edit, or delete a registration. Say that has to be done on the Registrations desk. Talk about people by name and money in rupees. Do not read an id out loud.
