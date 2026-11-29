import { ApiError, apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  type AiAction,
  type AiActionStatus,
  type AgentUploadDownload,
  agentUploadDownloadSchema,
  aiActionSchema,
  type ApproveAiActionResult,
  approveAiActionResponseSchema,
  listAiActionsSchema,
} from "@/lib/ai-actions/types";

export interface ListAiActionsParams {
  status?: AiActionStatus;
  tool_name?: string;
  mine?: boolean;
  limit?: number;
  offset?: number;
  signal?: AbortSignal;
}

export async function listAiActions(params: ListAiActionsParams = {}): Promise<AiAction[]> {
  if (USE_MOCK_API) return mockListAiActions(params);
  const query: Record<string, string | number | boolean> = {};
  if (params.status) query.status = params.status;
  if (params.tool_name) query.tool_name = params.tool_name;
  if (params.mine !== undefined) query.mine = params.mine;
  if (params.limit !== undefined) query.limit = params.limit;
  if (params.offset !== undefined) query.offset = params.offset;

  const data = await apiRequest("/aiaction", {
    params: query,
    schema: listAiActionsSchema,
    signal: params.signal,
  });
  return data.actions;
}

export async function getAiAction(id: string, signal?: AbortSignal): Promise<AiAction> {
  if (USE_MOCK_API) return mockGetAiAction(id);
  return apiRequest(`/aiaction/${encodeURIComponent(id)}`, {
    schema: aiActionSchema,
    signal,
  });
}

export async function approveAiAction(id: string, note?: string): Promise<ApproveAiActionResult> {
  if (USE_MOCK_API) return mockApproveAiAction(id, note);
  const trimmed = note?.trim();
  return apiRequest(`/aiaction/${encodeURIComponent(id)}/approve`, {
    method: "POST",
    body: trimmed ? { note: trimmed } : {},
    schema: approveAiActionResponseSchema,
  });
}

export async function rejectAiAction(id: string, note?: string): Promise<AiAction> {
  if (USE_MOCK_API) return mockRejectAiAction(id, note);
  const trimmed = note?.trim();
  return apiRequest(`/aiaction/${encodeURIComponent(id)}/reject`, {
    method: "POST",
    body: trimmed ? { note: trimmed } : {},
    schema: aiActionSchema,
  });
}

