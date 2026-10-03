import { describe, expect, it } from "vitest";
import {
  awaitingDrop,
  changeChipLabel,
  guestLegsForFilters,
  guestMatchesFilters,
  guestQueue,
  routeLabel,
  sectionQueue,
  tripRelative,
  tripsOf,
} from "@/lib/transport/sections";
import { deriveStatus, type TransportRequest } from "@/lib/transport/types";

const base = (overrides: Partial<TransportRequest> = {}): TransportRequest => ({
  id: "r1",
  org_id: "org",
  derived_status: "OPEN",
  guest_name: "Guest",
  guest_email: "g@example.com",
  type: null,
  conference_role: null,
  notes: null,
  pickup: null,
  drop: null,
  created_at: "2026-09-27T08:00:00Z",
  updated_at: "2026-09-27T08:00:00Z",
  ...overrides,
});

const leg = (
  status: "SCHEDULED" | "ALLOTTED" | "DONE" | "CANCELLED",
  expected_at: string,
  location: "AIRPORT" | "RAILWAY_STATION" = "AIRPORT",
) => ({
  status,
  location,
  campus_location: "COLLEGE" as const,
  expected_at,
});

describe("transport sections", () => {
  it("labels pickup and drop routes", () => {
    expect(routeLabel(leg("SCHEDULED", "2026-09-27T10:00:00Z"), "pickup")).toBe(
      "Airport → Campus",
    );
    expect(routeLabel(leg("SCHEDULED", "2026-09-27T10:00:00Z"), "drop")).toBe(
      "Campus → Airport",
    );
  });

  it("derives request status from legs", () => {
    expect(deriveStatus(leg("SCHEDULED", "t"), null)).toBe("OPEN");
    expect(deriveStatus(leg("DONE", "t"), leg("CANCELLED", "t"))).toBe("COMPLETED");
    expect(deriveStatus(leg("CANCELLED", "t"), leg("CANCELLED", "t"))).toBe("CANCELLED");
  });

  it("flags pickup-done requests without a drop", () => {
    expect(awaitingDrop(base({ pickup: leg("DONE", "t"), drop: null }))).toBe(true);
    expect(
      awaitingDrop(base({ pickup: leg("DONE", "t"), drop: leg("SCHEDULED", "t") })),
    ).toBe(false);
  });

  it("sections the desk queue", () => {
    const requests = [
      base({
        id: "needs",
        guest_name: "Needs",
        pickup: leg("SCHEDULED", "2026-09-27T14:00:00Z"),
      }),
      base({
        id: "assigned",
        guest_name: "Assigned",
        pickup: leg("ALLOTTED", "2026-09-27T12:00:00Z"),
        drop: leg("SCHEDULED", "2026-09-28T18:00:00Z"),
      }),
      base({
        id: "nodrop",
        guest_name: "NoDrop",
        derived_status: "COMPLETED",
        pickup: leg("DONE", "2026-09-26T10:00:00Z"),
      }),
      base({
        id: "hist",
        guest_name: "Hist",
        derived_status: "COMPLETED",
        pickup: leg("DONE", "2026-09-20T10:00:00Z"),
        drop: leg("CANCELLED", "2026-09-21T10:00:00Z"),
      }),
    ];

    const sections = sectionQueue(requests);
    expect(sections.needsCab.map((t) => t.key)).toEqual([
      "needs-pickup",
      "assigned-drop",
    ]);
    expect(sections.cabAssigned.map((t) => t.key)).toEqual(["assigned-pickup"]);
    expect(sections.noDrop.map((r) => r.id)).toEqual(["nodrop"]);
    expect(sections.history.map((t) => t.key)).toEqual([
      "nodrop-pickup",
      "hist-drop",
      "hist-pickup",
    ]);
  });

  it("filters trips by guest name", () => {
    const requests = [
      base({ id: "a", guest_name: "Ananya", pickup: leg("SCHEDULED", "t") }),
      base({ id: "b", guest_name: "Rohan", pickup: leg("ALLOTTED", "t") }),
    ];
    const sections = sectionQueue(requests, "ana");
    expect(sections.needsCab).toHaveLength(1);
    expect(sections.cabAssigned).toHaveLength(0);
  });

  it("builds change-request chips and relative times", () => {
    expect(changeChipLabel("RESCHEDULE")).toBe("Guest · Move");
    expect(changeChipLabel("CANCEL")).toBe("Guest · Cancel");
    const now = new Date("2026-09-27T12:00:00Z").getTime();
    expect(tripRelative("2026-09-27T12:45:00Z", now)).toBe("in 45 min");
    expect(tripRelative("2026-09-27T10:00:00Z", now)).toBe("2 h ago");
  });

  it("lists present legs only", () => {
    expect(tripsOf(base({ pickup: leg("SCHEDULED", "t") }))).toHaveLength(1);
    expect(
      tripsOf(base({ pickup: leg("SCHEDULED", "t"), drop: leg("SCHEDULED", "t") })),
    ).toHaveLength(2);
  });

  it("groups the desk queue by guest", () => {
    const now = new Date("2026-09-27T12:00:00Z").getTime();
    const requests = [
      base({
        id: "overdue",
        guest_name: "Overdue",
        pickup: leg("SCHEDULED", "2026-09-27T10:00:00Z"),
      }),
      base({
        id: "both",
        guest_name: "Both",
        pickup: leg("ALLOTTED", "2026-09-27T14:00:00Z"),
        drop: leg("SCHEDULED", "2026-09-28T18:00:00Z"),
      }),
      base({
        id: "nodrop",
        guest_name: "NoDrop",
        derived_status: "COMPLETED",
        pickup: leg("DONE", "2026-09-26T10:00:00Z"),
      }),
      base({
        id: "hist",
        guest_name: "Hist",
        derived_status: "COMPLETED",
        pickup: leg("DONE", "2026-09-20T10:00:00Z"),
        drop: leg("CANCELLED", "2026-09-21T10:00:00Z"),
      }),
    ];

    const upcoming = guestQueue(requests, "", "upcoming", now);
    expect(upcoming.map((g) => g.request.id)).toEqual(["overdue", "both", "nodrop"]);
    expect(upcoming[0]?.urgency).toBe("overdue");
    expect(upcoming[1]?.urgency).toBe("needs");
    expect(upcoming[1]?.legs.map((l) => l.key)).toEqual(["both-pickup", "both-drop"]);
    expect(upcoming[2]?.needsDrop).toBe(true);

    const history = guestQueue(requests, "", "history", now);
    expect(history.map((g) => g.request.id)).toEqual(["hist"]);
    expect(history[0]?.legs.map((l) => l.key)).toEqual(["hist-pickup", "hist-drop"]);
  });

  it("filters guest queue by name", () => {
    const requests = [
      base({ id: "a", guest_name: "Ananya", pickup: leg("SCHEDULED", "t") }),
      base({ id: "b", guest_name: "Rohan", pickup: leg("ALLOTTED", "t") }),
    ];
    expect(guestQueue(requests, "ana", "upcoming").map((g) => g.request.id)).toEqual(["a"]);
  });

  it("filters guest cards by leg and cab status", () => {
    const now = new Date("2026-09-27T12:00:00Z").getTime();
    const requests = [
      base({
        id: "both",
        pickup: leg("ALLOTTED", "2026-09-27T14:00:00Z"),
        drop: leg("SCHEDULED", "2026-09-28T18:00:00Z"),
      }),
      base({
        id: "nodrop",
        derived_status: "COMPLETED",
        pickup: leg("DONE", "2026-09-26T10:00:00Z"),
      }),
    ];
    const upcoming = guestQueue(requests, "", "upcoming", now);
    const both = upcoming.find((g) => g.request.id === "both")!;
    const nodrop = upcoming.find((g) => g.request.id === "nodrop")!;

    expect(guestMatchesFilters(both, { leg: "pickup" })).toBe(true);
    expect(guestMatchesFilters(both, { status: "SCHEDULED" })).toBe(true);
    expect(guestMatchesFilters(both, { leg: "pickup", status: "SCHEDULED" })).toBe(false);
    expect(guestMatchesFilters(nodrop, { leg: "drop" })).toBe(true);
    expect(guestMatchesFilters(nodrop, { status: "SCHEDULED" })).toBe(true);

    const dropOnly = guestLegsForFilters(both, { leg: "drop" });
    expect(dropOnly.legs.map((l) => l.leg)).toEqual(["drop"]);
    expect(dropOnly.showNeedsDrop).toBe(false);
  });

  it("filters guest cards by Directory type and role", () => {
    const now = new Date("2026-09-27T12:00:00Z").getTime();
    const requests = [
      base({
        id: "chair",
        type: "faculty",
        conference_role: "PROGRAM_CHAIR",
        pickup: leg("SCHEDULED", "2026-09-27T14:00:00Z"),
      }),
      base({
        id: "student",
        type: "student",
        conference_role: "PAPER_AUTHOR",
        pickup: leg("SCHEDULED", "2026-09-27T15:00:00Z"),
      }),
      base({
        id: "orphan",
        type: null,
        conference_role: null,
        pickup: leg("SCHEDULED", "2026-09-27T16:00:00Z"),
      }),
    ];
    const upcoming = guestQueue(requests, "", "upcoming", now);
    expect(
      upcoming
        .filter((g) => guestMatchesFilters(g, { type: "faculty" }))
        .map((g) => g.request.id),
    ).toEqual(["chair"]);
    expect(
      upcoming
        .filter((g) => guestMatchesFilters(g, { role: "PAPER_AUTHOR" }))
        .map((g) => g.request.id),
    ).toEqual(["student"]);
    expect(guestMatchesFilters(upcoming.find((g) => g.request.id === "orphan")!, { type: "other" })).toBe(
      false,
    );
  });
});
