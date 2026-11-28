import { describe, expect, it } from "vitest";
import {
  canActOnFinanceReview,
  canEditProcurement,
  canProcurementWrite,
  canReadFinancePool,
  canRejectFinance,
  needsFinance,
  ORG_IDS,
  skipsVerticalReview,
} from "@/lib/access";
import {
  approvalSteps,
  buildActivityFeed,
  currentStep,
  financeFailureMessage,
  formatAmount,
  formatAmountCompact,
  groupByStatus,
  listPoolTotals,
  parseRupees,
  personLabel,
  SPEND_VERTICALS,
  stageName,
  coverageDetail,
  coveragePhrase,
  settlementDetail,
  settlementLabel,
  statusLabel,
  sumCents,
  verticalSkipped,
} from "@/lib/finance/sections";
import { ApiError } from "@/lib/api/client";
import type { Reviewer } from "@/lib/finance/types";
import type { User } from "@/lib/auth/types";

function user(overrides: Partial<User> = {}): User {
  return {
    id: "u1",
    email: "u@example.com",
    name: null,
    is_platform_administrator: false,
    is_general_admin: false,
    memberships: [],
    ...overrides,
  };
}

describe("finance sections", () => {
  it("lets a spend be charged to Registrations or Finance", () => {
    expect(SPEND_VERTICALS).toEqual(
      expect.arrayContaining(["registration", "finance", "hall", "pr"]),
    );
    expect(SPEND_VERTICALS).not.toContain("design");
  });

  it("sums and compacts amounts for tiles", () => {
    expect(
      sumCents([{ amount_cents: 4_850_000 }, { amount_cents: null }, { amount_cents: 1_200_000 }]),
    ).toBe(6_050_000);
    expect(formatAmountCompact(null)).toBe("—");
    expect(formatAmountCompact(6_050_000)).toMatch(/60\.5/);
  });

  it("reads settlement and receipt coverage as separate labels", () => {
    expect(settlementLabel("pending_dispatch")).toBe("To dispatch");
    expect(settlementLabel("partially_dispatched")).toBe("Partly dispatched");
    expect(settlementLabel("dispatched")).toBe("Dispatched");
    expect(settlementLabel("none")).toBeNull();
    expect(settlementDetail({ settlement: "pending_dispatch" })).toMatch(/Mark it dispatched/);
    expect(
      settlementDetail({
        settlement: "partially_dispatched",
        dispatched_cents: 10_000_00,
        pending_dispatch_cents: 2_500_00,
      }),
    ).toMatch(/still to go/);
    expect(coveragePhrase({ settlement: "pending_dispatch", bill_coverage: "none" })).toBe(
      "No bills",
    );
    expect(coveragePhrase({ settlement: "pending_dispatch", bill_coverage: "partial" })).toBe(
      "Bills short",
    );
    expect(coveragePhrase({ settlement: "dispatched", bill_coverage: "over" })).toBe("Bills over");
    expect(coveragePhrase({ settlement: "none", bill_coverage: "none" })).toBeNull();
    expect(
      coverageDetail({
        settlement: "pending_dispatch",
        bill_coverage: "partial",
        receipt_total_cents: 4_000_00,
      }),
    ).toMatch(/cover/);
    expect(coverageDetail({ settlement: "dispatched", bill_coverage: "full" })).toMatch(/match/);
    expect(
      financeFailureMessage(
        new ApiError({ failure: "unavailable", status: 503 }),
        "Couldn't approve",
      ),
    ).toMatch(/synced/i);
    expect(
      financeFailureMessage(
        new ApiError({
          failure: "conflict",
          status: 409,
          serverMessage: "new amount is below dispatched amount",
        }),
        "Couldn't approve",
      ),
    ).toBe("new amount is below dispatched amount");
    expect(financeFailureMessage(null, "Couldn't approve")).toBeNull();
    expect(
      listPoolTotals([
        {
          settlement: "pending_dispatch",
          amount_cents: 1_250_00,
          pending_dispatch_cents: 1_250_00,
        },
        {
          settlement: "partially_dispatched",
          amount_cents: 1_500_00,
          dispatched_cents: 1_000_00,
          pending_dispatch_cents: 500_00,
        },
        { settlement: "dispatched", amount_cents: 420_00, dispatched_cents: null },
        { settlement: "none", amount_cents: 10_00 },
      ]),
    ).toEqual({ pendingCents: 1_750_00, dispatchedCents: 1_420_00 });
  });

  it("formats and parses INR amounts", () => {
    expect(formatAmount(12_500_00)).toMatch(/12,500/);
    expect(parseRupees("1,250.50")).toBe(125_050);
    expect(parseRupees("")).toBeNull();
  });

  it("groups by status with review first", () => {
    const groups = groupByStatus([
      { status: "DRAFT" as const, id: "d" },
      { status: "IN_REVIEW" as const, id: "r" },
      { status: "APPROVED" as const, id: "a" },
    ]);
    expect(groups.map((g) => g.status)).toEqual(["IN_REVIEW", "DRAFT", "APPROVED"]);
    expect(statusLabel("IN_REVIEW")).toBe("In review");
  });
});

