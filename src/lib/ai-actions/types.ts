import { z } from "zod";

export const aiActionStatusSchema = z.enum([
  "PENDING",
  "EXECUTING",
  "EXECUTED",
  "FAILED",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
]);

export type AiActionStatus = z.infer<typeof aiActionStatusSchema>;

export const aiActionSchema = z.object({
  id: z.string(),
  tool_name: z.string(),
  http_method: z.string(),
  request_path: z.string(),
  request_query: z
    .record(z.string(), z.unknown())
    .nullish()
    .transform((value) => value ?? {}),
  request_body: z.unknown().optional(),
  body_sha256: z.string().nullish(),
  destructive: z.boolean().default(false),
  summary: z.string(),
  context_link: z.string().nullish(),
  status: aiActionStatusSchema,
  approval_url: z.string().nullish(),
  proposer_user_id: z.string(),
  proposer_email: z.string().nullish(),
  proposer_name: z.string().nullish(),
  decided_by_user_id: z.string().nullish(),
  decided_by_email: z.string().nullish(),
  decided_by_name: z.string().nullish(),
  decision_note: z.string().nullish(),
  decided_at: z.string().nullish(),
  executed_status_code: z.number().int().nullish(),
  executed_response_body: z.string().nullish(),
  executed_at: z.string().nullish(),
  expires_at: z.string(),
  created_at: z.string(),
});

export type AiAction = z.infer<typeof aiActionSchema>;

export const listAiActionsSchema = z.object({
  actions: z
    .array(aiActionSchema)
    .nullish()
    .transform((value) => value ?? []),
});

export const approveAiActionResponseSchema = z.object({
  action: aiActionSchema,
  downstream_status: z.number().int().optional(),
  downstream_body: z.unknown().optional(),
});

export type ApproveAiActionResult = z.infer<typeof approveAiActionResponseSchema>;

export const agentUploadSchema = z.object({
  id: z.string(),
  original_name: z.string(),
  content_type: z.string(),
  size_bytes: z.number(),
  download_url: z.string().optional(),
  expires_at: z.string().optional(),
  created_at: z.string().optional(),
});

export const agentUploadDownloadSchema = agentUploadSchema.extend({
  download_url: z.string(),
  expires_at: z.string(),
});

export type AgentUploadDownload = z.infer<typeof agentUploadDownloadSchema>;

export function isActionExpired(action: Pick<AiAction, "status" | "expires_at">, nowMs = Date.now()): boolean {
  if (action.status === "EXPIRED") return true;
  if (action.status !== "PENDING") return false;
  const expiresAt = Date.parse(action.expires_at);
  return Number.isFinite(expiresAt) && expiresAt <= nowMs;
}

export function effectiveActionStatus(
  action: Pick<AiAction, "status" | "expires_at">,
  nowMs = Date.now(),
): AiActionStatus {
  if (action.status === "PENDING" && isActionExpired(action, nowMs)) return "EXPIRED";
  return action.status;
}

export function formatToolLabel(toolName: string): string {
  const words = toolName
    .split(/[_\-\s]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const [first, ...rest] = words;
  if (!first) return toolName;
  return `${first.charAt(0).toUpperCase()}${first.slice(1).toLowerCase()}${
    rest.length > 0 ? ` ${rest.map((w) => w.toLowerCase()).join(" ")}` : ""
  }`;
}

export function formatCountdown(expiresAt: string, nowMs = Date.now()): string {
  const target = Date.parse(expiresAt);
  if (!Number.isFinite(target)) return "";
  const remainingSec = Math.floor((target - nowMs) / 1000);
  if (remainingSec <= 0) return "Expired";
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, "0")}s`;
  return `${secs}s`;
}

export function parseResponseBody(raw: string | null | undefined): { parsed: unknown; isJson: boolean } | null {
  if (!raw || !raw.trim()) return null;
  try {
    return { parsed: JSON.parse(raw), isJson: true };
  } catch {
    return { parsed: raw, isJson: false };
  }
}

export function formatJsonBlock(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

/** Validates a context_link so only relative in-app paths or http(s) URLs are rendered as clickable links. */
export function classifyContextLink(raw: string | null | undefined): { kind: "internal" | "external"; href: string } | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) {
    return { kind: "internal", href: trimmed };
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol === "https:" || url.protocol === "http:") {
      return { kind: "external", href: url.toString() };
    }
  } catch {
    return null;
  }
  return null;
}

export function aiActionStatusLabel(status: AiActionStatus): string {
  switch (status) {
    case "PENDING":
      return "Pending approval";
    case "EXECUTING":
      return "Executing";
    case "EXECUTED":
      return "Executed";
    case "FAILED":
      return "Failed";
    case "REJECTED":
      return "Rejected";
    case "EXPIRED":
      return "Expired";
    case "CANCELLED":
      return "Cancelled";
  }
}
