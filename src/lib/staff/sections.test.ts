import {
  canAssignOrgAdmin,
  canCreateGeneralAdmin,
  canStaffReadAnywhere,
  canStaffWriteAnywhere,
  ORG_IDS,
  staffWritableOrgSlugs,
} from "@/lib/access";
import {
  categoryLabel,
  groupStaffByOrg,
  inferStaffCategory,
  matchesStaff,
  staffCategory,
} from "@/lib/staff/sections";
import {
  normalizeStaffCategory,
  staffUserSchema,
  toApiStaffType,
  type StaffUser,
} from "@/lib/staff/types";
import type { User } from "@/lib/auth/types";
import { describe, expect, it } from "vitest";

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

const member = (slug: keyof typeof ORG_IDS, role: "admin" | "member") => ({
  org_id: ORG_IDS[slug],
  org_slug: slug,
  role,
});

const staff = (partial: Partial<StaffUser> & Pick<StaffUser, "id" | "name" | "email">): StaffUser => ({
  phone: null,
  type: "other",
  state: "active",
  is_general_admin: false,
  demo_password: false,
  orgs: [],
  ...partial,
});

describe("staff access", () => {
  it("platform and general can read/write everywhere", () => {
    const admin = user({ is_platform_administrator: true });
    expect(canStaffReadAnywhere(admin)).toBe(true);
    expect(canStaffWriteAnywhere(admin)).toBe(true);
    expect(canCreateGeneralAdmin(admin)).toBe(true);
    expect(canAssignOrgAdmin(admin)).toBe(true);
    expect(staffWritableOrgSlugs(admin)).toContain("finance");
  });

  it("vertical admin can write only their org", () => {
    const financeAdmin = user({ memberships: [member("finance", "admin")] });
    expect(canStaffReadAnywhere(financeAdmin)).toBe(true);
    expect(canStaffWriteAnywhere(financeAdmin)).toBe(true);
    expect(staffWritableOrgSlugs(financeAdmin)).toEqual(["finance"]);
    expect(canCreateGeneralAdmin(financeAdmin)).toBe(false);
    expect(canAssignOrgAdmin(financeAdmin)).toBe(false);
  });

  it("members can read but not write", () => {
    const memberUser = user({ memberships: [member("hall", "member")] });
    expect(canStaffReadAnywhere(memberUser)).toBe(true);
    expect(canStaffWriteAnywhere(memberUser)).toBe(false);
    expect(staffWritableOrgSlugs(memberUser)).toEqual([]);
  });

  it("guests cannot open the directory", () => {
    expect(canStaffReadAnywhere(user())).toBe(false);
    expect(canStaffWriteAnywhere(user())).toBe(false);
  });
});

describe("staff sections", () => {
  it("infers category from email", () => {
    expect(inferStaffCategory("a@student.amrita.edu")).toBe("student");
    expect(inferStaffCategory("meera@amrita.edu")).toBe("college");
    expect(inferStaffCategory("x@vendor.example")).toBe("other");
    expect(categoryLabel("college")).toBe("College Staff");
  });

  it("prefers stored category over email inference", () => {
    expect(staffCategory({ email: "a@student.amrita.edu", type: "college" })).toBe("college");
    expect(staffCategory({ email: "a@student.amrita.edu" })).toBe("student");
  });

  it("maps API type wire values", () => {
    expect(normalizeStaffCategory("COLLEGE")).toBe("college");
    expect(normalizeStaffCategory("STUDENT")).toBe("student");
    expect(normalizeStaffCategory("OTHER")).toBe("other");
    expect(toApiStaffType("college")).toBe("COLLEGE");
    expect(staffUserSchema.parse({
      id: "1",
      name: "Ada",
      email: "ada@example.com",
      type: "STUDENT",
      orgs: [],
    }).type).toBe("student");
  });

  it("groups general admins and orgs", () => {
    const users = [
      staff({
        id: "1",
        name: "Admin",
        email: "admin@gmail.com",
        is_general_admin: true,
      }),
      staff({
        id: "2",
        name: "Hall",
        email: "hall.admin@example.com",
        orgs: [{ org_id: ORG_IDS.hall, org_slug: "hall", role: "admin" }],
      }),
      staff({
        id: "3",
        name: "Both",
        email: "both@example.com",
        orgs: [
          { org_id: ORG_IDS.hall, org_slug: "hall", role: "member" },
          { org_id: ORG_IDS.finance, org_slug: "finance", role: "admin" },
        ],
      }),
    ];
    const groups = groupStaffByOrg(users);
    expect(groups.map((g) => g.key)).toEqual(["general", "hall", "finance"]);
    expect(groups[1]!.members.map((m) => m.id).sort()).toEqual(["2", "3"]);
    expect(matchesStaff(users[1]!, "hall.admin")).toBe(true);
  });
});
