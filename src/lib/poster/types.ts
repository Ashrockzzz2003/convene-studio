import { z } from "zod";
import { CONFERENCE_ROLES, STAFF_TYPES } from "@/lib/staff/types";

/** Mirrors backend `internal/models/poster` + Android poster handoff. */

export const WORKFLOW_STATUSES = [
  "DRAFT",
  "IN_REVIEW",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

export const POSTER_TYPES = [
  "BANNER",
  "FLEX",
  "STANDEE",
  "BACKDROP",
  "DIGITAL_DISPLAY",
  "SOCIAL",
  "BADGE",
  "SIGNAGE",
  "ID_CARD",
] as const;
export type PosterType = (typeof POSTER_TYPES)[number];

/**
 * ID-card only (`audience_type`). Required when poster_type=ID_CARD; else null.
 * Flat merge of fee buckets + conference roles (same catalog as Staff Type/Role).
 */
export const AUDIENCE_TYPES = [...STAFF_TYPES, ...CONFERENCE_ROLES] as const;
export type AudienceType = (typeof AUDIENCE_TYPES)[number];

const AUDIENCE_TYPE_SET = new Set<string>(AUDIENCE_TYPES);

export function normalizeAudienceType(value?: string | null): AudienceType | null {
  const key = (value ?? "").trim().toUpperCase();
  if (!key) return null;
  if (key === "COLLEGE") return "FACULTY";
  return AUDIENCE_TYPE_SET.has(key) ? (key as AudienceType) : null;
}

export const ATTACHMENT_KINDS = ["IMAGE", "PDF", "VECTOR"] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export const REVIEWER_KINDS = ["PR_ADMIN", "OPTIONAL"] as const;
export type ReviewerKind = (typeof REVIEWER_KINDS)[number];

export const REVIEWER_STATUSES = ["PENDING", "APPROVED", "REJECTED", "SKIPPED"] as const;
export type ReviewerStatus = (typeof REVIEWER_STATUSES)[number];

export const TIMELINE_KINDS = [
  "CREATED",
  "EDITED",
  "VERSION_UPLOADED",
  "STATUS_CHANGED",
  "COMMENT_ADDED",
  "REVIEW_RECORDED",
] as const;

export const attachmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(ATTACHMENT_KINDS).catch("IMAGE"),
  storage_key: z.string().nullish(),
  download_url: z.string().nullish(),
  expires_at: z.string().nullish(),
  size_bytes: z.number().nullish(),
  dimensions: z.string().nullish(),
  uploaded_by: z.string().nullish(),
  created_at: z.string().optional(),
});

export const commentSchema = z.object({
  id: z.string(),
  author_user_id: z.string(),
  author_name: z.string().optional().default(""),
  author_email: z.string().nullish(),
  body: z.string(),
  created_at: z.string(),
});

export const timelineSchema = z.object({
  id: z.string(),
  version: z.number().nullish(),
  kind: z.string(),
  message: z.string(),
  detail: z.string().nullish(),
  actor_user_id: z.string().nullish(),
  actor_name: z.string().nullish(),
  actor_email: z.string().nullish(),
  occurred_at: z.string(),
});

export const reviewerSchema = z.object({
  user_id: z.string(),
  name: z.string().optional().default(""),
  email: z.string().nullish(),
  kind: z.enum(REVIEWER_KINDS).catch("OPTIONAL"),
  status: z.enum(REVIEWER_STATUSES).catch("PENDING"),
  reason: z.string().nullish(),
  decided_at: z.string().nullish(),
});

export const reviewSummarySchema = z
  .object({
    pr_admin_approval_required: z.boolean().default(true),
    pr_admin_approved: z.boolean().default(false),
  })
  .nullish();

