import { ORG_IDS, type OrgSlug, slugForOrgId } from "@/lib/access";
import {
  findGlobalApproval,
  globalApprovalBanner,
  isGlobalApprovalReason,
} from "@/lib/approval-labels";
import type {
  Bill,
  Comment,
  Procurement,
  Reviewer,
  ReviewSummary,
  TimelineEvent,
  WorkflowStatus,
} from "@/lib/finance/types";

export { findGlobalApproval, globalApprovalBanner, isGlobalApprovalReason };

export const PROCUREMENT_STATUS_ORDER: WorkflowStatus[] = [
  "IN_REVIEW",
  "DRAFT",
  "REJECTED",
  "APPROVED",
  "CANCELLED",
];

export function statusLabel(status: WorkflowStatus): string {
  switch (status) {
    case "DRAFT":
      return "Draft";
    case "IN_REVIEW":
      return "In review";
    case "APPROVED":
      return "Approved";
    case "REJECTED":
      return "Rejected";
    case "CANCELLED":
      return "Cancelled";
  }
}

const DESK_NAMES: Partial<Record<string, string>> = {
  pr: "Design",
  design: "Design",
};

/** "hall" → "Hall", "pr"/"design" → "Design" (same desk). */
export function deskName(slug: string): string {
  const key = slug.toLowerCase();
  return DESK_NAMES[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

export function verticalLabel(orgId: string): string {
  const slug = slugForOrgId(orgId);
  return slug ? deskName(slug) : "Vertical";
}

/** Verticals a procurement can be charged against (everything except finance). */
export const SPEND_VERTICALS = (
  Object.keys(ORG_IDS) as OrgSlug[]
).filter((slug) => slug !== "finance" && slug !== "design"); // design ≡ pr

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function formatAmount(cents: number | null | undefined): string {
  if (cents == null) return "—";
  return inr.format(cents / 100);
}

const inrCompact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** "₹48.5K" — for tiles where the exact paise don't matter. */
export function formatAmountCompact(cents: number | null | undefined): string {
  if (cents == null) return "—";
  return inrCompact.format(cents / 100);
}

export function sumCents(items: Array<{ amount_cents?: number | null }>): number {
  return items.reduce((total, item) => total + (item.amount_cents ?? 0), 0);
}

export function parseRupees(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, "").trim();
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

export type ApprovalStepState = "done" | "current" | "upcoming" | "failed" | "skipped";

export type ApprovalStep = {
  key: string;
  kind: "vertical" | "finance";
  /** Desk name, e.g. "Hall" or "Finance". */
  label: string;
  state: ApprovalStepState;
  reason?: string | null;
  /** Who decided — email preferred, else name. */
  actor?: string;
};

/** Prefer email (hosted API resolves it), then name. */
export function personLabel(person: {
  email?: string | null;
  name?: string | null;
}): string {
  const email = person.email?.trim();
  if (email) return email;
  const name = person.name?.trim();
  return name || "Someone";
}

/**
 * Approval runs vertical desk first, then finance. When the submitter is an admin of
 * the vertical, that step is skipped and only finance is mandatory.
 *
 * Drafts have no reviewers yet, so pass `preview.verticalAdmin` to show the path a
 * submit would take.
 */
export function approvalSteps(
  item: {
    status: WorkflowStatus;
    reviewers: Reviewer[];
    review_summary?: ReviewSummary | null;
    vertical_org_id?: string | null;
  },
  preview?: { verticalAdmin: boolean },
): ApprovalStep[] {
  const verticalName = item.vertical_org_id ? verticalLabel(item.vertical_org_id) : "Vertical";

  // After amount reopen the case is DRAFT again; ignore any leftover reviewer
  // rows and show the path a fresh submit would take.
  const mandatory =
    item.status === "DRAFT"
      ? []
      : item.reviewers
          .filter((r) => r.kind === "MANDATORY")
          .toSorted((a, b) => (a.stage ?? 99) - (b.stage ?? 99));

  if (!mandatory.length) {
    if (!preview || item.status === "CANCELLED") return [];
    return [
      {
        key: "vertical",
        kind: "vertical",
        label: verticalName,
        state: preview.verticalAdmin ? "skipped" : "upcoming",
      },
      { key: "finance", kind: "finance", label: "Finance", state: "upcoming" },
    ];
  }

  const rejected = item.status === "REJECTED";
  let blamed = false;
  const steps: ApprovalStep[] = mandatory.map((reviewer, i) => {
    const kind = reviewer.org_slug?.toLowerCase() === "finance" ? "finance" : "vertical";
    const label =
      kind === "finance" ? "Finance" : reviewer.org_slug ? deskName(reviewer.org_slug) : verticalName;
    let state: ApprovalStepState;
    if (reviewer.status === "APPROVED") state = "done";
    else if (reviewer.status === "SKIPPED") state = "skipped";
    else if (reviewer.status === "REJECTED") {
      state = "failed";
      blamed = true;
    } else if (rejected && !blamed) {
      state = "failed";
      blamed = true;
    } else state = "upcoming";
    const decided =
      state === "done" || state === "failed" || state === "skipped"
        ? personLabel(reviewer)
        : undefined;
    return {
      key: `${reviewer.stage ?? i}-${reviewer.org_slug ?? i}`,
      kind,
      label,
      state,
      reason: reviewer.reason,
      actor: decided && decided !== "Someone" ? decided : undefined,
    };
  });

  if (item.review_summary?.vertical_skipped && !steps.some((s) => s.kind === "vertical")) {
    steps.unshift({ key: "vertical", kind: "vertical", label: verticalName, state: "skipped" });
  }

  if (item.status === "IN_REVIEW") {
    const current = steps.find((s) => s.state === "upcoming");
    if (current) current.state = "current";
  }
  return steps;
}

export const verticalSkipped = (steps: ApprovalStep[]) =>
  steps.some((s) => s.kind === "vertical" && s.state === "skipped");

export const currentStep = (steps: ApprovalStep[]) => steps.find((s) => s.state === "current");

/** Label for a backend stage number, using the item's reviewers ("Stage 0" → "Hall"). */
export function stageName(reviewers: Reviewer[], stage: number): string | null {
  const reviewer = reviewers.find((r) => r.kind === "MANDATORY" && r.stage === stage);
  if (!reviewer?.org_slug) return null;
  return deskName(reviewer.org_slug);
}

export type ActivityEntry = {
  id: string;
  /** Comment-style bubble vs plain system line. */
  kind: "note" | "event";
  at: string;
  body: string;
  author?: string;
  detail?: string | null;
};

function statusChangeBody(event: TimelineEvent): string {
  const to = event.detail?.split("→").at(-1)?.trim();
  switch (to) {
    case "IN_REVIEW":
      return "Sent for review";
    case "APPROVED":
      return "Approved";
    case "REJECTED":
      return "Rejected";
    case "CANCELLED":
      return "Cancelled";
    default:
      return event.message;
  }
}

/**
 * Newest-first activity: comments and review decisions as authored notes,
 * other timeline rows as system events (with author when we can resolve one).
 */
export function buildActivityFeed(item: {
  reviewers: Reviewer[];
  comments: Comment[];
  timeline: TimelineEvent[];
}): ActivityEntry[] {
  const notes: ActivityEntry[] = item.comments.map((c) => ({
    id: `c-${c.id}`,
    kind: "note",
    at: c.created_at,
    body: c.body,
    author: personLabel({ email: c.author_email, name: c.author_name }),
  }));

  const caseGlobal = !!findGlobalApproval(item.reviewers, personLabel);

  for (const reviewer of item.reviewers) {
    if (!reviewer.decided_at) continue;
    if (
      reviewer.status !== "APPROVED" &&
      reviewer.status !== "REJECTED" &&
      reviewer.status !== "SKIPPED"
    ) {
      continue;
    }
    const desk = reviewer.org_slug ? deskName(reviewer.org_slug) : "Desk";
    const global = isGlobalApprovalReason(reviewer.reason) || (caseGlobal && reviewer.status === "APPROVED");
    const verb =
      reviewer.status === "APPROVED"
        ? global
          ? "Global approval"
          : "Approved"
        : reviewer.status === "REJECTED"
          ? "Rejected"
          : isGlobalApprovalReason(reviewer.reason)
            ? "Stage skipped (global)"
            : "Skipped";
    notes.push({
      id: `d-${reviewer.stage ?? reviewer.org_slug ?? reviewer.decided_at}-${reviewer.status}`,
      kind: "note",
      at: reviewer.decided_at,
      body: verb,
      author: personLabel(reviewer),
      detail: reviewer.reason?.trim() || desk,
    });
  }

  const events: ActivityEntry[] = item.timeline.flatMap((event) => {
    if (event.kind === "COMMENT_ADDED" || event.kind === "REVIEW_RECORDED") return [];
    const author =
      event.actor_email || event.actor_name
        ? personLabel({ email: event.actor_email, name: event.actor_name })
        : undefined;
    if (event.kind === "STATUS_CHANGED") {
      return [
        {
          id: `e-${event.id}`,
          kind: "event" as const,
          at: event.occurred_at,
          body: statusChangeBody(event),
          author,
        },
      ];
    }
    if (event.kind === "VERSION_UPLOADED") {
      return [
        {
          id: `e-${event.id}`,
          kind: "event" as const,
          at: event.occurred_at,
          body: "New file uploaded",
          author,
          detail: event.detail?.trim() || undefined,
        },
      ];
    }
    return [
      {
        id: `e-${event.id}`,
        kind: "event" as const,
        at: event.occurred_at,
        body: event.message.replace(
          /^Stage (\d+)/,
          (match, n) => stageName(item.reviewers, Number(n)) ?? match,
        ),
        author,
        detail: event.detail,
      },
    ];
  });

  return [...notes, ...events].toSorted(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );
}

export function matchesProcurement(item: Procurement, query: string): boolean {
  if (!query.trim()) return true;
  const q = query.trim().toLowerCase();
  return [
    item.title,
    item.description,
    item.requested_by_name,
    verticalLabel(item.vertical_org_id),
    statusLabel(item.status),
  ]
    .filter(Boolean)
    .some((v) => v!.toLowerCase().includes(q));
}

export function matchesBill(
  bill: Bill,
  query: string,
  parent?: Procurement | null,
): boolean {
  if (!query.trim()) return true;
  const q = query.trim().toLowerCase();
  return [
    bill.file_name,
    parent?.title,
    parent ? verticalLabel(parent.vertical_org_id) : null,
    statusLabel(bill.status),
  ]
    .filter(Boolean)
    .some((v) => v!.toLowerCase().includes(q));
}

export type StatusGroup<T> = { status: WorkflowStatus; items: T[] };

export function groupByStatus<T extends { status: WorkflowStatus }>(
  items: T[],
  order: WorkflowStatus[] = PROCUREMENT_STATUS_ORDER,
): StatusGroup<T>[] {
  return order
    .map((status) => ({
      status,
      items: items.filter((item) => item.status === status),
    }))
    .filter((group) => group.items.length > 0);
}

export function flattenBills(procurements: Procurement[]): Array<Bill & { parent: Procurement }> {
  return procurements.flatMap((p) => p.bills.map((b) => ({ ...b, parent: p })));
}

export type BillWithParent = Bill & { parent: Procurement };

/** Group flattened bills by parent spend, newest parents first. */
export function groupBillsByProcurement(
  items: BillWithParent[],
): Array<{ parent: Procurement; bills: BillWithParent[] }> {
  const byId = new Map<string, { parent: Procurement; bills: BillWithParent[] }>();
  for (const bill of items) {
    const existing = byId.get(bill.procurement_id);
    if (existing) {
      existing.bills.push(bill);
    } else {
      byId.set(bill.procurement_id, { parent: bill.parent, bills: [bill] });
    }
  }
  return [...byId.values()].sort(
    (a, b) =>
      new Date(b.parent.updated_at).getTime() - new Date(a.parent.updated_at).getTime(),
  );
}

export function countNeedsReview(
  items: Array<{ status: WorkflowStatus; reviewers: Reviewer[] }>,
  canAct: (reviewers: Reviewer[]) => boolean,
) {
  return items.filter((item) => item.status === "IN_REVIEW" && canAct(item.reviewers)).length;
}
