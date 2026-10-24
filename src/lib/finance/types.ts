import { z } from "zod";

/** Mirrors backend `internal/models/procurement` + Android `FinanceModels`. */

export const WORKFLOW_STATUSES = [
  "DRAFT",
  "IN_REVIEW",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

export const REVIEWER_KINDS = ["MANDATORY", "OPTIONAL"] as const;
export type ReviewerKind = (typeof REVIEWER_KINDS)[number];

export const REVIEWER_STATUSES = ["PENDING", "APPROVED", "REJECTED", "SKIPPED"] as const;
export type ReviewerStatus = (typeof REVIEWER_STATUSES)[number];

export const TIMELINE_KINDS = [
  "CREATED",
  "EDITED",
  "STATUS_CHANGED",
  "COMMENT_ADDED",
  "REVIEW_RECORDED",
  "BILL_ADDED",
  "BILL_EDITED",
  "VERSION_UPLOADED",
  "DISPATCHED",
  "UNDISPATCHED",
] as const;

/** Money state. Paperwork is `bill_coverage`, tracked separately. */
export const SPEND_SETTLEMENTS = [
  "none",
  "pending_dispatch",
  "partially_dispatched",
  "dispatched",
] as const;
export type SpendSettlement = (typeof SPEND_SETTLEMENTS)[number];

/** How uploaded receipt heads compare with the spend amount. */
export const BILL_COVERAGES = ["none", "partial", "full", "over"] as const;
export type BillCoverage = (typeof BILL_COVERAGES)[number];

export const reviewerSchema = z.object({
  user_id: z.string().nullish(),
  name: z.string().optional().default(""),
  email: z.string().nullish(),
  kind: z.enum(REVIEWER_KINDS).catch("MANDATORY"),
  org_slug: z.string().nullish(),
  role_name: z.string().nullish(),
  stage: z.number().nullish(),
  status: z.enum(REVIEWER_STATUSES).catch("PENDING"),
  reason: z.string().nullish(),
  decided_at: z.string().nullish(),
});

export const reviewSummarySchema = z
  .object({
    current_stage: z.number().nullish(),
    mandatory_done: z.boolean().default(false),
    finance_approved: z.boolean().default(false),
    vertical_skipped: z.boolean().default(false),
  })
  .nullish();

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
  kind: z.string(),
  message: z.string(),
  detail: z.string().nullish(),
  actor_user_id: z.string(),
  actor_name: z.string().nullish(),
  actor_email: z.string().nullish(),
  occurred_at: z.string(),
});

export const billSchema = z.object({
  id: z.string(),
  /** Same as `id` for heads — lineage id used in routes. */
  lineage_id: z.string().optional(),
  version: z.number().int().positive().catch(1),
  /** Concrete DB row id for this version (distinct across versions). */
  version_row_id: z.string().optional(),
  procurement_id: z.string(),
  org_id: z.string().optional(),
  vertical_org_id: z.string().optional(),
  file_name: z.string(),
  file_type: z.string().nullish(),
  storage_key: z.string().nullish(),
  download_url: z.string().nullish(),
  expires_at: z.string().nullish(),
  size_bytes: z.number().nullish(),
  amount_cents: z.number().nullish(),
  status: z.enum(WORKFLOW_STATUSES),
  uploaded_by_user_id: z.string().optional(),
  rejection_reason: z.string().nullish(),
  created_at: z.string(),
  updated_at: z.string(),
  reviewers: z
    .array(reviewerSchema)
    .nullish()
    .transform((v) => v ?? []),
  review_summary: reviewSummarySchema,
  timeline: z
    .array(timelineSchema)
    .nullish()
    .transform((v) => v ?? []),
});

export const procurementSchema = z.object({
  id: z.string(),
  org_id: z.string(),
  vertical_org_id: z.string(),
  venue_id: z.string().nullish(),
  event_id: z.string().nullish(),
  title: z.string(),
  description: z.string().default(""),
  amount_cents: z.number().nullish(),
  status: z.enum(WORKFLOW_STATUSES),
  settlement: z.enum(SPEND_SETTLEMENTS).catch("none"),
  bill_coverage: z.enum(BILL_COVERAGES).catch("none"),
  dispatched_cents: z.number().nullish(),
  pending_dispatch_cents: z.number().nullish(),
  receipt_total_cents: z.number().nullish(),
  requested_by_user_id: z.string(),
  requested_by_name: z.string().optional().default(""),
  rejection_reason: z.string().nullish(),
  created_at: z.string(),
  updated_at: z.string(),
  reviewers: z
    .array(reviewerSchema)
    .nullish()
    .transform((v) => v ?? []),
  review_summary: reviewSummarySchema,
  comments: z
    .array(commentSchema)
    .nullish()
    .transform((v) => v ?? []),
  timeline: z
    .array(timelineSchema)
    .nullish()
    .transform((v) => v ?? []),
  bills: z
    .array(billSchema)
    .nullish()
    .transform((v) => v ?? []),
});