export const posterSchema = z
  .object({
    id: z.string(),
    version: z.number().default(1),
    org_id: z.string().optional(),
    venue_id: z.string().nullish(),
    event_id: z.string().nullish(),
    title: z.string(),
    details: z.string().default(""),
    poster_type: z.enum(POSTER_TYPES).catch("BANNER"),
    /** ID_CARD only; null/omitted for other artwork types. */
    audience_type: z.string().nullish(),
    status: z.enum(WORKFLOW_STATUSES),
    venue_name: z.string().optional().default(""),
    event_name: z.string().nullish(),
    requested_by_user_id: z.string().optional(),
    requested_by_name: z.string().optional().default(""),
    assigned_designer: z.string().nullish(),
    rejection_reason: z.string().nullish(),
    due_at: z.string().nullish(),
    attachments: z.array(attachmentSchema).nullish().transform((v) => v ?? []),
    comments: z.array(commentSchema).nullish().transform((v) => v ?? []),
    timeline: z.array(timelineSchema).nullish().transform((v) => v ?? []),
    review_summary: reviewSummarySchema,
    reviewers: z.array(reviewerSchema).nullish().transform((v) => v ?? []),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
  })
  .transform((poster) => ({
    ...poster,
    audience_type: normalizeAudienceType(poster.audience_type),
  }));

export const posterListSchema = z.union([
  z.array(posterSchema),
  z.object({ posters: z.array(posterSchema).default([]) }).transform((v) => v.posters),
]);

export const versionListSchema = z.union([
  z.array(posterSchema),
  z.object({ versions: z.array(posterSchema).default([]) }).transform((v) => v.versions),
]);

export const personSchema = z.object({
  id: z.string(),
  name: z.string().optional().default(""),
  email: z.string().optional().default(""),
});

export const peopleListSchema = z.object({
  people: z.array(personSchema).default([]),
});

export type Person = z.infer<typeof personSchema>;

export const downloadUrlSchema = z.object({
  id: z.string(),
  name: z.string().optional().default(""),
  kind: z.enum(ATTACHMENT_KINDS).catch("IMAGE"),
  download_url: z.string(),
  expires_at: z.string().nullish(),
});

/** Go encodes HTTP headers as `map[string][]string`; flatten for fetch(). */
const presignHeadersSchema = z
  .record(z.string(), z.union([z.string(), z.array(z.string())]))
  .optional()
  .default({})
  .transform((headers) => {
    const out: Record<string, string> = {};
    for (const [name, value] of Object.entries(headers)) {
      const flat = Array.isArray(value) ? value[0] : value;
      if (flat) out[name] = flat;
    }
    return out;
  });

export const artworkPresignSchema = z.object({
  attachment_id: z.string(),
  storage_key: z.string(),
  url: z.string(),
  method: z.string().default("PUT"),
  headers: presignHeadersSchema,
  expires_at: z.string(),
  name: z.string().optional().default(""),
  kind: z.enum(ATTACHMENT_KINDS).catch("IMAGE"),
  content_type: z.string().optional().default("application/octet-stream"),
  dimensions: z.string().nullish(),
});

export type Attachment = z.infer<typeof attachmentSchema>;
export type Comment = z.infer<typeof commentSchema>;
export type TimelineEvent = z.infer<typeof timelineSchema>;
export type Reviewer = z.infer<typeof reviewerSchema>;
export type ReviewSummary = NonNullable<z.infer<typeof reviewSummarySchema>>;
export type Poster = z.infer<typeof posterSchema>;

export interface PosterDraft {
  title: string;
  details?: string;
  posterType: PosterType;
  /** Only sent/kept when posterType is ID_CARD; otherwise cleared to null. */
  audienceType?: AudienceType | null;
  venueId?: string | null;
  eventId?: string | null;
  assignedDesigner?: string | null;
  dueAt?: string | null;
}

export interface ArtworkUpload {
  file: File;
  name?: string;
  kind?: AttachmentKind;
  dimensions?: string;
}

export const ARTWORK_UPLOAD_MAX_BYTES = 25 * 1024 * 1024;

export function inferAttachmentKind(file: File): AttachmentKind {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (type.includes("pdf") || name.endsWith(".pdf")) return "PDF";
  if (type.includes("svg") || name.endsWith(".svg")) return "VECTOR";
  return "IMAGE";
}

export function isTerminal(status: WorkflowStatus) {
  return status === "CANCELLED";
}

/**
 * Poster edit + artwork: open statuses including APPROVED (upload reopens to IN_REVIEW).
 * CANCELLED is terminal.
 */
export function canEditPoster(status: WorkflowStatus) {
  return (
    status === "DRAFT" ||
    status === "IN_REVIEW" ||
    status === "REJECTED" ||
    status === "APPROVED"
  );
}

export function canUploadArtwork(status: WorkflowStatus) {
  return canEditPoster(status);
}
