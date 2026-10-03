import type { Tone } from "@/components/desk/kit";
import {
  findGlobalApproval,
  globalApprovalBanner,
  isGlobalApprovalReason,
} from "@/lib/approval-labels";
import type {
  AudienceType,
  Comment,
  Poster,
  PosterType,
  Reviewer,
  TimelineEvent,
  WorkflowStatus,
} from "@/lib/poster/types";
import { conferenceRoleLabel } from "@/lib/staff/sections";
import type { ConferenceRole } from "@/lib/staff/types";

export { findGlobalApproval, globalApprovalBanner, isGlobalApprovalReason };

export const POSTER_STATUS_ORDER: WorkflowStatus[] = [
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

export function workflowTone(status: WorkflowStatus, needsReview = false): Tone {
  if (needsReview && status === "IN_REVIEW") return "attention";
  switch (status) {
    case "APPROVED":
      return "success";
    case "REJECTED":
    case "CANCELLED":
      return "danger";
    case "IN_REVIEW":
      return "attention";
    default:
      return "muted";
  }
}

export function posterTypeLabel(type: PosterType): string {
  switch (type) {
    case "BANNER":
      return "Banner";
    case "FLEX":
      return "Flex";
    case "STANDEE":
      return "Standee";
    case "BACKDROP":
      return "Backdrop";
    case "DIGITAL_DISPLAY":
      return "Digital display";
    case "SOCIAL":
      return "Social";
    case "BADGE":
      return "Badge";
    case "SIGNAGE":
      return "Signage";
    case "ID_CARD":
      return "ID card";
  }
}

export function audienceTypeLabel(type: AudienceType): string {
  switch (type) {
    case "STUDENT":
      return "Student";
    case "FACULTY":
      return "Faculty";
    case "INDUSTRY":
      return "Industry";
    case "OTHER":
      return "Other";
    default:
      return conferenceRoleLabel(type as ConferenceRole);
  }
}

export function personLabel(person: {
  email?: string | null;
  name?: string | null;
}): string {
  const email = person.email?.trim();
  if (email) return email;
  const name = person.name?.trim();
  return name || "Someone";
}

export function matchesPoster(poster: Poster, query: string): boolean {
  if (!query.trim()) return true;
  const q = query.trim().toLowerCase();
  return [
    poster.title,
    poster.details,
    poster.venue_name,
    poster.event_name,
    posterTypeLabel(poster.poster_type),
    poster.audience_type ? audienceTypeLabel(poster.audience_type) : null,
    statusLabel(poster.status),
    poster.assigned_designer,
  ]
    .filter(Boolean)
    .some((v) => v!.toLowerCase().includes(q));
}

export function groupByStatus(posters: Array<{ status: WorkflowStatus; id: string }>) {
  const groups = POSTER_STATUS_ORDER.map((status) => ({
    status,
    label: statusLabel(status),
    tone: workflowTone(status),
    items: [] as Array<{ status: WorkflowStatus; id: string }>,
  }));
  const byStatus = new Map(groups.map((g) => [g.status, g]));
  for (const item of posters) {
    byStatus.get(item.status)?.items.push(item);
  }
  return groups.filter((g) => g.items.length > 0);
}

export function groupPostersByStatus(posters: Poster[]) {
  const groups = POSTER_STATUS_ORDER.map((status) => ({
    status,
    label: statusLabel(status),
    tone: workflowTone(status),
    items: [] as Poster[],
  }));
  const byStatus = new Map(groups.map((g) => [g.status, g]));
  for (const poster of posters) {
    byStatus.get(poster.status)?.items.push(poster);
  }
  for (const group of groups) {
    group.items.sort((a, b) => a.title.localeCompare(b.title));
  }
  return groups.filter((g) => g.items.length > 0);
}

/** Prefer the newest image on the head (uploads append; API lists oldest→newest). */
export function primaryArtwork(poster: Poster) {
  return primaryFromAttachments(poster.attachments);
}

export function primaryFromAttachments(attachments: Poster["attachments"]) {
  const images = attachments.filter((a) => a.kind === "IMAGE" && a.download_url);
  if (images.length > 0) return images[images.length - 1] ?? null;
  return attachments.length > 0 ? (attachments[attachments.length - 1] ?? null) : null;
}

export function needsPrAdmin(poster: Poster) {
  const summary = poster.review_summary;
  if (!summary) return poster.status === "IN_REVIEW";
  return summary.pr_admin_approval_required && !summary.pr_admin_approved;
}

export type ActivityEntry = {
  id: string;
  kind: "note" | "event";
  at: string;
  body: string;
  author?: string;
  detail?: string | null;
};

function actorLabel(event: TimelineEvent) {
  return event.actor_email || event.actor_name
    ? personLabel({ email: event.actor_email, name: event.actor_name })
    : undefined;
}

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

function reviewRecordedBody(detail?: string | null): string {
  const d = (detail ?? "").toUpperCase();
  if (d.includes("GLOBAL") && d.includes("APPROVED")) return "Global approval";
  if (d.includes("MANDATORY") && d.includes("REJECTED")) return "Design admin rejected";
  if (d.includes("MANDATORY") && d.includes("APPROVED")) return "Design admin approved";
  if (d.includes("OPTIONAL") && d.includes("REJECTED")) return "Optional reviewer rejected";
  if (d.includes("OPTIONAL") && d.includes("APPROVED")) return "Optional reviewer approved";
  return "Review recorded";
}

function coveredByCurrentDecision(at: string, decidedAt: number[]) {
  const t = new Date(at).getTime();
  return decidedAt.some((d) => Math.abs(d - t) < 5_000);
}

/**
 * Newest-first activity: comments and current review decisions as notes.
 * Timeline rows are events. REVIEW_RECORDED is kept only when it isn't
 * already represented by a current reviewer chip (so history survives reset).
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

  const decidedAt: number[] = [];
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
    decidedAt.push(new Date(reviewer.decided_at).getTime());
    const kindLabel = reviewer.kind === "PR_ADMIN" ? "Design admin" : "Optional";
    const global =
      isGlobalApprovalReason(reviewer.reason) ||
      (caseGlobal && reviewer.status === "APPROVED");
    const body =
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
      id: `d-${reviewer.user_id}-${reviewer.status}-${reviewer.decided_at}`,
      kind: "note",
      at: reviewer.decided_at,
      body,
      author: personLabel(reviewer),
      detail: reviewer.reason?.trim() || kindLabel,
    });
  }

  const events: ActivityEntry[] = item.timeline.flatMap((event) => {
    if (event.kind === "COMMENT_ADDED") return [];
    if (event.kind === "REVIEW_RECORDED") {
      if (coveredByCurrentDecision(event.occurred_at, decidedAt)) return [];
      return [
        {
          id: `e-${event.id}`,
          kind: "event" as const,
          at: event.occurred_at,
          body: reviewRecordedBody(event.detail),
          author: actorLabel(event),
        },
      ];
    }
    if (event.kind === "STATUS_CHANGED") {
      return [
        {
          id: `e-${event.id}`,
          kind: "event" as const,
          at: event.occurred_at,
          body: statusChangeBody(event),
          author: actorLabel(event),
        },
      ];
    }
    return [
      {
        id: `e-${event.id}`,
        kind: "event" as const,
        at: event.occurred_at,
        body: event.message,
        author: actorLabel(event),
        detail: event.detail,
      },
    ];
  });

  return [...notes, ...events].toSorted(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );
}

export function hasArtwork(poster: Poster) {
  return poster.attachments.some((a) => a.download_url || a.name);
}

export function versionPreview(version: Poster) {
  const art = primaryFromAttachments(version.attachments);
  return {
    fileName: art?.name || "No file",
    at: art?.created_at || version.created_at || "",
  };
}

export function deskStats(posters: Poster[]) {
  return {
    total: posters.length,
    inReview: posters.filter((p) => p.status === "IN_REVIEW").length,
    drafts: posters.filter((p) => p.status === "DRAFT").length,
    approved: posters.filter((p) => p.status === "APPROVED").length,
  };
}
