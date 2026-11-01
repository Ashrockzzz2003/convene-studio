---
name: finance-desk
description: Read the registration-revenue pool and procurement spends. Use for available money, dispatched money, bills, or a spend's status.
---

# Finance desk

Start with `procurement_summary` for the conference pool, then `list_procurements` or `get_procurement` for one spend. `list_procurements` already includes each spend's comments and timeline, with the author's and actor's user id and email. When someone asks what a person did, read that list and keep the rows that match them. Do not stop at the staff directory.

Name a spend as `[title](/finance/procurements/PROCUREMENT_ID)` and a bill as `[label](/finance/bills/BILL_ID)`. When a bill's `download_url` is an image, add `![label](download_url)` on its own line. A PDF stays `[label](download_url)`.

Money:

- Summary fields `income_rupees`, `available_rupees`, `pending_dispatch_rupees`, and `dispatched_rupees` are whole rupees.
- `income_rupees` comes from the Convene revenue snapshot (`earned.amount_with_gst`), the same cache `get_revenue` reads — not a live ACM call. HTTP 503 means registrations have not been synced yet.
- `available_rupees` is income minus what has already been dispatched. Pending dispatch is still available.
- Spend fields `amount_cents`, `dispatched_cents`, `pending_dispatch_cents`, and `receipt_total_cents` are paise. 100 paise is one rupee.

Status:

- `settlement` is `none`, `pending_dispatch`, `partially_dispatched`, or `dispatched`.
- `bill_coverage` is separate: `none`, `partial`, `full`, or `over`. A full bill does not by itself mean the money was dispatched.

You can read bills, versions, comments, and timelines. You cannot dispatch, undispatch, approve, reject, cancel, or edit a spend from this MCP.