const reviewer = (org: string, stage: number, status: Reviewer["status"]): Reviewer => ({
  user_id: null,
  name: "",
  kind: "MANDATORY",
  org_slug: org,
  stage,
  status,
});

describe("approval path", () => {
  it("runs the vertical desk first, then finance", () => {
    const steps = approvalSteps({
      status: "IN_REVIEW",
      vertical_org_id: ORG_IDS.hall,
      reviewers: [reviewer("finance", 1, "PENDING"), reviewer("hall", 0, "PENDING")],
    });
    expect(steps.map((s) => [s.label, s.state])).toEqual([
      ["Hall", "current"],
      ["Finance", "upcoming"],
    ]);
    expect(currentStep(steps)?.label).toBe("Hall");
  });

  it("moves to finance once the vertical approves", () => {
    const steps = approvalSteps({
      status: "IN_REVIEW",
      reviewers: [reviewer("hall", 0, "APPROVED"), reviewer("finance", 1, "PENDING")],
    });
    expect(steps.map((s) => s.state)).toEqual(["done", "current"]);
  });

  it("marks the vertical skipped when an admin submitted", () => {
    const steps = approvalSteps({
      status: "IN_REVIEW",
      reviewers: [reviewer("pr", 0, "SKIPPED"), reviewer("finance", 1, "PENDING")],
      review_summary: {
        current_stage: 1,
        mandatory_done: false,
        finance_approved: false,
        vertical_skipped: true,
      },
    });
    expect(steps.map((s) => [s.label, s.state])).toEqual([
      ["Design", "skipped"],
      ["Finance", "current"],
    ]);
    expect(verticalSkipped(steps)).toBe(true);
  });

  it("synthesizes a skipped vertical step when the backend omits it", () => {
    const steps = approvalSteps({
      status: "IN_REVIEW",
      vertical_org_id: ORG_IDS.hall,
      reviewers: [reviewer("finance", 1, "PENDING")],
      review_summary: {
        current_stage: 1,
        mandatory_done: false,
        finance_approved: false,
        vertical_skipped: true,
      },
    });
    expect(steps.map((s) => [s.label, s.state])).toEqual([
      ["Hall", "skipped"],
      ["Finance", "current"],
    ]);
  });

  it("previews the path for drafts", () => {
    const draft = { status: "DRAFT" as const, reviewers: [], vertical_org_id: ORG_IDS.hall };
    expect(approvalSteps(draft)).toEqual([]);
    expect(approvalSteps(draft, { verticalAdmin: false }).map((s) => s.state)).toEqual([
      "upcoming",
      "upcoming",
    ]);
    expect(approvalSteps(draft, { verticalAdmin: true }).map((s) => s.state)).toEqual([
      "skipped",
      "upcoming",
    ]);
  });

  it("ignores leftover reviewers on draft after reopen", () => {
    const steps = approvalSteps(
      {
        status: "DRAFT",
        vertical_org_id: ORG_IDS.food,
        reviewers: [
          {
            ...reviewer("finance", 1, "APPROVED"),
            reason: "Global approval by platform administrator",
            email: "admin@gmail.com",
            decided_at: "2026-10-02T09:15:00Z",
          },
          {
            ...reviewer("food", 0, "SKIPPED"),
            reason: "Global approval — stage skipped by platform administrator",
            email: "admin@gmail.com",
            decided_at: "2026-10-02T09:15:00Z",
          },
        ],
      },
      { verticalAdmin: false },
    );
    expect(steps.map((s) => [s.label, s.state])).toEqual([
      ["Food", "upcoming"],
      ["Finance", "upcoming"],
    ]);
  });

  it("blames the stage that was pending when rejected", () => {
    const steps = approvalSteps({
      status: "REJECTED",
      reviewers: [reviewer("hall", 0, "APPROVED"), reviewer("finance", 1, "PENDING")],
    });
    expect(steps.map((s) => s.state)).toEqual(["done", "failed"]);
  });

  it("names backend stages by desk", () => {
    const reviewers = [reviewer("hall", 0, "APPROVED"), reviewer("finance", 1, "PENDING")];
    expect(stageName(reviewers, 0)).toBe("Hall");
    expect(stageName(reviewers, 1)).toBe("Finance");
    expect(stageName(reviewers, 5)).toBeNull();
  });

  it("shows the approver email on decided steps", () => {
    const steps = approvalSteps({
      status: "APPROVED",
      reviewers: [
        {
          ...reviewer("hall", 0, "APPROVED"),
          name: "Hall Ops",
          email: "hall.admin@example.com",
          decided_at: "2026-09-27T12:00:00Z",
        },
        {
          ...reviewer("finance", 1, "APPROVED"),
          name: "admin",
          email: "admin@gmail.com",
          decided_at: "2026-09-27T12:05:00Z",
        },
      ],
    });
    expect(steps.map((s) => s.actor)).toEqual(["hall.admin@example.com", "admin@gmail.com"]);
  });
});

