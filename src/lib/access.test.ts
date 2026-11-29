import { describe, expect, it } from "vitest";
import {
  can,
  canActOnPosterReview,
  canPosterReview,
  canPosterWrite,
  canRegistrationDetail,
  canRegistrationDesk,
  canRegistrationDeskWrite,
  canRegistrationSync,
  canRejectPoster,
  canStaffReadAnywhere,
  canStaffWriteAnywhere,
  canTransportAllot,
  canTransportRequest,
  canUseAgent,
  canVenueWrite,
  homePathFor,
  isOrgAdmin,
  needsHub,
  needsPr,
  needsStay,
  needsTransport,
  needsUsers,
  ORG_IDS,
  readableVenueOrgs,
  skipsVerticalReview,
  staffWritableOrgSlugs,
  visibleDesks,
} from "@/lib/access";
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

const member = (slug: keyof typeof ORG_IDS, role: "admin" | "member") => ({
  org_id: ORG_IDS[slug],
  org_slug: slug,
  role,
});

describe("access rules", () => {
  it("platform admin can do anything and sees every desk except Work", () => {
    const admin = user({ is_platform_administrator: true });
    expect(can(admin, "transport.allot", ORG_IDS.transport)).toBe(true);
    expect(canVenueWrite(admin)).toBe(true);
    expect(readableVenueOrgs(admin)).toBeNull();
    expect(visibleDesks(admin)).toEqual(["hub", "transport", "stay", "finance", "pr", "users"]);
  });

  it("general admin gets venue.write without memberships", () => {
    const general = user({ is_general_admin: true });
    expect(can(general, "venue.write")).toBe(true);
    expect(can(general, "procurement.approve", ORG_IDS.finance)).toBe(true);
  });

  it("AI mode is only the allowlisted emails", () => {
    expect(canUseAgent(user({ email: "ashrockzzz2003@gmail.com" }))).toBe(true);
    expect(canUseAgent(user({ email: "M_Ritwik@cb.amrita.edu" }))).toBe(true);
    expect(canUseAgent(user({ email: "MD_Dhanya@cb.amrita.edu" }))).toBe(true);
    expect(canUseAgent(user({ email: "KV_Iswarya@cb.amrita.edu" }))).toBe(true);
    expect(canUseAgent(user({ email: "admin@example.com", is_platform_administrator: true }))).toBe(false);
    expect(canUseAgent(user({ is_general_admin: true }))).toBe(false);
    expect(canUseAgent(user({ memberships: [member("finance", "admin")] }))).toBe(false);
    expect(canUseAgent(user())).toBe(false);
  });

  it("vertical permissions are scoped to the member's org", () => {
    const transportAdmin = user({ memberships: [member("transport", "admin")] });
    expect(can(transportAdmin, "transport.allot", ORG_IDS.transport)).toBe(true);
    expect(canTransportAllot(transportAdmin)).toBe(true);
    expect(canTransportRequest(transportAdmin)).toBe(true);
    expect(needsTransport(transportAdmin)).toBe(true);
    expect(can(transportAdmin, "procurement.approve", ORG_IDS.finance)).toBe(false);
    expect(visibleDesks(transportAdmin)).toEqual(["transport", "finance"]);
    expect(needsHub(transportAdmin)).toBe(false);
  });

  it("members get reduced permissions and never venue.write or Hub", () => {
    const hallMember = user({ memberships: [member("hall", "member")] });
    expect(can(hallMember, "venue.read", ORG_IDS.hall)).toBe(true);
    expect(can(hallMember, "venue.staff.write", ORG_IDS.hall)).toBe(false);
    expect(canVenueWrite(hallMember)).toBe(false);
    expect(readableVenueOrgs(hallMember)).toEqual(["hall"]);
    expect(needsHub(hallMember)).toBe(false);
    expect(visibleDesks(hallMember)).toEqual(["work", "finance"]);
    expect(needsUsers(hallMember)).toBe(false);
  });

  it("transport members can read but not allot or create", () => {
    const transportMember = user({ memberships: [member("transport", "member")] });
    expect(can(transportMember, "transport.read", ORG_IDS.transport)).toBe(true);
    expect(canTransportAllot(transportMember)).toBe(false);
    expect(canTransportRequest(transportMember)).toBe(false);
    expect(needsTransport(transportMember)).toBe(true);
  });

  it("stay desk follows accommodation membership", () => {
    const stayAdmin = user({ memberships: [member("accommodation", "admin")] });
    expect(needsStay(stayAdmin)).toBe(true);
    expect(can(stayAdmin, "accommodation.allot", ORG_IDS.accommodation)).toBe(true);
    expect(visibleDesks(stayAdmin)).toEqual(["stay", "finance"]);
    expect(homePathFor(stayAdmin)).toBe("/stay");
    expect(needsUsers(stayAdmin)).toBe(false);
  });

  it("Work is members-only; admins land on their first desk", () => {
    expect(homePathFor(user({ is_platform_administrator: true }))).toBe("/hub");
    expect(homePathFor(user({ memberships: [member("transport", "admin")] }))).toBe("/transport");
    expect(homePathFor(user({ memberships: [member("finance", "member")] }))).toBe("/staff/work");
    expect(homePathFor(user({ memberships: [member("hall", "member")] }))).toBe("/staff/work");
    expect(homePathFor(user({ memberships: [member("hall", "admin")] }))).toBe("/hub");
    expect(homePathFor(user())).toBe("/home");
  });

  it("pr desk follows poster permissions and optional reviewers", () => {
    const prAdmin = user({ memberships: [member("pr", "admin")] });
    expect(needsPr(prAdmin)).toBe(true);
    expect(canPosterWrite(prAdmin)).toBe(true);
    expect(canPosterReview(prAdmin)).toBe(true);
    expect(visibleDesks(prAdmin)).toEqual(["hub", "finance", "pr"]);
    expect(canActOnPosterReview(prAdmin, [])).toBe(true);

    const optional = user({ id: "opt1", memberships: [member("hall", "member")] });
    expect(canPosterReview(optional)).toBe(false);
    expect(
      canActOnPosterReview(optional, [{ user_id: "opt1", kind: "OPTIONAL", status: "PENDING" }]),
    ).toBe(true);
    expect(
      canActOnPosterReview(optional, [{ user_id: "other", kind: "OPTIONAL", status: "PENDING" }]),
    ).toBe(false);
    expect(canRejectPoster(prAdmin, { status: "APPROVED", reviewers: [] })).toBe(true);
    expect(
      canRejectPoster(prAdmin, {
        status: "IN_REVIEW",
        reviewers: [{ user_id: "pr1", kind: "MANDATORY", status: "PENDING" }],
      }),
    ).toBe(true);
    expect(
      canRejectPoster(optional, {
        status: "APPROVED",
        reviewers: [{ user_id: "opt1", kind: "OPTIONAL", status: "PENDING" }],
      }),
    ).toBe(false);
  });

  it("only venue-owning orgs put someone on the hub", () => {
    const multi = user({ memberships: [member("food", "admin"), member("finance", "member")] });
    expect(visibleDesks(multi)).toEqual(["work", "hub", "finance"]);
    expect(readableVenueOrgs(multi)).toEqual(["food"]);
  });

  it("registrations desk follows registration org membership", () => {
    const regMember = user({ memberships: [member("registration", "member")] });
    expect(needsUsers(regMember)).toBe(true);
    expect(canRegistrationDetail(regMember)).toBe(false);
    expect(canRegistrationDesk(regMember)).toBe(false);
    expect(canRegistrationDeskWrite(regMember)).toBe(false);
    expect(canRegistrationSync(regMember)).toBe(false);
    expect(visibleDesks(regMember)).toEqual(["work", "users"]);

    const regAdmin = user({ memberships: [member("registration", "admin")] });
    expect(needsUsers(regAdmin)).toBe(true);
    expect(canRegistrationDetail(regAdmin)).toBe(true);
    expect(canRegistrationDesk(regAdmin)).toBe(true);
    expect(canRegistrationDeskWrite(regAdmin)).toBe(true);
    expect(canRegistrationSync(regAdmin)).toBe(true);
    expect(visibleDesks(regAdmin)).toEqual(["users"]);
    expect(staffWritableOrgSlugs(regAdmin)).toEqual(["registration"]);

    const regPlusHall = user({
      memberships: [member("registration", "member"), member("hall", "member")],
    });
    expect(visibleDesks(regPlusHall)).toEqual(["work", "finance", "users"]);
  });

  it("guests see no desks", () => {
    expect(visibleDesks(user())).toEqual([]);
    expect(can(user(), "venue.read", ORG_IDS.hall)).toBe(false);
  });

  it("staff directory write is for org admins; members only read ACL", () => {
    const guest = user();
    expect(canStaffReadAnywhere(guest)).toBe(false);

    const hallMember = user({ memberships: [member("hall", "member")] });
    expect(canStaffReadAnywhere(hallMember)).toBe(true);
    expect(canStaffWriteAnywhere(hallMember)).toBe(false);
    expect(needsUsers(hallMember)).toBe(false);
    expect(staffWritableOrgSlugs(hallMember)).toEqual([]);

    const financeAdmin = user({ memberships: [member("finance", "admin")] });
    expect(canStaffWriteAnywhere(financeAdmin)).toBe(true);
    expect(needsUsers(financeAdmin)).toBe(false);
    expect(staffWritableOrgSlugs(financeAdmin)).toEqual(["finance"]);
  });

  it("org-admin membership is not inferred from platform/general privileges", () => {
    const platform = user({ is_platform_administrator: true });
    const general = user({ is_general_admin: true });
    const hallAdmin = user({ memberships: [member("hall", "admin")] });
    expect(isOrgAdmin(platform, ORG_IDS.hall)).toBe(false);
    expect(isOrgAdmin(general, ORG_IDS.hall)).toBe(false);
    expect(isOrgAdmin(hallAdmin, ORG_IDS.hall)).toBe(true);
    expect(can(platform, "procurement.approve", ORG_IDS.hall)).toBe(true);
    expect(skipsVerticalReview(platform, ORG_IDS.hall)).toBe(false);
    expect(skipsVerticalReview(hallAdmin, ORG_IDS.hall)).toBe(true);
  });
});