/** Hosted API returns a bare array; mock/Android historically used `{ procurements }`. */
/** Conference-wide pool. Rupees are whole INR; pending dispatch is not subtracted from available. */
export const procurementSummarySchema = z.object({
  income_rupees: z.number(),
  available_rupees: z.number(),
  pending_dispatch_rupees: z.number(),
  dispatched_rupees: z.number(),
});

export const procurementListSchema = z.union([
  z.array(procurementSchema),
  z
    .object({ procurements: z.array(procurementSchema).default([]) })
    .transform((v) => v.procurements),
]);

/** Hosted list endpoint returns a bare array. */
export const billListSchema = z.union([
  z.array(billSchema),
  z.object({ bills: z.array(billSchema).default([]) }).transform((v) => v.bills),
]);

export const billVersionListSchema = z.union([
  z.array(billSchema),
  z.object({ versions: z.array(billSchema).default([]) }).transform((v) => v.versions),
]);

export const commentListSchema = z.object({
  comments: z.array(commentSchema).default([]),
});

export const timelineListSchema = z.object({
  timeline: z.array(timelineSchema).default([]),
});

/** Go encodes HTTP headers as `map[string][]string`; flatten to single values for fetch(). */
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

export const presignSchema = z.object({
  bill_id: z.string(),
  storage_key: z.string(),
  url: z.string(),
  method: z.string().default("PUT"),
  headers: presignHeadersSchema,
  expires_at: z.string(),
});

/** Replace-file presign also returns lineage + next version. */
export const filePresignSchema = presignSchema.extend({
  lineage_id: z.string().optional(),
  version: z.number().int().positive().optional(),
});

export type Reviewer = z.infer<typeof reviewerSchema>;
export type ReviewSummary = NonNullable<z.infer<typeof reviewSummarySchema>>;
export type Comment = z.infer<typeof commentSchema>;
export type TimelineEvent = z.infer<typeof timelineSchema>;
export type Bill = z.infer<typeof billSchema>;
export type Procurement = z.infer<typeof procurementSchema>;
export type ProcurementSummary = z.infer<typeof procurementSummarySchema>;

export interface ProcurementDraft {
  title: string;
  description: string;
  verticalOrgId: string;
  amountCents?: number | null;
  venueId?: string | null;
  eventId?: string | null;
}

export interface SubmitDraft {
  stageAssignees?: { stage: number; userId: string }[];
  optionalReviewerIds?: string[];
}

export interface BillUploadDraft {
  fileName: string;
  fileType: string;
  sizeBytes: number;
  amountCents: number;
  /** Base64 or empty for mock; real path PUTs bytes to the presigned URL. */
  bytesBase64?: string;
}

/** Replace file on an existing lineage — amount stays on head unless patched separately. */
export interface BillFileReplaceDraft {
  fileName: string;
  fileType: string;
  sizeBytes: number;
  bytesBase64?: string;
}

export function isTerminal(status: WorkflowStatus) {
  return status === "CANCELLED";
}

/**
 * Cancel procurement while not cancelled — includes APPROVED (local platform).
 */
export function canCancelProcurement(status: WorkflowStatus) {
  return (
    status === "DRAFT" || status === "IN_REVIEW" || status === "REJECTED" || status === "APPROVED"
  );
}

/** Bills can attach while spend is open or already approved (not cancelled). */
export function canAttachBill(status: WorkflowStatus) {
  return status !== "CANCELLED";
}

/** Amount edits are allowed in any status; non-draft bills reopen to DRAFT. */
export function canEditBillAmount(_status: WorkflowStatus) {
  return true;
}

/** Replace file on a lineage unless cancelled. */
export function canReplaceBillFile(status: WorkflowStatus) {
  return status !== "CANCELLED";
}

/** Max object size accepted by bill confirm on the API. */
export const BILL_UPLOAD_MAX_BYTES = 25 * 1024 * 1024;

export function isOpenSlot(reviewer: Reviewer) {
  return !reviewer.user_id;
}

/** Stable key for a version row in lists (all versions share lineage `id`). */
export function billVersionKey(bill: Pick<Bill, "version_row_id" | "version" | "id">) {
  return bill.version_row_id || `${bill.id}-v${bill.version}`;
}