describe("activity identity", () => {
  it("prefers email over name", () => {
    expect(personLabel({ email: "a@x.com", name: "A" })).toBe("a@x.com");
    expect(personLabel({ email: null, name: "A" })).toBe("A");
  });

  it("surfaces approvals like comments with author email", () => {
    const feed = buildActivityFeed({
      comments: [
        {
          id: "c1",
          author_user_id: "u1",
          author_name: "admin",
          author_email: "admin@gmail.com",
          body: "Looks good",
          created_at: "2026-09-27T12:10:00Z",
        },
      ],
      reviewers: [
        {
          ...reviewer("finance", 0, "APPROVED"),
          user_id: "u1",
          name: "admin",
          email: "admin@gmail.com",
          decided_at: "2026-09-27T12:05:00Z",
        },
      ],
      timeline: [
        {
          id: "t1",
          kind: "STATUS_CHANGED",
          message: "Status changed",
          detail: "IN_REVIEW → APPROVED",
          actor_user_id: "u1",
          actor_name: "admin",
          actor_email: "admin@gmail.com",
          occurred_at: "2026-09-27T12:05:00Z",
        },
        {
          id: "t2",
          kind: "REVIEW_RECORDED",
          message: "Review recorded",
          actor_user_id: "u1",
          actor_name: "admin",
          actor_email: "admin@gmail.com",
          occurred_at: "2026-09-27T12:05:00Z",
        },
      ],
    });
    const approval = feed.find((e) => e.body === "Approved");
    expect(approval).toMatchObject({
      kind: "note",
      author: "admin@gmail.com",
      detail: "Finance",
    });
    expect(feed.find((e) => e.body === "Looks good")?.author).toBe("admin@gmail.com");
    expect(feed.some((e) => e.id.startsWith("e-t2"))).toBe(false);
    expect(feed.find((e) => e.id === "e-t1")).toMatchObject({
      author: "admin@gmail.com",
      body: "Approved",
    });
    expect(feed.some((e) => e.detail?.includes("IN_REVIEW"))).toBe(false);
  });

  it("shows a dispatch sentence once, without the paise detail", () => {
    const feed = buildActivityFeed({
      comments: [],
      reviewers: [],
      timeline: [
        {
          id: "t-dispatch",
          kind: "DISPATCHED",
          message: "Priya Sharma (priya@example.com) marked ₹12500 dispatched",
          detail: "amount_cents=1250000",
          actor_user_id: "u1",
          actor_name: "Priya Sharma",
          actor_email: "priya@example.com",
          occurred_at: "2026-09-27T12:05:00Z",
        },
      ],
    });
    expect(feed[0]).toMatchObject({
      body: "Priya Sharma (priya@example.com) marked ₹12500 dispatched",
      author: undefined,
      detail: undefined,
    });
  });
});

