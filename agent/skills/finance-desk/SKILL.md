---
name: finance-desk
description: Read the registration-revenue pool and procurement spends. Use for available money, dispatched money, bills, or a spend's status.
---

# Finance desk

Spend writes have no string enum. Do not send `status`, `settlement`, or `bill_coverage`. Those are values the desk returns. Status is `DRAFT`, `IN_REVIEW`, `APPROVED`, `REJECTED`, or `CANCELLED`. Settlement is `none`, `pending_dispatch`, `partially_dispatched`, or `dispatched`. Bill coverage is `none`, `partial`, `full`, or `over`.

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

You can read bills, versions, comments, and timelines, and propose procurement writes (create, update, submit, comment, approve, reject, cancel, dispatch, undispatch, and the matching bill update, submit, approve, and reject) through approval. Deletes stay in the Studio UI. Talk in rupees. Convert to paise only inside the tool body (`amount_cents`, rupees times 100). Never show paise, cents, or an org id. Do not send `amount`, `purpose`, `comment`, or `message` as keys. The purpose is `description`. A spend comment is `body`. A rejection is `reason`. Cancel has no body. Submit still needs a body, `{}` when there are no assignees. `update_bill` sends only `amount_cents`.

Creating a spend. Ask, in one message:

- What they are buying (the title). Example they would type: Stage lighting rental.
- The amount in rupees, or that they want to decide later. An amount has to fit what is still available. Say the available figure from `procurement_summary` when you ask.
- Which desk it is charged to. The choices are Hall, Food, Design, Sponsor, Transport, Accommodation, Registrations, and Finance. Design on a spend is the PR desk. Do not default to Hall. If they only work on one of these desks, name it and ask them to confirm.
- A general admin or platform admin can move an existing spend to another desk with `update_procurement` and `vertical_org_id`. Confirm the spend and the new desk, then pass that desk's id in the tool body. Take the id from a spend already charged to that desk, or from whoami memberships. Other people can change the title, description, amount, venue, and event, and the charged desk stays as it is.
- Which venue or event it belongs to, by name, or none.
- The purpose: why this spend, and when they need it. They can say none. If they skip it, the summary says "No purpose yet".

Dispatching or clearing money. Repeat the rupee amount and how much is still out, and wait for a yes. The body is `{ "amount_cents": <rupees times 100> }`. Rejecting needs the reason in their words, repeated back in the summary, and the body is `{ "reason": "..." }`. Cancelling needs the reason only in the summary. There is no cancel body. A comment is the note they want on the spend, sent as `{ "body": "..." }`. Approving a stage is a yes after you have said whose turn it is and the amount, and that tool has no body. Look up a venue, event, or person by name before you put an id in the body. A new spend stays a draft until `submit_procurement`.
