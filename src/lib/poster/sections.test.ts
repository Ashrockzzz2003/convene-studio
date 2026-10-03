import { describe, expect, it } from "vitest";
import {
  buildActivityFeed,
  groupPostersByStatus,
  matchesPoster,
  needsPrAdmin,
  personLabel,
  posterTypeLabel,
  primaryArtwork,
  statusLabel,
  workflowTone,
} from "@/lib/poster/sections";
import type { Poster } from "@/lib/poster/types";

const basePoster = (overrides: Partial<Poster> = {}): Poster => ({
  id: "p1",
  version: 1,
  title: "Entrance banner",
  details: "Teal welcome",
  poster_type: "BANNER",
  audience_type: null,
  status: "IN_REVIEW",
  venue_name: "Main Hall",
  event_name: null,
  requested_by_name: "",
  attachments: [],
  comments: [],
  timeline: [],
  reviewers: [],
  review_summary: { pr_admin_approval_required: true, pr_admin_approved: false },
  ...overrides,
});

describe("poster sections", () => {
  it("labels statuses and types", () => {
    expect(statusLabel("IN_REVIEW")).toBe("In review");
    expect(posterTypeLabel("DIGITAL_DISPLAY")).toBe("Digital display");
    expect(posterTypeLabel("ID_CARD")).toBe("ID card");
    expect(workflowTone("APPROVED")).toBe("success");
    expect(workflowTone("IN_REVIEW", true)).toBe("attention");
  });

  it("matches search across title venue and type", () => {
    const poster = basePoster();
    expect(matchesPoster(poster, "entrance")).toBe(true);
    expect(matchesPoster(poster, "hall")).toBe(true);
    expect(matchesPoster(poster, "banner")).toBe(true);
    expect(matchesPoster(poster, "standee")).toBe(false);
  });

  it("groups by urgency with review first", () => {
    const groups = groupPostersByStatus([
      basePoster({ id: "d", status: "DRAFT" }),
      basePoster({ id: "r", status: "IN_REVIEW" }),
      basePoster({ id: "a", status: "APPROVED" }),
    ]);
    expect(groups.map((g) => g.status)).toEqual(["IN_REVIEW", "DRAFT", "APPROVED"]);
  });

  it("picks newest artwork as primary on the head", () => {
    const withArt = basePoster({
      attachments: [
        {
          id: "a1",
          name: "old.png",
          kind: "IMAGE",
          download_url: "https://example.com/old.png",
          created_at: "2026-10-01T10:00:00Z",
        },
        {
          id: "a2",
          name: "new.jpg",
          kind: "IMAGE",
          download_url: "https://example.com/new.jpg",
          created_at: "2026-10-02T10:00:00Z",
        },
      ],
    });
    expect(primaryArtwork(withArt)?.id).toBe("a2");
    expect(needsPrAdmin(withArt)).toBe(true);
    expect(
      needsPrAdmin(
        basePoster({
          review_summary: { pr_admin_approval_required: true, pr_admin_approved: true },
        }),
      ),
    ).toBe(false);
  });

  it("builds Finance-style activity from comments decisions and timeline", () => {
    const feed = buildActivityFeed({
      comments: [
        {
          id: "c1",
          author_user_id: "u1",
          author_name: "Ada",
          author_email: "ada@example.com",
          body: "Looks good",
          created_at: "2026-10-01T12:00:00Z",
        },
      ],
      reviewers: [
        {
          user_id: "u2",
          name: "Bob",
          email: "bob@example.com",
          kind: "PR_ADMIN",
          status: "APPROVED",
          reason: null,
          decided_at: "2026-10-01T13:00:00Z",
        },
      ],
      timeline: [
        {
          id: "t1",
          kind: "CREATED",
          message: "Poster created",
          detail: null,
          actor_user_id: "u1",
          actor_name: "Ada",
          actor_email: "ada@example.com",
          occurred_at: "2026-10-01T11:00:00Z",
        },
        {
          id: "t2",
          kind: "COMMENT_ADDED",
          message: "Comment added",
          detail: null,
          actor_user_id: "u1",
          actor_email: "ada@example.com",
          occurred_at: "2026-10-01T12:00:00Z",
        },
        {
          id: "t3",
          kind: "REVIEW_RECORDED",
          message: "Review recorded",
          detail: "OPTIONAL approved",
          actor_user_id: "u3",
          actor_name: "Cara",
          actor_email: "cara@example.com",
          occurred_at: "2026-10-01T12:30:00Z",
        },
      ],
    });

    expect(feed[0]?.body).toBe("Approved");
    expect(feed[0]?.kind).toBe("note");
    expect(feed.some((e) => e.body === "Looks good")).toBe(true);
    expect(feed.some((e) => e.body === "Optional reviewer approved")).toBe(true);
    expect(feed.some((e) => e.body === "Review recorded")).toBe(false);
    expect(feed.some((e) => e.body === "Comment added")).toBe(false);
    expect(feed.some((e) => e.kind === "event" && e.body === "Poster created")).toBe(true);
    expect(
      feed.find((e) => e.kind === "event" && e.body === "Poster created")?.author,
    ).toBe("ada@example.com");
  });

  it("humanizes status changes and skips duplicate current reviews", () => {
    const feed = buildActivityFeed({
      comments: [],
      reviewers: [
        {
          user_id: "u2",
          name: "Bob",
          email: "bob@example.com",
          kind: "PR_ADMIN",
          status: "APPROVED",
          reason: null,
          decided_at: "2026-10-01T13:00:00Z",
        },
      ],
      timeline: [
        {
          id: "s1",
          kind: "STATUS_CHANGED",
          message: "Status changed",
          detail: "IN_REVIEW → APPROVED",
          occurred_at: "2026-10-01T13:00:01Z",
        },
        {
          id: "r1",
          kind: "REVIEW_RECORDED",
          message: "Review recorded",
          detail: "MANDATORY APPROVED",
          actor_email: "bob@example.com",
          occurred_at: "2026-10-01T13:00:00Z",
        },
      ],
    });
    expect(feed.some((e) => e.body === "Approved" && e.kind === "note")).toBe(true);
    expect(feed.some((e) => e.body === "Design admin approved")).toBe(false);
    expect(feed.some((e) => e.body === "Approved" && e.kind === "event")).toBe(true);
    expect(feed.some((e) => e.body?.includes("IN_REVIEW"))).toBe(false);
  });

  it("prefers email in person labels", () => {
    expect(personLabel({ email: "a@b.com", name: "Ada" })).toBe("a@b.com");
    expect(personLabel({ name: "Ada" })).toBe("Ada");
  });
});