describe("finance access", () => {
  it("shows finance desk to finance members", () => {
    const financeAdmin = user({
      memberships: [{ org_id: ORG_IDS.finance, org_slug: "finance", role: "admin" }],
    });
    expect(needsFinance(financeAdmin)).toBe(true);
    expect(canProcurementWrite(financeAdmin)).toBe(true);
  });

  it("shows the income pool only for finance org, general, and platform", () => {
    expect(
      canReadFinancePool(
        user({
          memberships: [{ org_id: ORG_IDS.finance, org_slug: "finance", role: "admin" }],
        }),
      ),
    ).toBe(true);
    expect(
      canReadFinancePool(
        user({
          memberships: [{ org_id: ORG_IDS.finance, org_slug: "finance", role: "member" }],
        }),
      ),
    ).toBe(true);
    expect(canReadFinancePool(user({ is_platform_administrator: true }))).toBe(true);
    expect(canReadFinancePool(user({ is_general_admin: true }))).toBe(true);
    expect(
      canReadFinancePool(
        user({
          memberships: [{ org_id: ORG_IDS.hall, org_slug: "hall", role: "admin" }],
        }),
      ),
    ).toBe(false);
    expect(
      canReadFinancePool(
        user({
          memberships: [{ org_id: ORG_IDS.registration, org_slug: "registration", role: "admin" }],
        }),
      ),
    ).toBe(false);
  });

  it("lets the requester, finance, and admins edit a spend", () => {
    const spend = { status: "IN_REVIEW", requested_by_user_id: "owner" };
    expect(canEditProcurement(user({ id: "owner" }), spend)).toBe(true);
    expect(
      canEditProcurement(
        user({
          memberships: [{ org_id: ORG_IDS.finance, org_slug: "finance", role: "member" }],
        }),
        spend,
      ),
    ).toBe(true);
    expect(canEditProcurement(user({ is_general_admin: true }), spend)).toBe(true);
    expect(
      canEditProcurement(
        user({
          memberships: [{ org_id: ORG_IDS.hall, org_slug: "hall", role: "admin" }],
        }),
        spend,
      ),
    ).toBe(false);
    expect(
      canEditProcurement(user({ is_platform_administrator: true }), {
        status: "CANCELLED",
        requested_by_user_id: "owner",
      }),
    ).toBe(false);
  });

  it("lets any desk member propose, guests cannot", () => {
    expect(canProcurementWrite(user())).toBe(false);
    expect(
      canProcurementWrite(
        user({
          memberships: [{ org_id: ORG_IDS.hall, org_slug: "hall", role: "member" }],
        }),
      ),
    ).toBe(true);
  });

  it("vertical admin acts first; finance only after the vertical is done or skipped", () => {
    const financeAdmin = user({
      id: "fa",
      memberships: [{ org_id: ORG_IDS.finance, org_slug: "finance", role: "admin" }],
    });
    const hallAdmin = user({
      id: "ha",
      memberships: [{ org_id: ORG_IDS.hall, org_slug: "hall", role: "admin" }],
    });
    const pending = [reviewer("hall", 0, "PENDING"), reviewer("finance", 1, "PENDING")];
    expect(canActOnFinanceReview(hallAdmin, pending)).toBe(true);
    expect(canActOnFinanceReview(financeAdmin, pending)).toBe(false);

    const skipped = [reviewer("hall", 0, "SKIPPED"), reviewer("finance", 1, "PENDING")];
    expect(canActOnFinanceReview(financeAdmin, skipped)).toBe(true);
    expect(canRejectFinance(financeAdmin, { status: "APPROVED", reviewers: [] })).toBe(true);
    expect(
      canRejectFinance(financeAdmin, {
        status: "IN_REVIEW",
        reviewers: [reviewer("finance", 1, "PENDING")],
      }),
    ).toBe(true);
    expect(canRejectFinance(hallAdmin, { status: "APPROVED", reviewers: [] })).toBe(false);
    expect(canActOnFinanceReview(hallAdmin, skipped)).toBe(false);
  });

  it("only vertical org admins skip their desk's review — not platform/general", () => {
    const hallAdmin = user({
      memberships: [{ org_id: ORG_IDS.hall, org_slug: "hall", role: "admin" }],
    });
    const hallMember = user({
      memberships: [{ org_id: ORG_IDS.hall, org_slug: "hall", role: "member" }],
    });
    const financeAdmin = user({
      memberships: [{ org_id: ORG_IDS.finance, org_slug: "finance", role: "admin" }],
    });
    const platform = user({ is_platform_administrator: true });
    const general = user({ is_general_admin: true });
    const platformAlsoHall = user({
      is_platform_administrator: true,
      memberships: [{ org_id: ORG_IDS.hall, org_slug: "hall", role: "admin" }],
    });
    expect(skipsVerticalReview(hallAdmin, ORG_IDS.hall)).toBe(true);
    expect(skipsVerticalReview(hallAdmin, ORG_IDS.food)).toBe(false);
    expect(skipsVerticalReview(hallMember, ORG_IDS.hall)).toBe(false);
    expect(skipsVerticalReview(financeAdmin, ORG_IDS.hall)).toBe(false);
    expect(skipsVerticalReview(platform, ORG_IDS.hall)).toBe(false);
    expect(skipsVerticalReview(general, ORG_IDS.hall)).toBe(false);
    expect(skipsVerticalReview(platformAlsoHall, ORG_IDS.hall)).toBe(true);
  });

  it("groups bills by procurement, newest spend first", async () => {
    const { groupBillsByProcurement } = await import("@/lib/finance/sections");
    const older = {
      id: "p-old",
      title: "Older",
      updated_at: "2026-01-01T00:00:00Z",
      vertical_org_id: ORG_IDS.hall,
    } as never;
    const newer = {
      id: "p-new",
      title: "Newer",
      updated_at: "2026-06-01T00:00:00Z",
      vertical_org_id: ORG_IDS.food,
    } as never;
    const bill = (id: string, procurementId: string, parent: never) =>
      ({
        id,
        procurement_id: procurementId,
        file_name: `${id}.pdf`,
        status: "DRAFT",
        version: 1,
        parent,
      }) as never;
    const groups = groupBillsByProcurement([
      bill("b1", "p-old", older),
      bill("b2", "p-new", newer),
      bill("b3", "p-old", older),
    ]);
    expect(groups.map((g) => g.parent.id)).toEqual(["p-new", "p-old"]);
    expect(groups[1]!.bills.map((b) => b.id)).toEqual(["b1", "b3"]);
  });

  it("filters spends and bills by status bucket", async () => {
    const { matchesSpendFilter, matchesBillFilter } = await import("@/lib/finance/sections");
    const toDispatch = { status: "APPROVED" as const, settlement: "pending_dispatch" as const };
    const partial = { status: "APPROVED" as const, settlement: "partially_dispatched" as const };
    const dispatched = { status: "APPROVED" as const, settlement: "dispatched" as const };
    const inReview = { status: "IN_REVIEW" as const, settlement: "none" as const };
    const draft = { status: "DRAFT" as const, settlement: "none" as const };
    const rejected = { status: "REJECTED" as const, settlement: "none" as const };
    const cancelled = { status: "CANCELLED" as const, settlement: "none" as const };

    expect(matchesSpendFilter(toDispatch, "to-dispatch", false)).toBe(true);
    expect(matchesSpendFilter(partial, "to-dispatch", false)).toBe(true);
    expect(matchesSpendFilter(dispatched, "to-dispatch", false)).toBe(false);
    expect(matchesSpendFilter(dispatched, "dispatched", false)).toBe(true);
    expect(matchesSpendFilter(inReview, "in-progress", true)).toBe(true);
    expect(matchesSpendFilter(draft, "in-progress", false)).toBe(true);
    expect(matchesSpendFilter(rejected, "in-progress", false)).toBe(false);
    expect(matchesSpendFilter(rejected, "closed", false)).toBe(true);
    expect(matchesSpendFilter(cancelled, "closed", false)).toBe(true);
    expect(matchesSpendFilter(inReview, "needs-review", true)).toBe(true);
    expect(matchesSpendFilter(inReview, "needs-review", false)).toBe(false);

    expect(matchesBillFilter({ status: "IN_REVIEW" }, "needs-review", true)).toBe(true);
    expect(matchesBillFilter({ status: "IN_REVIEW" }, "in-review", false)).toBe(true);
    expect(matchesBillFilter({ status: "DRAFT" }, "draft", false)).toBe(true);
    expect(matchesBillFilter({ status: "APPROVED" }, "approved", false)).toBe(true);
    expect(matchesBillFilter({ status: "REJECTED" }, "closed", false)).toBe(true);
    expect(matchesBillFilter({ status: "CANCELLED" }, "closed", false)).toBe(true);
  });
});
