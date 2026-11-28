import { z } from "zod";
import { ORG_IDS, skipsVerticalReview } from "@/lib/access";
import { ApiError, apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import type { User } from "@/lib/auth/types";
import {
  type Bill,
  BILL_UPLOAD_MAX_BYTES,
  type BillFileReplaceDraft,
  type Reviewer,
  type ReviewSummary,
  type BillUploadDraft,
  billListSchema,
  billSchema,
  billVersionListSchema,
  type Comment,
  commentListSchema,
  commentSchema,
  filePresignSchema,
  type Procurement,
  type ProcurementDraft,
  procurementListSchema,
  procurementSchema,
  procurementSummarySchema,
  presignSchema,
  type SubmitDraft,
  type TimelineEvent,
  timelineListSchema,
} from "@/lib/finance/types";

const path = (id: string, rest = "") => `/procurement/${encodeURIComponent(id)}${rest}`;
const billPath = (id: string, rest = "") => `/procurement/bill/${encodeURIComponent(id)}${rest}`;

export async function listProcurements(signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.list();
  return apiRequest("/procurement", { schema: procurementListSchema, signal });
}

export async function getProcurement(id: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.get(id);
  return apiRequest(path(id), { schema: procurementSchema, signal });
}

export async function createProcurement(draft: ProcurementDraft) {
  const body = {
    vertical_org_id: draft.verticalOrgId,
    title: draft.title.trim(),
    description: draft.description.trim(),
    amount_cents: draft.amountCents ?? null,
    venue_id: draft.venueId || null,
    event_id: draft.eventId || null,
  };
  if (USE_MOCK_API) return mock.create(body);
  return apiRequest("/procurement", { method: "POST", body, schema: procurementSchema });
}

export async function updateProcurement(id: string, draft: Partial<ProcurementDraft>) {
  const body = {
    title: draft.title?.trim(),
    description: draft.description?.trim(),
    amount_cents: draft.amountCents,
    venue_id: draft.venueId,
    event_id: draft.eventId,
    vertical_org_id: draft.verticalOrgId,
  };
  if (USE_MOCK_API) return mock.update(id, body);
  return apiRequest(path(id), { method: "PATCH", body, schema: procurementSchema });
}

export async function submitProcurement(id: string, draft: SubmitDraft = {}) {
  const body = {
    stage_assignees: (draft.stageAssignees ?? []).map((a) => ({
      stage: a.stage,
      user_id: a.userId,
    })),
    optional_reviewer_ids: draft.optionalReviewerIds ?? [],
  };
  if (USE_MOCK_API) return mock.submit(id, body);
  return apiRequest(path(id, "/submit"), { method: "POST", body, schema: procurementSchema });
}

export async function approveProcurement(id: string) {
  if (USE_MOCK_API) return mock.approve(id);
  return apiRequest(path(id, "/approve"), { method: "POST", body: {}, schema: procurementSchema });
}

export async function rejectProcurement(id: string, reason: string) {
  const body = { reason: reason.trim() };
  if (USE_MOCK_API) return mock.reject(id, body);
  return apiRequest(path(id, "/reject"), { method: "POST", body, schema: procurementSchema });
}

export async function cancelProcurement(id: string) {
  if (USE_MOCK_API) return mock.cancel(id);
  return apiRequest(path(id, "/cancel"), { method: "POST", body: {}, schema: procurementSchema });
}

export async function getProcurementSummary(signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.summary();
  return apiRequest("/procurement/summary", { schema: procurementSummarySchema, signal });
}

export async function dispatchProcurement(id: string, amountCents: number) {
  if (USE_MOCK_API) return mock.dispatch(id, amountCents);
  return apiRequest(path(id, "/dispatch"), {
    method: "POST",
    body: { amount_cents: amountCents },
    schema: procurementSchema,
  });
}

export async function undispatchProcurement(id: string, amountCents: number) {
  if (USE_MOCK_API) return mock.undispatch(id, amountCents);
  return apiRequest(path(id, "/undispatch"), {
    method: "POST",
    body: { amount_cents: amountCents },
    schema: procurementSchema,
  });
}

export async function addComment(id: string, bodyText: string) {
  const body = { body: bodyText.trim() };
  if (USE_MOCK_API) return mock.addComment(id, body);
  return apiRequest(path(id, "/comment"), { method: "POST", body, schema: commentSchema });
}

export async function listComments(id: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listComments(id);
  const data = await apiRequest(path(id, "/comment"), { schema: commentListSchema, signal });
  return data.comments;
}

export async function listTimeline(id: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listTimeline(id);
  const data = await apiRequest(path(id, "/timeline"), { schema: timelineListSchema, signal });
  return data.timeline;
}

export async function listBills(procurementId: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listBills(procurementId);
  return apiRequest(path(procurementId, "/bills"), { schema: billListSchema, signal });
}

export async function getBill(billId: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.getBill(billId);
  return apiRequest(billPath(billId), { schema: billSchema, signal });
}

export async function listBillTimeline(billId: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listBillTimeline(billId);
  try {
    const data = await apiRequest(billPath(billId, "/timeline"), {
      schema: timelineListSchema,
      signal,
    });
    return data.timeline;
  } catch (error) {
    // Older deploys omit this route; fall back to timeline embedded on the bill.
    if (error instanceof ApiError && (error.failure === "not-found" || error.status === 404)) {
      return [];
    }
    throw error;
  }
}

export async function updateBill(billId: string, amountCents: number) {
  const body = { amount_cents: amountCents };
  if (USE_MOCK_API) return mock.updateBill(billId, body);
  return apiRequest(billPath(billId), { method: "PATCH", body, schema: billSchema });
}

export async function uploadBill(procurementId: string, draft: BillUploadDraft) {
  if (USE_MOCK_API) return mock.uploadBill(procurementId, draft);
  if (!draft.bytesBase64) {
    throw new ApiError({
      failure: "invalid",
      status: 400,
      serverMessage: "Choose a file to upload.",
    });
  }
  if (draft.sizeBytes > BILL_UPLOAD_MAX_BYTES) {
    throw new ApiError({
      failure: "invalid",
      status: 400,
      serverMessage: "File is too large (max 25 MB).",
    });
  }
  const fileType = draft.fileType || "application/octet-stream";
  const presign = await apiRequest(path(procurementId, "/bills/presign"), {
    method: "POST",
    body: {
      file_name: draft.fileName,
      file_type: fileType,
      amount_cents: draft.amountCents,
    },
    schema: presignSchema,
  });
  await putPresignedObject(presign, fileType, draft.bytesBase64);
  return apiRequest(path(procurementId, "/bills/confirm"), {
    method: "POST",
    body: {
      bill_id: presign.bill_id,
      file_name: draft.fileName,
      file_type: fileType,
      amount_cents: draft.amountCents,
    },
    schema: billSchema,
  });
}

export async function submitBill(billId: string, draft: SubmitDraft = {}) {
  const body = {
    stage_assignees: (draft.stageAssignees ?? []).map((a) => ({
      stage: a.stage,
      user_id: a.userId,
    })),
    optional_reviewer_ids: draft.optionalReviewerIds ?? [],
  };
  if (USE_MOCK_API) return mock.submitBill(billId, body);
  return apiRequest(billPath(billId, "/submit"), { method: "POST", body, schema: billSchema });
}

export async function approveBill(billId: string) {
  if (USE_MOCK_API) return mock.approveBill(billId);
  return apiRequest(billPath(billId, "/approve"), { method: "POST", body: {}, schema: billSchema });
}

export async function rejectBill(billId: string, reason: string) {
  const body = { reason: reason.trim() };
  if (USE_MOCK_API) return mock.rejectBill(billId, body);
  return apiRequest(billPath(billId, "/reject"), { method: "POST", body, schema: billSchema });
}

export async function deleteBill(billId: string) {
  if (USE_MOCK_API) return mock.deleteBill(billId);
  await apiRequest(billPath(billId), { method: "DELETE", schema: z.unknown() });
}

export async function listBillVersions(lineageId: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listBillVersions(lineageId);
  return apiRequest(billPath(lineageId, "/versions"), {
    schema: billVersionListSchema,
    signal,
  });
}

export async function getBillVersion(lineageId: string, version: number, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.getBillVersion(lineageId, version);
  return apiRequest(billPath(lineageId, `/versions/${version}`), {
    schema: billSchema,
    signal,
  });
}

async function putPresignedObject(
  presign: { url: string; method?: string; headers: Record<string, string> },
  fileType: string,
  bytesBase64: string,
) {
  const binary = Uint8Array.from(atob(bytesBase64), (c) => c.charCodeAt(0));
  const putHeaders: Record<string, string> = {};
  for (const [name, value] of Object.entries(presign.headers)) {
    // Browsers forbid setting Host; rustfs also signs Content-Type only.
    if (name.toLowerCase() === "host") continue;
    putHeaders[name] = value;
  }
  if (!Object.keys(putHeaders).some((k) => k.toLowerCase() === "content-type")) {
    putHeaders["Content-Type"] = fileType;
  }
  let putResponse: Response;
  try {
    putResponse = await fetch(presign.url, {
      method: presign.method || "PUT",
      headers: putHeaders,
      body: binary,
    });
  } catch {
    throw new ApiError({
      failure: "network",
      status: 0,
      serverMessage: "Couldn't reach object storage to upload the file.",
    });
  }
  if (!putResponse.ok) {
    throw new ApiError({
      failure: "server",
      status: putResponse.status,
      serverMessage: `Object upload failed (${putResponse.status}).`,
    });
  }
}

export async function replaceBillFile(lineageId: string, draft: BillFileReplaceDraft) {
  if (USE_MOCK_API) return mock.replaceBillFile(lineageId, draft);
  if (!draft.bytesBase64) {
    throw new ApiError({
      failure: "invalid",
      status: 400,
      serverMessage: "Choose a file to upload.",
    });
  }
  if (draft.sizeBytes > BILL_UPLOAD_MAX_BYTES) {
    throw new ApiError({
      failure: "invalid",
      status: 400,
      serverMessage: "File is too large (max 25 MB).",
    });
  }
  const fileType = draft.fileType || "application/octet-stream";
  const presign = await apiRequest(billPath(lineageId, "/file/presign"), {
    method: "POST",
    body: {
      file_name: draft.fileName,
      file_type: fileType,
    },
    schema: filePresignSchema,
  });
  await putPresignedObject(presign, fileType, draft.bytesBase64);
  return apiRequest(billPath(lineageId, "/file/confirm"), {
    method: "POST",
    body: {
      bill_id: presign.bill_id,
      file_name: draft.fileName,
      file_type: fileType,
    },
    schema: billSchema,
  });
}

const MOCK_KEY = "convene.mock-finance.v2";
const MOCK_BILL_VERSIONS_KEY = "convene.mock-finance-bill-versions.v1";
const now = () => new Date().toISOString();
const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const wait = () => new Promise((r) => setTimeout(r, 280));
const notFound = () => new ApiError({ failure: "not-found", status: 404 });
const invalid = (message: string) =>
  new ApiError({ failure: "invalid", status: 400, serverMessage: message });
const conflict = (message: string) =>
  new ApiError({ failure: "conflict", status: 409, serverMessage: message });

const quietPool = {
  settlement: "none" as const,
  bill_coverage: "none" as const,
  dispatched_cents: null,
  pending_dispatch_cents: null,
  receipt_total_cents: null,
};

function loadBillVersions(): Record<string, Bill[]> {
  try {
    const raw = sessionStorage.getItem(MOCK_BILL_VERSIONS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, Bill[]>;
  } catch {
    return {};
  }
}

function saveBillVersions(map: Record<string, Bill[]>) {
  sessionStorage.setItem(MOCK_BILL_VERSIONS_KEY, JSON.stringify(map));
}

function rememberBillVersion(bill: Bill) {
  const lineage = bill.lineage_id || bill.id;
  const map = loadBillVersions();
  const rows = map[lineage] ?? [];
  const next = rows.filter((b) => b.version !== bill.version);
  next.push(bill);
  map[lineage] = next.toSorted((a, b) => a.version - b.version);
  saveBillVersions(map);
}
function sessionUser(): { id: string; name: string; email: string } {
  try {
    const raw = sessionStorage.getItem("convene.mock-session");
    if (!raw) return { id: "mock-user", name: "You", email: "you@example.com" };
    const u = JSON.parse(raw) as { id: string; name?: string | null; email: string };
    return { id: u.id, name: u.name?.trim() || u.email.split("@")[0] || "You", email: u.email };
  } catch {
    return { id: "mock-user", name: "You", email: "you@example.com" };
  }
}

function sessionIsVerticalAdmin(verticalOrgId: string): boolean {
  try {
    const raw = sessionStorage.getItem("convene.mock-session");
    return !!raw && skipsVerticalReview(JSON.parse(raw) as User, verticalOrgId);
  } catch {
    return false;
  }
}

/** Stage 0 = vertical desk admin, stage 1 = finance. Vertical admins skip stage 0. */
function openReviewers(verticalOrgId: string, skipVertical: boolean): Reviewer[] {
  return [
    {
      user_id: skipVertical ? sessionUser().id : null,
      name: skipVertical ? sessionUser().name : "",
      kind: "MANDATORY",
      org_slug: slugFor(verticalOrgId),
      role_name: "admin",
      stage: 0,
      status: skipVertical ? "SKIPPED" : "PENDING",
    },
    {
      user_id: null,
      name: "",
      kind: "MANDATORY",
      org_slug: "finance",
      role_name: "admin",
      stage: 1,
      status: "PENDING",
    },
  ];
}

function openSummary(reviewers: Reviewer[], skipVertical: boolean): ReviewSummary {
  const next = reviewers
    .filter((r) => r.kind === "MANDATORY" && r.status === "PENDING")
    .toSorted((a, b) => (a.stage ?? 99) - (b.stage ?? 99))[0];
  return {
    current_stage: next?.stage ?? null,
    mandatory_done: !next,
    finance_approved: reviewers.some((r) => r.org_slug === "finance" && r.status === "APPROVED"),
    vertical_skipped: skipVertical,
  };
}

/** Approves the earliest pending mandatory stage and recomputes the summary. */
function approveNextStage(reviewers: Reviewer[], verticalSkippedFlag: boolean) {
  const current = reviewers
    .filter((r) => r.kind === "MANDATORY" && r.status === "PENDING")
    .toSorted((a, b) => (a.stage ?? 99) - (b.stage ?? 99))[0];
  const next = reviewers.map((r) =>
    r === current
      ? {
          ...r,
          status: "APPROVED" as const,
          name: r.name || sessionUser().name,
          email: r.email || sessionUser().email,
          user_id: r.user_id || sessionUser().id,
          decided_at: now(),
        }
      : r,
  );
  const summary = openSummary(next, verticalSkippedFlag);
  return { reviewers: next, summary, stage: current?.stage ?? 0, done: summary.mandatory_done };
}

function slugFor(orgId: string) {
  return (
    (Object.entries(ORG_IDS).find(([, id]) => id === orgId)?.[0] as string | undefined) ?? "hall"
  );
}

function load(): Procurement[] {
  const raw = sessionStorage.getItem(MOCK_KEY);
  if (raw) {
    try {
      return z.array(procurementSchema).parse(JSON.parse(raw));
    } catch {
      /* reseed */
    }
  }
  const seed = seedProcurements();
  sessionStorage.setItem(MOCK_KEY, JSON.stringify(seed));
  return seed;
}

function save(items: Procurement[]) {
  sessionStorage.setItem(MOCK_KEY, JSON.stringify(items));
}

function seedProcurements(): Procurement[] {
  const finance = ORG_IDS.finance;
  const hall = ORG_IDS.hall;
  const transport = ORG_IDS.transport;
  return [
    {
      id: "mock-proc-review",
      org_id: finance,
      vertical_org_id: hall,
      title: "Stage lighting for Amriteswari",
      description: "Rental of LED wash lights for keynotes, 27–29 Sep.",
      amount_cents: 48_500_00,
      ...quietPool,
      status: "IN_REVIEW",
      requested_by_user_id: "mock-requester-1",
      requested_by_name: "Hall Ops",
      created_at: ago(20),
      updated_at: ago(2),
      reviewers: [
        {
          user_id: "hall-admin",
          name: "Hall Admin",
          kind: "MANDATORY",
          org_slug: "hall",
          role_name: "admin",
          stage: 0,
          status: "APPROVED",
          decided_at: ago(10),
        },
        {
          user_id: null,
          name: "",
          kind: "MANDATORY",
          org_slug: "finance",
          role_name: "admin",
          stage: 1,
          status: "PENDING",
        },
      ],
      review_summary: {
        current_stage: 1,
        mandatory_done: false,
        finance_approved: false,
        vertical_skipped: false,
      },
      comments: [
        {
          id: "mock-c1",
          author_user_id: "mock-requester-1",
          author_name: "Hall Ops",
          body: "Vendor quote attached in email — happy to upload the bill once approved.",
          created_at: ago(18),
        },
      ],
      timeline: [
        {
          id: "mock-t1",
          kind: "CREATED",
          message: "Spend created",
          actor_user_id: "mock-requester-1",
          occurred_at: ago(20),
        },
        {
          id: "mock-t2",
          kind: "STATUS_CHANGED",
          message: "Submitted for approval",
          actor_user_id: "mock-requester-1",
          occurred_at: ago(19),
        },
        {
          id: "mock-t2b",
          kind: "REVIEW_RECORDED",
          message: "Stage 0 approved",
          actor_user_id: "hall-admin",
          occurred_at: ago(10),
        },
      ],
      bills: [],
    },
    {
      id: "mock-proc-admin",
      org_id: finance,
      vertical_org_id: ORG_IDS.pr,
      title: "Speaker badge printing",
      description: "300 lanyards + badges, printed by Friday.",
      amount_cents: 18_400_00,
      ...quietPool,
      status: "IN_REVIEW",
      requested_by_user_id: "pr-admin",
      requested_by_name: "PR Admin",
      created_at: ago(9),
      updated_at: ago(9),
      reviewers: [
        {
          user_id: "pr-admin",
          name: "PR Admin",
          kind: "MANDATORY",
          org_slug: "pr",
          role_name: "admin",
          stage: 0,
          status: "SKIPPED",
        },
        {
          user_id: null,
          name: "",
          kind: "MANDATORY",
          org_slug: "finance",
          role_name: "admin",
          stage: 1,
          status: "PENDING",
        },
      ],
      review_summary: {
        current_stage: 1,
        mandatory_done: false,
        finance_approved: false,
        vertical_skipped: true,
      },
      comments: [],
      timeline: [
        {
          id: "mock-t-admin",
          kind: "STATUS_CHANGED",
          message: "Submitted by desk admin — sent to finance",
          actor_user_id: "pr-admin",
          occurred_at: ago(9),
        },
      ],
      bills: [],
    },
    {
      id: "mock-proc-vertical-pending",
      org_id: finance,
      vertical_org_id: transport,
      title: "Airport shuttle fuel top-up",
      description: "Fuel for college cabs during arrival day.",
      amount_cents: 12_000_00,
      ...quietPool,
      status: "IN_REVIEW",
      requested_by_user_id: "mock-requester-2",
      requested_by_name: "Transport Desk",
      created_at: ago(48),
      updated_at: ago(6),
      reviewers: [
        {
          user_id: null,
          name: "",
          kind: "MANDATORY",
          org_slug: "transport",
          role_name: "admin",
          stage: 0,
          status: "PENDING",
        },
        {
          user_id: null,
          name: "",
          kind: "MANDATORY",
          org_slug: "finance",
          role_name: "admin",
          stage: 1,
          status: "PENDING",
        },
      ],
      review_summary: {
        current_stage: 0,
        mandatory_done: false,
        finance_approved: false,
        vertical_skipped: false,
      },
      comments: [],
      timeline: [],
      bills: [
        {
          id: "mock-bill-draft",
          lineage_id: "mock-bill-draft",
          version: 1,
          version_row_id: "mock-bill-draft-v1",
          procurement_id: "mock-proc-vertical-pending",
          org_id: finance,
          vertical_org_id: transport,
          file_name: "fuel-receipt.pdf",
          file_type: "application/pdf",
          amount_cents: 11_850_00,
          status: "DRAFT",
          uploaded_by_user_id: "mock-requester-2",
          created_at: ago(5),
          updated_at: ago(5),
          reviewers: [],
          review_summary: null,
          timeline: [
            {
              id: "mock-bt1",
              kind: "CREATED",
              message: "Bill uploaded",
              actor_user_id: "mock-requester-2",
              occurred_at: ago(5),
            },
          ],
        },
      ],
    },
    {
      id: "mock-proc-draft",
      org_id: finance,
      vertical_org_id: hall,
      title: "Welcome kits — notebooks",
      description: "200 branded notebooks for speakers and VIPs.",
      amount_cents: 9_800_00,
      ...quietPool,
      status: "DRAFT",
      requested_by_user_id: "mock-user",
      requested_by_name: "You",
      created_at: ago(4),
      updated_at: ago(4),
      reviewers: [],
      review_summary: null,
      comments: [],
      timeline: [
        {
          id: "mock-t3",
          kind: "CREATED",
          message: "Spend created",
          actor_user_id: "mock-user",
          occurred_at: ago(4),
        },
      ],
      bills: [],
    },
    {
      id: "mock-proc-approved",
      org_id: finance,
      vertical_org_id: ORG_IDS.food,
      title: "Coffee station restock",
      description: "Milk, cups and beans for AB3 lounge.",
      amount_cents: 6_200_00,
      ...quietPool,
      settlement: "pending_dispatch",
      bill_coverage: "partial",
      pending_dispatch_cents: 6_200_00,
      receipt_total_cents: 6_150_00,
      status: "APPROVED",
      requested_by_user_id: "mock-requester-3",
      requested_by_name: "Food Desk",
      created_at: ago(120),
      updated_at: ago(72),
      reviewers: [
        {
          user_id: "food-admin",
          name: "Food Admin",
          kind: "MANDATORY",
          org_slug: "food",
          stage: 0,
          status: "APPROVED",
          decided_at: ago(80),
        },
        {
          user_id: "finance-admin",
          name: "Finance Admin",
          kind: "MANDATORY",
          org_slug: "finance",
          stage: 1,
          status: "APPROVED",
          decided_at: ago(72),
        },
      ],
      review_summary: {
        current_stage: null,
        mandatory_done: true,
        finance_approved: true,
        vertical_skipped: false,
      },
      comments: [],
      timeline: [],
      bills: [
        {
          id: "mock-bill-approved",
          lineage_id: "mock-bill-approved",
          version: 1,
          version_row_id: "mock-bill-approved-v1",
          procurement_id: "mock-proc-approved",
          org_id: finance,
          vertical_org_id: ORG_IDS.food,
          file_name: "invoice-coffee.jpg",
          file_type: "image/jpeg",
          download_url: "https://placehold.co/600x800/png?text=Invoice",
          amount_cents: 6_150_00,
          status: "APPROVED",
          uploaded_by_user_id: "mock-requester-3",
          created_at: ago(70),
          updated_at: ago(60),
          reviewers: [],
          review_summary: {
            current_stage: null,
            mandatory_done: true,
            finance_approved: true,
            vertical_skipped: false,
          },
          timeline: [
            {
              id: "mock-bt2",
              kind: "CREATED",
              message: "Bill uploaded",
              actor_user_id: "mock-requester-3",
              occurred_at: ago(70),
            },
            {
              id: "mock-bt3",
              kind: "STATUS_CHANGED",
              message: "Status changed",
              detail: "IN_REVIEW → APPROVED",
              actor_user_id: "finance-admin",
              occurred_at: ago(60),
            },
          ],
        },
      ],
    },
  ];
}

function findBill(billId: string): { procurement: Procurement; bill: Bill; index: number } | null {
  const list = load();
  for (const procurement of list) {
    const index = procurement.bills.findIndex((b) => b.id === billId);
    if (index >= 0) return { procurement, bill: procurement.bills[index]!, index };
  }
  return null;
}

function replaceProcurement(next: Procurement) {
  const list = load();
  const idx = list.findIndex((p) => p.id === next.id);
  if (idx < 0) throw notFound();
  list[idx] = next;
  save(list);
  return next;
}

const mock = {
  async list() {
    await wait();
    return load();
  },
  async get(id: string) {
    await wait();
    const found = load().find((p) => p.id === id);
    if (!found) throw notFound();
    return found;
  },
  async create(body: {
    vertical_org_id: string;
    title: string;
    description: string;
    amount_cents: number | null;
    venue_id: string | null;
    event_id: string | null;
  }) {
    await wait();
    const user = sessionUser();
    const item: Procurement = {
      id: `mock-proc-${crypto.randomUUID().slice(0, 8)}`,
      org_id: ORG_IDS.finance,
      vertical_org_id: body.vertical_org_id,
      venue_id: body.venue_id,
      event_id: body.event_id,
      title: body.title,
      description: body.description,
      amount_cents: body.amount_cents,
      ...quietPool,
      status: "DRAFT",
      requested_by_user_id: user.id,
      requested_by_name: user.name,
      created_at: now(),
      updated_at: now(),
      reviewers: [],
      review_summary: null,
      comments: [],
      timeline: [
        {
          id: crypto.randomUUID(),
          kind: "CREATED",
          message: "Spend created",
          actor_user_id: user.id,
          occurred_at: now(),
        },
      ],
      bills: [],
    };
    save([item, ...load()]);
    return item;
  },
  async update(
    id: string,
    body: {
      title?: string;
      description?: string;
      amount_cents?: number | null;
      venue_id?: string | null;
      event_id?: string | null;
      vertical_org_id?: string;
    },
  ) {
    await wait();
    const current = load().find((p) => p.id === id);
    if (!current) throw notFound();
    if (current.status === "CANCELLED") throw invalid("A cancelled spend cannot be edited.");
    const dispatched = current.dispatched_cents ?? 0;
    const keepApproved = current.status === "APPROVED" && dispatched > 0;
    if (
      body.amount_cents != null &&
      keepApproved &&
      body.amount_cents < dispatched
    ) {
      throw invalid("Amount cannot drop below what is already dispatched.");
    }
    const backToDraft = current.status !== "DRAFT" && !keepApproved;
    return replaceProcurement({
      ...current,
      title: body.title ?? current.title,
      description: body.description ?? current.description,
      amount_cents: body.amount_cents === undefined ? current.amount_cents : body.amount_cents,
      venue_id: body.venue_id === undefined ? current.venue_id : body.venue_id,
      event_id: body.event_id === undefined ? current.event_id : body.event_id,
      vertical_org_id: body.vertical_org_id ?? current.vertical_org_id,
      status: backToDraft ? "DRAFT" : current.status,
      reviewers: backToDraft ? [] : current.reviewers,
      review_summary: backToDraft ? null : current.review_summary,
      rejection_reason: backToDraft ? null : current.rejection_reason,
      updated_at: now(),
    });
  },
  async submit(id: string, _body: unknown) {
    await wait();
    const current = load().find((p) => p.id === id);
    if (!current) throw notFound();
    if (current.status !== "DRAFT" && current.status !== "REJECTED") {
      throw invalid("Only drafts or rejected items can be submitted.");
    }
    const skip = sessionIsVerticalAdmin(current.vertical_org_id);
    const reviewers = openReviewers(current.vertical_org_id, skip);
    return replaceProcurement({
      ...current,
      status: "IN_REVIEW",
      rejection_reason: null,
      reviewers,
      review_summary: openSummary(reviewers, skip),
      updated_at: now(),
      timeline: [
        ...current.timeline,
        {
          id: crypto.randomUUID(),
          kind: "STATUS_CHANGED",
          message: skip ? "Submitted by desk admin — sent to finance" : "Submitted for approval",
          actor_user_id: sessionUser().id,
          occurred_at: now(),
        },
      ],
    });
  },
  async approve(id: string) {
    await wait();
    const current = load().find((p) => p.id === id);
    if (!current) throw notFound();
    if (current.status !== "IN_REVIEW") throw invalid("Not in review.");
    const { reviewers, summary, stage, done } = approveNextStage(
      current.reviewers,
      current.review_summary?.vertical_skipped ?? false,
    );
    return replaceProcurement({
      ...current,
      status: done ? "APPROVED" : "IN_REVIEW",
      ...(done && (current.amount_cents ?? 0) > 0
        ? {
            settlement: "pending_dispatch" as const,
            pending_dispatch_cents: current.amount_cents,
          }
        : {}),
      reviewers,
      review_summary: summary,
      updated_at: now(),
      timeline: [
        ...current.timeline,
        {
          id: crypto.randomUUID(),
          kind: "REVIEW_RECORDED",
          message: done ? "Fully approved" : `Stage ${stage} approved`,
          actor_user_id: sessionUser().id,
          occurred_at: now(),
        },
      ],
    });
  },
  async reject(id: string, body: { reason: string }) {
    await wait();
    const current = load().find((p) => p.id === id);
    if (!current) throw notFound();
    return replaceProcurement({
      ...current,
      status: "REJECTED",
      rejection_reason: body.reason,
      updated_at: now(),
      timeline: [
        ...current.timeline,
        {
          id: crypto.randomUUID(),
          kind: "STATUS_CHANGED",
          message: "Rejected",
          detail: body.reason,
          actor_user_id: sessionUser().id,
          occurred_at: now(),
        },
      ],
    });
  },
  async cancel(id: string) {
    await wait();
    const current = load().find((p) => p.id === id);
    if (!current) throw notFound();
    if (current.status === "CANCELLED") throw invalid("This spend is already cancelled.");
    return replaceProcurement({
      ...current,
      status: "CANCELLED",
      ...quietPool,
      updated_at: now(),
    });
  },
  async summary() {
    await wait();
    let pending = 0;
    let dispatched = 0;
    for (const item of load()) {
      if (item.settlement === "pending_dispatch" || item.settlement === "partially_dispatched") {
        pending += item.pending_dispatch_cents ?? item.amount_cents ?? 0;
      }
      if (item.settlement === "dispatched" || item.settlement === "partially_dispatched") {
        dispatched +=
          item.dispatched_cents ??
          (item.settlement === "dispatched" ? (item.amount_cents ?? 0) : 0);
      }
    }
    const income = 500_000;
    const dispatchedRupees = Math.floor(dispatched / 100);
    return {
      income_rupees: income,
      available_rupees: income - dispatchedRupees,
      pending_dispatch_rupees: Math.floor(pending / 100),
      dispatched_rupees: dispatchedRupees,
    };
  },
  async dispatch(id: string, amountCents: number) {
    await wait();
    const current = load().find((p) => p.id === id);
    if (!current) throw notFound();
    const amount = current.amount_cents ?? 0;
    if (current.status !== "APPROVED" || amount <= 0)
      throw invalid("Only an approved spend with an amount can be dispatched.");
    const marked = current.dispatched_cents ?? 0;
    const left = amount - marked;
    if (current.settlement === "dispatched" || marked >= amount)
      throw conflict("This spend is already dispatched.");
    if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > left)
      throw conflict("That's more than what is left.");
    const next = marked + amountCents;
    const user = sessionUser();
    const who = `${user.name || "Someone"} (${user.email})`;
    const rupees = Math.floor(amountCents / 100);
    return replaceProcurement({
      ...current,
      dispatched_cents: next,
      pending_dispatch_cents: amount - next,
      settlement: next >= amount ? "dispatched" : "partially_dispatched",
      updated_at: now(),
      timeline: [
        ...current.timeline,
        {
          id: crypto.randomUUID(),
          kind: "DISPATCHED",
          message: `${who} marked ₹${rupees} dispatched`,
          detail: `amount_cents=${amountCents}`,
          actor_user_id: user.id,
          actor_name: user.name,
          actor_email: user.email,
          occurred_at: now(),
        },
      ],
    });
  },
  async undispatch(id: string, amountCents: number) {
    await wait();
    const current = load().find((p) => p.id === id);
    if (!current) throw notFound();
    const marked = current.dispatched_cents ?? 0;
    if (marked <= 0) throw invalid("Nothing is marked dispatched.");
    if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > marked)
      throw conflict("That's more than what is dispatched.");
    const next = marked - amountCents;
    const user = sessionUser();
    const who = `${user.name || "Someone"} (${user.email})`;
    const amount = current.amount_cents ?? 0;
    const receiptsHoldIt = current.bill_coverage === "full";
    const cleared = next === 0;
    const settlement =
      receiptsHoldIt || next >= amount
        ? "dispatched"
        : next > 0
          ? "partially_dispatched"
          : "pending_dispatch";
    return replaceProcurement({
      ...current,
      dispatched_cents: cleared ? null : next,
      pending_dispatch_cents:
        settlement === "partially_dispatched" ? amount - next : settlement === "dispatched" ? 0 : amount,
      settlement,
      updated_at: now(),
      timeline: [
        ...current.timeline,
        {
          id: crypto.randomUUID(),
          kind: "UNDISPATCHED",
          message:
            next === 0
              ? `${who} cleared the dispatch of ₹${Math.floor(amountCents / 100)}`
              : `${who} cleared ₹${Math.floor(amountCents / 100)} of the dispatch. ₹${Math.floor(next / 100)} stays dispatched`,
          detail: `amount_cents=${amountCents}`,
          actor_user_id: user.id,
          actor_name: user.name,
          actor_email: user.email,
          occurred_at: now(),
        },
      ],
    });
  },
  async addComment(id: string, body: { body: string }): Promise<Comment> {
    await wait();
    const current = load().find((p) => p.id === id);
    if (!current) throw notFound();
    const comment: Comment = {
      id: crypto.randomUUID(),
      author_user_id: sessionUser().id,
      author_name: sessionUser().name,
      author_email: sessionUser().email,
      body: body.body,
      created_at: now(),
    };
    replaceProcurement({
      ...current,
      comments: [...current.comments, comment],
      updated_at: now(),
    });
    return comment;
  },
  async listComments(id: string) {
    await wait();
    return (await this.get(id)).comments;
  },
  async listTimeline(id: string): Promise<TimelineEvent[]> {
    await wait();
    return (await this.get(id)).timeline;
  },
  async listBills(procurementId: string) {
    await wait();
    return (await this.get(procurementId)).bills;
  },
  async getBill(billId: string) {
    await wait();
    const found = findBill(billId);
    if (!found) throw notFound();
    return found.bill;
  },
  async listBillTimeline(billId: string) {
    await wait();
    const found = findBill(billId);
    if (!found) throw notFound();
    return found.bill.timeline ?? [];
  },
  async updateBill(billId: string, body: { amount_cents: number }) {
    await wait();
    const found = findBill(billId);
    if (!found) throw notFound();
    const { procurement, bill } = found;
    const fromStatus = bill.status;
    const reopens = fromStatus !== "DRAFT";
    const actor = sessionUser();
    const billEvents: TimelineEvent[] = [
      ...(reopens
        ? [
            {
              id: crypto.randomUUID(),
              kind: "STATUS_CHANGED",
              message: "Status changed",
              detail: `${fromStatus} → DRAFT`,
              actor_user_id: actor.id,
              actor_name: actor.name,
              actor_email: actor.email,
              occurred_at: now(),
            },
          ]
        : []),
      {
        id: crypto.randomUUID(),
        kind: "EDITED",
        message: "Bill edited",
        actor_user_id: actor.id,
        actor_name: actor.name,
        actor_email: actor.email,
        occurred_at: now(),
      },
    ];
    const next: Bill = {
      ...bill,
      amount_cents: body.amount_cents,
      status: "DRAFT",
      rejection_reason: null,
      updated_at: now(),
      reviewers: reopens ? [] : bill.reviewers,
      review_summary: reopens ? null : bill.review_summary,
      timeline: [...billEvents, ...(bill.timeline ?? [])],
    };
    replaceProcurement({
      ...procurement,
      bills: procurement.bills.map((b) => (b.id === billId ? next : b)),
      updated_at: now(),
      timeline: [
        ...procurement.timeline,
        {
          id: crypto.randomUUID(),
          kind: "BILL_EDITED",
          message: "Bill edited",
          actor_user_id: actor.id,
          occurred_at: now(),
        },
      ],
    });
    return next;
  },
  async uploadBill(procurementId: string, draft: BillUploadDraft) {
    await wait();
    const current = load().find((p) => p.id === procurementId);
    if (!current) throw notFound();
    const actor = sessionUser();
    const lineageId = `mock-bill-${crypto.randomUUID().slice(0, 8)}`;
    const bill: Bill = {
      id: lineageId,
      lineage_id: lineageId,
      version: 1,
      version_row_id: `${lineageId}-v1`,
      procurement_id: procurementId,
      org_id: ORG_IDS.finance,
      vertical_org_id: current.vertical_org_id,
      file_name: draft.fileName,
      file_type: draft.fileType,
      size_bytes: draft.sizeBytes,
      amount_cents: draft.amountCents,
      status: "DRAFT",
      uploaded_by_user_id: actor.id,
      created_at: now(),
      updated_at: now(),
      reviewers: [],
      review_summary: null,
      timeline: [
        {
          id: crypto.randomUUID(),
          kind: "CREATED",
          message: "Bill uploaded",
          actor_user_id: actor.id,
          actor_name: actor.name,
          actor_email: actor.email,
          occurred_at: now(),
        },
      ],
    };
    rememberBillVersion(bill);
    replaceProcurement({
      ...current,
      bills: [bill, ...current.bills],
      updated_at: now(),
      timeline: [
        ...current.timeline,
        {
          id: crypto.randomUUID(),
          kind: "BILL_ADDED",
          message: `Bill uploaded: ${draft.fileName}`,
          actor_user_id: actor.id,
          occurred_at: now(),
        },
      ],
    });
    return bill;
  },
  async listBillVersions(lineageId: string) {
    await wait();
    const found = findBill(lineageId);
    if (!found) throw notFound();
    const map = loadBillVersions();
    const rows = map[lineageId];
    if (rows?.length) return rows.toSorted((a, b) => b.version - a.version);
    rememberBillVersion(found.bill);
    return [found.bill];
  },
  async getBillVersion(lineageId: string, version: number) {
    await wait();
    const versions = await this.listBillVersions(lineageId);
    const found = versions.find((b) => b.version === version);
    if (!found) throw notFound();
    return found;
  },
  async replaceBillFile(lineageId: string, draft: BillFileReplaceDraft) {
    await wait();
    const found = findBill(lineageId);
    if (!found) throw notFound();
    if (found.bill.status === "CANCELLED") throw invalid("cannot replace file on cancelled bill");
    const actor = sessionUser();
    const fromStatus = found.bill.status;
    const reopens = fromStatus !== "DRAFT";
    const nextVersion = (found.bill.version ?? 1) + 1;
    const billEvents: TimelineEvent[] = [
      ...(reopens
        ? [
            {
              id: crypto.randomUUID(),
              kind: "STATUS_CHANGED",
              message: "Status changed",
              detail: `${fromStatus} → DRAFT`,
              actor_user_id: actor.id,
              actor_name: actor.name,
              actor_email: actor.email,
              occurred_at: now(),
            },
          ]
        : []),
      {
        id: crypto.randomUUID(),
        kind: "VERSION_UPLOADED",
        message: "Bill file replaced",
        detail: draft.fileName,
        actor_user_id: actor.id,
        actor_name: actor.name,
        actor_email: actor.email,
        occurred_at: now(),
      },
    ];
    // Keep prior head snapshot in history with its old status.
    rememberBillVersion(found.bill);
    const next: Bill = {
      ...found.bill,
      version: nextVersion,
      version_row_id: `${lineageId}-v${nextVersion}`,
      file_name: draft.fileName,
      file_type: draft.fileType,
      size_bytes: draft.sizeBytes,
      download_url: draft.fileType.startsWith("image/")
        ? "https://placehold.co/600x800/png?text=v" + nextVersion
        : null,
      status: "DRAFT",
      rejection_reason: null,
      updated_at: now(),
      reviewers: reopens ? [] : found.bill.reviewers,
      review_summary: reopens ? null : found.bill.review_summary,
      timeline: [...billEvents, ...(found.bill.timeline ?? [])],
    };
    rememberBillVersion(next);
    replaceProcurement({
      ...found.procurement,
      bills: found.procurement.bills.map((b) => (b.id === lineageId ? next : b)),
      updated_at: now(),
      timeline: [
        ...found.procurement.timeline,
        {
          id: crypto.randomUUID(),
          kind: "BILL_EDITED",
          message: "Bill file replaced",
          actor_user_id: actor.id,
          occurred_at: now(),
        },
      ],
    });
    return next;
  },
  async submitBill(billId: string, _body: unknown) {
    await wait();
    const found = findBill(billId);
    if (!found) throw notFound();
    if (found.bill.status !== "DRAFT" && found.bill.status !== "REJECTED") {
      throw invalid("Only draft bills can be submitted.");
    }
    const skip = sessionIsVerticalAdmin(found.procurement.vertical_org_id);
    const reviewers = openReviewers(found.procurement.vertical_org_id, skip);
    const actor = sessionUser();
    const bill: Bill = {
      ...found.bill,
      status: "IN_REVIEW",
      rejection_reason: null,
      reviewers,
      review_summary: openSummary(reviewers, skip),
      updated_at: now(),
      timeline: [
        {
          id: crypto.randomUUID(),
          kind: "STATUS_CHANGED",
          message: "Status changed",
          detail: `${found.bill.status} → IN_REVIEW`,
          actor_user_id: actor.id,
          actor_name: actor.name,
          actor_email: actor.email,
          occurred_at: now(),
        },
        ...(found.bill.timeline ?? []),
      ],
    };
    const bills = [...found.procurement.bills];
    bills[found.index] = bill;
    replaceProcurement({ ...found.procurement, bills, updated_at: now() });
    return bill;
  },
  async approveBill(billId: string) {
    await wait();
    const found = findBill(billId);
    if (!found) throw notFound();
    const { reviewers, summary, done } = approveNextStage(
      found.bill.reviewers,
      found.bill.review_summary?.vertical_skipped ?? false,
    );
    const bill: Bill = {
      ...found.bill,
      status: done ? "APPROVED" : "IN_REVIEW",
      reviewers,
      review_summary: summary,
      updated_at: now(),
    };
    const bills = [...found.procurement.bills];
    bills[found.index] = bill;
    replaceProcurement({ ...found.procurement, bills, updated_at: now() });
    return bill;
  },
  async rejectBill(billId: string, body: { reason: string }) {
    await wait();
    const found = findBill(billId);
    if (!found) throw notFound();
    const bill: Bill = {
      ...found.bill,
      status: "REJECTED",
      rejection_reason: body.reason,
      updated_at: now(),
    };
    const bills = [...found.procurement.bills];
    bills[found.index] = bill;
    replaceProcurement({ ...found.procurement, bills, updated_at: now() });
    return bill;
  },
  async deleteBill(billId: string) {
    await wait();
    const found = findBill(billId);
    if (!found) throw notFound();
    if (found.bill.status !== "DRAFT") throw invalid("Only draft bills can be deleted.");
    const bills = found.procurement.bills.filter((b) => b.id !== billId);
    replaceProcurement({ ...found.procurement, bills, updated_at: now() });
    const map = loadBillVersions();
    delete map[billId];
    saveBillVersions(map);
  },
};
