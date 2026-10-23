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
  conferenceRoleLabel,
  groupStaffByOrg,
  inferStaffCategory,
  matchesStaff,
  staffCategory,
  uniqueStaffByEmail,
} from "@/lib/staff/sections";
import {
  normalizeConferenceRole,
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
  conference_role: null,
  affiliation: null,
  state: "active",
  is_general_admin: false,
  is_platform_administrator: false,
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
    expect(inferStaffCategory("meera@amrita.edu")).toBe("faculty");
    expect(inferStaffCategory("x@vendor.example")).toBe("other");
    expect(categoryLabel("faculty")).toBe("Faculty");
    expect(categoryLabel("industry")).toBe("Industry");
  });

  it("prefers stored category over email inference", () => {
    expect(staffCategory({ email: "a@student.amrita.edu", type: "faculty" })).toBe("faculty");
    expect(staffCategory({ email: "a@student.amrita.edu" })).toBe("student");
  });

  it("maps API type wire values", () => {
    expect(normalizeStaffCategory("COLLEGE")).toBe("faculty");
    expect(normalizeStaffCategory("FACULTY")).toBe("faculty");
    expect(normalizeStaffCategory("STUDENT")).toBe("student");
    expect(normalizeStaffCategory("INDUSTRY")).toBe("industry");
    expect(normalizeStaffCategory("OTHER")).toBe("other");
    expect(toApiStaffType("faculty")).toBe("FACULTY");
    expect(toApiStaffType("industry")).toBe("INDUSTRY");
    expect(
      staffUserSchema.parse({
        id: "1",
        name: "Ada",
        email: "ada@example.com",
        type: "STUDENT",
        orgs: [],
      }).type,
    ).toBe("student");
    expect(
      staffUserSchema.parse({
        id: "2",
        name: "Bob",
        email: "bob@example.com",
        type: "COLLEGE",
        conference_role: "PROGRAM_CHAIR",
        affiliation: "  Amrita  ",
        orgs: [],
      }),
    ).toMatchObject({
      type: "faculty",
      conference_role: "PROGRAM_CHAIR",
      affiliation: "Amrita",
    });
  });

  it("normalizes conference roles", () => {
    expect(normalizeConferenceRole("program_chair")).toBe("PROGRAM_CHAIR");
    expect(normalizeConferenceRole("PAPER_AUTHOR")).toBe("PAPER_AUTHOR");
    expect(normalizeConferenceRole("")).toBeNull();
    expect(normalizeConferenceRole("NOT_A_ROLE")).toBeNull();
    expect(conferenceRoleLabel("PROGRAM_CHAIR")).toBe("Program chair");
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
    expect(groups[0]!.title).toBe("Convene platform");
    expect(groups[1]!.members.map((m) => m.id).sort()).toEqual(["2", "3"]);
    expect(matchesStaff(users[1]!, "hall.admin")).toBe(true);
  });

  it("keeps one person per email and all of their desks", () => {
    const users = [
      staff({
        id: "a",
        name: "Ada",
        email: "Ada@Example.com",
        orgs: [{ org_id: ORG_IDS.transport, org_slug: "transport", role: "admin" }],
      }),
      staff({
        id: "b",
        name: "Ada",
        email: "ada@example.com",
        orgs: [{ org_id: ORG_IDS.accommodation, org_slug: "accommodation", role: "admin" }],
      }),
    ];
    const [person] = uniqueStaffByEmail(users);
    expect(uniqueStaffByEmail(users)).toHaveLength(1);
    expect(person?.orgs.map((org) => org.org_slug).sort()).toEqual(["accommodation", "transport"]);
  });
});
