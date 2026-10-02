import { describe, expect, it } from "vitest";
import {
  findGlobalApproval,
  globalApprovalBanner,
  isGlobalApprovalReason,
} from "@/lib/approval-labels";

describe("approval-labels", () => {
  it("detects global approval reasons from the engine", () => {
    expect(isGlobalApprovalReason("Global approval by platform administrator")).toBe(true);
    expect(isGlobalApprovalReason("Global approval — stage skipped by general administrator")).toBe(
      true,
    );
    expect(isGlobalApprovalReason("Looks good")).toBe(false);
  });

  it("finds the approving actor and builds a banner", () => {
    const hit = findGlobalApproval(
      [
        {
          status: "APPROVED",
          reason: "Global approval by platform administrator",
          name: "Ada",
          email: "ada@example.com",
          decided_at: "2026-01-01T00:00:00Z",
        },
        {
          status: "SKIPPED",
          reason: "Global approval — stage skipped by platform administrator",
          name: "",
          email: null,
        },
      ],
      (p) => p.name?.trim() || p.email?.trim() || "Someone",
    );

    expect(hit?.kind).toBe("platform");
    expect(hit?.actor).toBe("Ada");
    expect(globalApprovalBanner(hit!)).toBe(
      "Global approval by Ada — remaining stages skipped",
    );
  });

  it("falls back from skipped stages when the approve row has no name", () => {
    const hit = findGlobalApproval(
      [
        {
          status: "SKIPPED",
          reason: "Global approval — stage skipped by general administrator",
          name: "Bea",
          email: "bea@example.com",
        },
      ],
      (p) => p.name?.trim() || p.email?.trim() || "Someone",
    );
    expect(hit?.kind).toBe("general");
    expect(hit?.actor).toBe("Bea");
  });
});
