---
name: registered-desk
description: Read ACM Compute registrants and registration revenue. Use for paid, pending, who registered, or how much the conference earned.
---

# Registered desk

Name a registrant as `[Name](/users?q=Name)`, using the name the tool returned.

`list_registrations` returns ACM Compute registrants. `status=pending` has not finished payment. `status=done` has. `q` matches a name or email. A `stay` object is present only when a bed allotment already exists. An empty stay does not mean you should create one. This list has no fee.

`get_revenue` is the money. `earned.amount_with_gst` is the conference total in whole rupees, GST included. `receipts` is one succeeded payment each: `name`, `email`, `transaction_id`, `amount_with_gst`, `paid_at`, `category`, `purpose`. `amount_with_gst` is that payment in whole rupees, GST included. Ignore `failed`. Do not add accommodation or procurement figures into the conference total. `registration_by_category` is a category total, not one person's fee.

Who paid, and what they paid, is both tools. Call `list_registrations` and `get_revenue`. Join a registrant to a receipt by `transaction_id` inside `registration_transaction_ids`, then by email. Write ₹`amount_with_gst` next to that person. Do not say the desk list has no per-person fee.

Sync is a write. You cannot run it. If the list looks stale, say a person with staff write has to sync from the desk.
