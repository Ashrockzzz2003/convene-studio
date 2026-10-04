import { describe, expect, it } from "vitest";
import {
  allotmentWindowLabel,
  allotmentsForPerson,
  groupAllotmentsByStatus,
  groupPeopleWithAllotments,
  indexPeopleByMemberId,
  linkedStatusTarget,
  statusLabel,
  targetLabel,
} from "@/lib/staff-allotment/sections";
import type { StaffAllotment } from "@/lib/staff-allotment/types";
import type { StaffUser } from "@/lib/staff/types";

const allotment = (overrides: Partial<StaffAllotment> = {}): StaffAllotment => ({
  id: "a1",
  org_id: "org1",
  org_member_id: "m1",
  target_type: "venue",
  target_id: "v1",
  venue_id: "v1",
  title: "Door captain",
  description: null,
  status: "upcoming",
  start_at: null,
  end_at: null,
  created_at: "2026-10-02T00:00:00Z",
  updated_at: "2026-10-02T00:00:00Z",
  ...overrides,
});

const person = (overrides: Partial<StaffUser> = {}): StaffUser => ({
  id: "u1",
  name: "Hall Admin",
  email: "hall.admin@example.com",
  type: "faculty",
  conference_role: null,
  affiliation: null,
  is_general_admin: false,
  is_platform_administrator: false,
  demo_password: false,
  orgs: [{ org_id: "org1", org_slug: "hall", role: "admin", member_id: "m1" }],
  ...overrides,
});

describe("staff allotment sections", () => {
  it("labels status and target", () => {
    expect(statusLabel("active")).toBe("Active");
    expect(targetLabel("event")).toBe("Event");
  });

  it("resolves linked status targets only when supported", () => {
    expect(linkedStatusTarget(allotment())).toEqual({
      type: "venue",
      id: "v1",
      orgId: "org1",
    });
    expect(linkedStatusTarget(allotment({ target_type: "unknown_thing" }))).toBeNull();
  });

  it("formats optional schedule windows", () => {
    expect(allotmentWindowLabel(null, null)).toBeNull();
    expect(allotmentWindowLabel("2026-10-02T10:00:00Z", null)).toMatch(/^From /);
    expect(
      allotmentWindowLabel("2026-10-02T10:00:00Z", "2026-10-02T12:00:00Z"),
    ).toContain("→");
  });

  it("indexes people by member_id and filters their allotments", () => {
    const map = indexPeopleByMemberId([person()]);
    expect(map.get("m1")?.id).toBe("u1");
    expect(
      allotmentsForPerson([allotment(), allotment({ org_member_id: "other" })], person()),
    ).toHaveLength(1);
  });

  it("groups by status with active first", () => {
    const groups = groupAllotmentsByStatus([
      allotment({ id: "1", status: "done" }),
      allotment({ id: "2", status: "active" }),
      allotment({ id: "3", status: "upcoming" }),
    ]);
    expect(groups.map((g) => g.status)).toEqual(["active", "upcoming", "done"]);
  });

  it("nests allotments under people and keeps unassigned desk members", () => {
    const assigned = person();
    const idle = person({
      id: "u2",
      name: "Idle",
      email: "idle@example.com",
      orgs: [{ org_id: "org1", org_slug: "hall", role: "member", member_id: "m2" }],
    });
    const result = groupPeopleWithAllotments(
      [assigned, idle],
      [
        allotment({ id: "1", status: "active", org_member_id: "m1" }),
        allotment({ id: "2", status: "upcoming", org_member_id: "m1" }),
        allotment({ id: "orphan", org_member_id: "unknown" }),
      ],
      "org1",
    );
    expect(result.withWork).toHaveLength(1);
    expect(result.withWork[0]!.person.id).toBe("u1");
    expect(result.withWork[0]!.allotments).toHaveLength(2);
    expect(result.withWork[0]!.activeCount).toBe(1);
    expect(result.unassigned.map((g) => g.person.id)).toEqual(["u2"]);
    expect(result.orphans).toHaveLength(1);
  });
});
