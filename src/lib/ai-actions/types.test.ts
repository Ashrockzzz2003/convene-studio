import { describe, expect, it } from "vitest";
import {
  aiActionSchema,
  classifyContextLink,
  effectiveActionStatus,
  formatCountdown,
  formatToolLabel,
  parseResponseBody,
} from "@/lib/ai-actions/types";

describe("ai-actions types and helpers", () => {
  it("parses a backend ActionDTO payload cleanly", () => {
    const parsed = aiActionSchema.parse({
      id: "0198c2d1-0000-7000-8000-0000000000aa",
      tool_name: "create_status_update",
      http_method: "POST",
      request_path: "/statusupdate",
      request_query: {},
      request_body: { message: "AV check complete" },
      body_sha256: "abc",
      destructive: false,
      summary: "Post AV check complete status update for Main Hall",
      context_link: "https://aistudio.google.com/app/prompts/123",
      status: "PENDING",
      approval_url: "/ai-actions/0198c2d1-0000-7000-8000-0000000000aa",
      proposer_user_id: "user-1",
      proposer_email: "hall.admin@example.com",
      proposer_name: "Hall Admin",
      expires_at: "2026-11-28T15:15:00Z",
      created_at: "2026-11-28T15:00:00Z",
    });

    expect(parsed.status).toBe("PENDING");
    expect(parsed.destructive).toBe(false);
    expect(parsed.request_query).toEqual({});
  });

  it("derives EXPIRED when a pending action passes expires_at", () => {
    const now = Date.parse("2026-11-28T15:20:00Z");
    expect(effectiveActionStatus({ status: "PENDING", expires_at: "2026-11-28T15:15:00Z" }, now)).toBe("EXPIRED");
    expect(effectiveActionStatus({ status: "PENDING", expires_at: "2026-11-28T15:25:00Z" }, now)).toBe("PENDING");
    expect(effectiveActionStatus({ status: "EXECUTED", expires_at: "2026-11-28T15:15:00Z" }, now)).toBe("EXECUTED");
  });

  it("formats countdown and tool labels", () => {
    const now = Date.parse("2026-11-28T15:00:00Z");
    expect(formatCountdown("2026-11-28T15:14:05Z", now)).toBe("14m 05s");
    expect(formatCountdown("2026-11-28T15:00:42Z", now)).toBe("42s");
    expect(formatCountdown("2026-11-28T14:59:59Z", now)).toBe("Expired");
    expect(formatToolLabel("create_status_update")).toBe("Create status update");
    expect(formatToolLabel("dispatch_procurement")).toBe("Dispatch procurement");
  });

  it("classifies context links safely", () => {
    expect(classifyContextLink("/agent/abc-123")).toEqual({ kind: "internal", href: "/agent/abc-123" });
    expect(classifyContextLink("https://aistudio.google.com/app/prompts/123")).toEqual({
      kind: "external",
      href: "https://aistudio.google.com/app/prompts/123",
    });
    expect(classifyContextLink("javascript:alert(1)")).toBeNull();
    expect(classifyContextLink("//evil.example")).toBeNull();
    expect(classifyContextLink("")).toBeNull();
  });

  it("parses JSON and plain-text response bodies", () => {
    expect(parseResponseBody('{"ok":true}')).toEqual({ parsed: { ok: true }, isJson: true });
    expect(parseResponseBody("plain error")).toEqual({ parsed: "plain error", isJson: false });
    expect(parseResponseBody("")).toBeNull();
  });
});