export async function cancelAiAction(id: string): Promise<AiAction> {
  if (USE_MOCK_API) return mockCancelAiAction(id);
  return apiRequest(`/aiaction/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
    body: {},
    schema: aiActionSchema,
  });
}

export async function getAgentUpload(id: string, signal?: AbortSignal): Promise<AgentUploadDownload> {
  if (USE_MOCK_API) {
    throw new ApiError({ failure: "not-found", status: 404 });
  }
  return apiRequest(`/aiaction/uploads/${encodeURIComponent(id)}`, {
    schema: agentUploadDownloadSchema,
    signal,
  });
}

// ---------------------------------------------------------------------------
// Mock store (VITE_USE_MOCK_API=true)
// ---------------------------------------------------------------------------

const MOCK_NOW = Date.now();

const mockActions: AiAction[] = [
  {
    id: "0198c2d1-0000-7000-8000-0000000000dd",
    tool_name: "create_venue",
    http_method: "POST",
    request_path: "/venue",
    request_query: {},
    request_body: {
      org_id: "0198c2d1-0000-7000-8000-000000000001",
      name: "AB3",
    },
    body_sha256: "a1b2c3d4e5f60718293a4b5c6d7e8f901234567890abcdef1234567890abcd",
    destructive: false,
    summary: "Create venue AB3, owned by Hall, visible on the Hub. No description.",
    context_link: "/agent",
    status: "PENDING",
    approval_url: "/ai-actions/0198c2d1-0000-7000-8000-0000000000dd",
    proposer_user_id: "mock-self",
    proposer_email: "admin@example.com",
    proposer_name: "Admin",
    expires_at: new Date(MOCK_NOW + 12 * 60_000).toISOString(),
    created_at: new Date(MOCK_NOW - 30_000).toISOString(),
  },
  {
    id: "0198c2d1-0000-7000-8000-0000000000aa",
    tool_name: "create_status_update",
    http_method: "POST",
    request_path: "/statusupdate",
    request_query: {},
    request_body: {
      org_id: "0198c2d1-0000-7000-8000-000000000001",
      target_type: "VENUE",
      target_id: "0198c2d1-0000-7000-8000-000000000010",
      message: "AV check complete for Gokula Krishna Hall",
    },
    body_sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    destructive: false,
    summary: "Post AV check complete status update for Gokula Krishna Hall",
    context_link: "/agent",
    status: "PENDING",
    approval_url: "/ai-actions/0198c2d1-0000-7000-8000-0000000000aa",
    proposer_user_id: "mock-self",
    proposer_email: "admin@example.com",
    proposer_name: "Admin",
    expires_at: new Date(MOCK_NOW + 14 * 60_000).toISOString(),
    created_at: new Date(MOCK_NOW - 60_000).toISOString(),
  },
  {
    id: "0198c2d1-0000-7000-8000-0000000000bb",
    tool_name: "dispatch_procurement",
    http_method: "POST",
    request_path: "/procurement/mock-proc-approved/dispatch",
    request_query: {},
    request_body: {
      amount_cents: 620000,
      note: "UPI transfer completed to vendor",
    },
    body_sha256: "7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069",
    destructive: true,
    summary: "Dispatch ₹6,200.00 for Coffee station restock",
    context_link: "https://aistudio.google.com/app/prompts/123",
    status: "PENDING",
    approval_url: "/ai-actions/0198c2d1-0000-7000-8000-0000000000bb",
    proposer_user_id: "mock-self",
    proposer_email: "admin@example.com",
    proposer_name: "Admin",
    expires_at: new Date(MOCK_NOW + 11 * 60_000).toISOString(),
    created_at: new Date(MOCK_NOW - 4 * 60_000).toISOString(),
  },
  {
    id: "0198c2d1-0000-7000-8000-0000000000cc",
    tool_name: "update_venue",
    http_method: "PATCH",
    request_path: "/venue/0198c2d1-0000-7000-8000-000000000010",
    request_query: {},
    request_body: {
      capacity: 450,
    },
    body_sha256: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    destructive: false,
    summary: "Update Gokula Krishna Hall seating capacity to 450",
    context_link: "/agent",
    status: "EXECUTED",
    approval_url: "/ai-actions/0198c2d1-0000-7000-8000-0000000000cc",
    proposer_user_id: "mock-other-1",
    proposer_email: "hall.admin@example.com",
    proposer_name: "Hall Admin",
    decided_by_email: "hall.admin@example.com",
    decided_by_name: "Hall Admin",
    decision_note: "Confirmed with venue coordinator",
    decided_at: new Date(MOCK_NOW - 35 * 60_000).toISOString(),
    executed_status_code: 200,
    executed_response_body: JSON.stringify({ data: { id: "0198c2d1-0000-7000-8000-000000000010", capacity: 450 }, error: null }),
    executed_at: new Date(MOCK_NOW - 35 * 60_000).toISOString(),
    expires_at: new Date(MOCK_NOW - 20 * 60_000).toISOString(),
    created_at: new Date(MOCK_NOW - 36 * 60_000).toISOString(),
  },
];

function readMockUserId(): string {
  try {
    const raw = sessionStorage.getItem("convene.mock-session");
    if (raw) {
      const parsed = JSON.parse(raw) as { id?: string };
      if (parsed.id) return parsed.id;
    }
  } catch {
    // ignore
  }
  return "mock-self";
}

function hydrateMock(action: AiAction): AiAction {
  const selfId = readMockUserId();
  if (action.proposer_user_id === "mock-self") {
    return { ...action, proposer_user_id: selfId };
  }
  return action;
}

function mockListAiActions(params: ListAiActionsParams): AiAction[] {
  const selfId = readMockUserId();
  return mockActions
    .map(hydrateMock)
    .filter((action) => {
      if (params.status && action.status !== params.status) return false;
      if (params.tool_name && action.tool_name !== params.tool_name) return false;
      if (params.mine && action.proposer_user_id !== selfId) return false;
      return true;
    });
}

function mockGetAiAction(id: string): AiAction {
  const found = mockActions.find((item) => item.id === id);
  if (!found) throw new ApiError({ failure: "not-found", status: 404 });
  return hydrateMock(found);
}

function mockApproveAiAction(id: string, note?: string): ApproveAiActionResult {
  const found = mockActions.find((item) => item.id === id);
  if (!found) throw new ApiError({ failure: "not-found", status: 404 });
  if (found.status !== "PENDING") {
    throw new ApiError({ failure: "conflict", status: 409, serverMessage: "This action was already decided." });
  }
  const now = new Date().toISOString();
  const body = { data: { ok: true, id: found.id }, error: null };
  found.status = "EXECUTED";
  found.decision_note = note?.trim() || null;
  found.decided_by_name = "Admin";
  found.decided_by_email = "admin@example.com";
  found.decided_at = now;
  found.executed_status_code = 200;
  found.executed_response_body = JSON.stringify(body);
  found.executed_at = now;
  return {
    action: hydrateMock(found),
    downstream_status: 200,
    downstream_body: body,
  };
}

function mockRejectAiAction(id: string, note?: string): AiAction {
  const found = mockActions.find((item) => item.id === id);
  if (!found) throw new ApiError({ failure: "not-found", status: 404 });
  if (found.status !== "PENDING") {
    throw new ApiError({ failure: "conflict", status: 409, serverMessage: "This action was already decided." });
  }
  found.status = "REJECTED";
  found.decision_note = note?.trim() || null;
  found.decided_by_name = "Admin";
  found.decided_by_email = "admin@example.com";
  found.decided_at = new Date().toISOString();
  return hydrateMock(found);
}

function mockCancelAiAction(id: string): AiAction {
  const found = mockActions.find((item) => item.id === id);
  if (!found) throw new ApiError({ failure: "not-found", status: 404 });
  if (found.status !== "PENDING") {
    throw new ApiError({ failure: "conflict", status: 409, serverMessage: "This action was already decided." });
  }
  found.status = "CANCELLED";
  found.decided_at = new Date().toISOString();
  return hydrateMock(found);
}
