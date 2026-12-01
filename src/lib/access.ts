import { emailsMatch, isGuest, type User } from "@/lib/auth/types";

/**
 * UX-only mirror of backend `config/acl/roles.yaml` (and android `AccessRules.kt`).
 * The API stays the authority and answers 403 when these drift.
 */

export const ORG_SLUGS = [
  "hall",
  "transport",
  "accommodation",
  "pr",
  "design",
  "finance",
  "food",
  "sponsor",
  "registration",
] as const;
export type OrgSlug = (typeof ORG_SLUGS)[number];

/** Stable vertical org IDs from the ACL seed (`seed_acl_verticals.sql`). */
export const ORG_IDS: Record<OrgSlug, string> = {
  hall: "0198c2d1-0000-7000-8000-000000000001",
  transport: "0198c2d1-0000-7000-8000-000000000002",
  accommodation: "0198c2d1-0000-7000-8000-000000000003",
  pr: "0198c2d1-0000-7000-8000-000000000004",
  design: "0198c2d1-0000-7000-8000-000000000005",
  finance: "0198c2d1-0000-7000-8000-000000000006",
  food: "0198c2d1-0000-7000-8000-000000000007",
  sponsor: "0198c2d1-0000-7000-8000-000000000008",
  registration: "0198c2d1-0000-7000-8000-000000000009",
};

const SLUG_BY_ORG_ID = new Map(Object.entries(ORG_IDS).map(([slug, id]) => [id, slug as OrgSlug]));

export function slugForOrgId(orgId: string): OrgSlug | undefined {
  return SLUG_BY_ORG_ID.get(orgId);
}

/** Orgs that own venues (and therefore appear on the Hub). */
export const VENUE_ORGS = [
  "hall",
  "food",
  "pr",
  "design",
  "sponsor",
] as const satisfies readonly OrgSlug[];
export type VenueOrg = (typeof VENUE_ORGS)[number];

export function isVenueOrg(slug: OrgSlug | undefined): slug is VenueOrg {
  return !!slug && (VENUE_ORGS as readonly string[]).includes(slug);
}

const ADMIN_PERMS = new Set([
  "venue.read",
  "venue.notify",
  "venue.status.write",
  "venue.staff.write",
  "event.read",
  "event.write",
  "event.notify",
  "event.status.write",
  "event.staff.write",
  "event.entry.write",
  "staff.read",
  "staff.write",
  "status.read",
  "status.write",
  "notify.send",
  "notify.read",
  "transport.read",
  "transport.request",
  "transport.allot",
  "transport.notify",
  "accommodation.pool.read",
  "accommodation.pool.write",
  "accommodation.room.write",
  "accommodation.allot",
  "accommodation.request",
  "procurement.read",
  "procurement.write",
  "procurement.approve",
  "procurement.comment",
  "bill.read",
  "bill.write",
  "poster.read",
  "poster.write",
  "poster.review",
  "registration.read",
  "registration.detail",
  "registration.sync",
  "registration.desk",
]);

const MEMBER_PERMS = new Set([
  "venue.read",
  "venue.notify",
  "venue.status.write",
  "event.read",
  "event.notify",
  "event.status.write",
  "event.entry.write",
  "staff.read",
  "status.read",
  "status.write",
  "notify.send",
  "notify.read",
  "transport.read",
  "transport.notify",
  "accommodation.pool.read",
  "procurement.read",
  "procurement.write",
  "procurement.comment",
  "bill.read",
  "bill.write",
  "poster.read",
  "poster.write",
  "registration.read",
  "registration.desk",
]);

const GENERAL_ADMIN_PERMS = new Set([...ADMIN_PERMS, "venue.write"]);

export const isSuper = (user: User) => user.is_platform_administrator;
export const isGeneral = (user: User) => user.is_general_admin;

export function membershipsFor(user: User, slug: OrgSlug) {
  return user.memberships.filter((m) => m.org_slug.toLowerCase() === slug);
}

export function hasVertical(user: User, slug: OrgSlug) {
  return isSuper(user) || isGeneral(user) || membershipsFor(user, slug).length > 0;
}

/** Mirrors backend `Authorize(permission, resourceOrgId)`. */
export function can(user: User, permission: string, resourceOrgId?: string | null): boolean {
  if (isSuper(user)) return true;
  if (isGeneral(user) && GENERAL_ADMIN_PERMS.has(permission)) return true;
  if (!resourceOrgId) return false;
  return user.memberships.some((m) => {
    if (m.org_id !== resourceOrgId) return false;
    const role = m.role.toLowerCase();
    const perms = role === "admin" ? ADMIN_PERMS : role === "member" ? MEMBER_PERMS : null;
    return perms?.has(permission) ?? false;
  });
}

/** Venue create/edit/hide is general admin + platform admin only. */
export const canVenueWrite = (user: User) => isSuper(user) || isGeneral(user);

/** Venue orgs whose list this user may read. `null` = every org (one unscoped call). */
export function readableVenueOrgs(user: User): VenueOrg[] | null {
  if (isSuper(user) || isGeneral(user)) return null;
  return VENUE_ORGS.filter((slug) => membershipsFor(user, slug).length > 0);
}

/** Hall admins + general/super: create/edit events, speakers and registrations. */
export const canEventWrite = (user: User, orgId: string) => can(user, "event.write", orgId);

/** Hall members too: run the gate (check-ins, walk-ins, gate notes). */
export const canRunGate = (user: User, orgId: string) => can(user, "event.entry.write", orgId);

export const needsHub = (user: User) =>
  isSuper(user) ||
  isGeneral(user) ||
  // Venue desk admins manage places in Hub — members use Work only.
  VENUE_ORGS.some((slug) =>
    membershipsFor(user, slug).some((m) => m.role.toLowerCase() === "admin"),
  );

export const needsTransport = (user: User) => hasVertical(user, "transport");

export const canTransportRequest = (user: User) =>
  can(user, "transport.request", ORG_IDS.transport);

export const canTransportAllot = (user: User) => can(user, "transport.allot", ORG_IDS.transport);

export const needsFinance = (user: User) =>
  isSuper(user) ||
  isGeneral(user) ||
  hasVertical(user, "finance") ||
  // Venue / ops desks open Finance to propose spend. Registrations-only
  // membership does not — pool and spend APIs require the finance org.
  user.memberships.some((m) => m.org_slug.toLowerCase() !== "registration");

/** Conference income / available from GET /procurement/summary (finance org only). */
export const canReadFinancePool = (user: User) =>
  can(user, "procurement.read", ORG_IDS.finance);

export const needsStay = (user: User) => hasVertical(user, "accommodation");

/** Conference registrations desk — Registrations org (`registration.read`). */
export const needsUsers = (user: User) => can(user, "registration.read", ORG_IDS.registration);

/** Stay, txn ids, and revenue on the registrations desk. */
export const canRegistrationDetail = (user: User) =>
  can(user, "registration.detail", ORG_IDS.registration);

/** Refresh the Convene registrations snapshot from ACM. */
export const canRegistrationSync = (user: User) =>
  can(user, "registration.sync", ORG_IDS.registration);

/** Read desk flags (present / kit) on the registrations roster. */
export const canRegistrationDesk = (user: User) =>
  can(user, "registration.desk", ORG_IDS.registration);

/** Check-in desk UI — any Registrations member or admin. */
export const canRegistrationDeskWrite = (user: User) =>
  can(user, "registration.desk", ORG_IDS.registration);

export const needsPr = (user: User) =>
  isSuper(user) ||
  isGeneral(user) ||
  hasVertical(user, "pr") ||
  // Venue desks can open PR filtered to their place (backend allows venue-linked create).
  VENUE_ORGS.some((slug) => hasVertical(user, slug));

export const canPosterRead = (user: User) =>
  can(user, "poster.read", ORG_IDS.pr) ||
  VENUE_ORGS.some((slug) => can(user, "venue.read", ORG_IDS[slug]));

export const canPosterWrite = (user: User) =>
  can(user, "poster.write", ORG_IDS.pr) ||
  VENUE_ORGS.some((slug) => can(user, "venue.read", ORG_IDS[slug]));

export const canPosterReview = (user: User) => can(user, "poster.review", ORG_IDS.pr);

/** Commenting rides on write (backend has no separate poster.comment). */
export const canPosterComment = (user: User) => canPosterWrite(user);

export const canStayPoolRead = (user: User) =>
  can(user, "accommodation.pool.read", ORG_IDS.accommodation);

export const canStayPoolWrite = (user: User) =>
  can(user, "accommodation.pool.write", ORG_IDS.accommodation);

export const canStayRoomWrite = (user: User) =>
  can(user, "accommodation.room.write", ORG_IDS.accommodation);

export const canStayAllot = (user: User) => can(user, "accommodation.allot", ORG_IDS.accommodation);

/** Move room between pools: accommodation admin/member, general, or super. */
export const canStayMoveRoom = (user: User) => canStayAllot(user) || canStayRoomWrite(user);

/** Self stay request is for guests only — desk staff manage pools and rooms. */
export const canStayRequest = (user: User) => isGuest(user);

/** Directory read: platform/general, or any membership with staff.read. */
export const canStaffReadAnywhere = (user: User) =>
  isSuper(user) ||
  isGeneral(user) ||
  user.memberships.some((m) => can(user, "staff.read", m.org_id));

/** Directory write: platform/general, or any membership with staff.write (org admins). */
export const canStaffWriteAnywhere = (user: User) =>
  isSuper(user) ||
  isGeneral(user) ||
  user.memberships.some((m) => can(user, "staff.write", m.org_id));

/**
 * Verticals the signed-in user may attach/detach on staff create/update.
 * `design` is an alias of `pr` (Design desk) — only expose `pr`.
 */
export function staffWritableOrgSlugs(user: User): OrgSlug[] {
  const raw =
    isSuper(user) || isGeneral(user)
      ? [...ORG_SLUGS]
      : ORG_SLUGS.filter((slug) => can(user, "staff.write", ORG_IDS[slug]));
  const set = new Set<OrgSlug>(raw.filter((slug) => slug !== "design"));
  if (raw.includes("design")) set.add("pr");
  return ORG_SLUGS.filter((slug) => set.has(slug));
}

/** Only platform admins may create a general-admin account. */
export const canCreateGeneralAdmin = (user: User) => isSuper(user);

/** Platform or general admin may assign the org admin role. */
export const canAssignOrgAdmin = (user: User) => isSuper(user) || isGeneral(user);

/** Floating bar and AI mode. Keep this list in sync with AGENT_EMAILS in agent/server.mjs. */
const AGENT_EMAILS = [
  "ashrockzzz2003@gmail.com",
  "m_ritwik@cb.amrita.edu",
  "md_dhanya@cb.amrita.edu",
  "kv_iswarya@cb.amrita.edu",
  "bagavathi.vlsi@gmail.com",
  "nandgopalrnair@gmail.com",
  "riteshkoushik39@gmail.com",
] as const;

export const canUseAgent = (user: User) => AGENT_EMAILS.some((email) => emailsMatch(user.email, email));

/** Any signed-in staff member can review and approve their own MCP-proposed AI actions; guests cannot. */
export const canSeeAiActions = (user: User) => !isGuest(user);

/** Platform and general admins see the conference-wide AI write audit log and can reject any pending action. */
export const canSeeAllAiActions = (user: User) => isSuper(user) || isGeneral(user);

/** Requester, a Finance member, a general admin, or a platform admin. A cancelled spend stays closed. */
export function canEditProcurement(
  user: User,
  item: { status: string; requested_by_user_id: string },
) {
  if (item.status === "CANCELLED") return false;
  if (isSuper(user) || isGeneral(user)) return true;
  if (user.id === item.requested_by_user_id) return true;
  return can(user, "procurement.write", ORG_IDS.finance);
}

/** Only a general or platform admin may move a spend to another desk. */
export const canChangeSpendDesk = (user: User) => isSuper(user) || isGeneral(user);

/** Any signed-in desk member can propose (backend `anyMembership`); guests cannot. */
export const canProcurementWrite = (user: User) =>
  isSuper(user) ||
  isGeneral(user) ||
  user.memberships.length > 0 ||
  can(user, "procurement.write", ORG_IDS.finance);

export const canProcurementComment = (user: User) =>
  can(user, "procurement.comment", ORG_IDS.finance) || canProcurementWrite(user);

export const canBillWrite = (user: User) =>
  can(user, "bill.write", ORG_IDS.finance) || canProcurementWrite(user);

export const canApproveProcurement = (user: User, orgId: string) =>
  can(user, "procurement.approve", orgId);

/** True only when the user holds the org's admin membership (not platform/general alone). */
export const isOrgAdmin = (user: User, orgId: string) =>
  user.memberships.some((m) => m.org_id === orgId && m.role.toLowerCase() === "admin");

/**
 * Vertical org admins skip their own desk's review on submit (backend
 * `SkipIfProposerHolds` + `UserHoldsOrgRole`). Platform/general admins do not
 * skip unless they also hold that vertical's admin membership.
 */
export const skipsVerticalReview = (user: User, verticalOrgId: string) =>
  isOrgAdmin(user, verticalOrgId);

/**
 * Whether the current user can act on the pending mandatory stage (or an optional
 * chip assigned to them). Mirrors Android `canActOnFinanceReview`.
 */
export function canActOnFinanceReview(
  user: User,
  reviewers: Array<{
    user_id?: string | null;
    kind: string;
    status: string;
    org_slug?: string | null;
    stage?: number | null;
  }>,
): boolean {
  if (isSuper(user) || isGeneral(user)) return true;

  if (
    reviewers.some(
      (r) =>
        (r.kind === "OPTIONAL" || r.kind === "UNKNOWN") &&
        r.status === "PENDING" &&
        r.user_id === user.id,
    )
  ) {
    return true;
  }

  const pendingMandatory = reviewers
    .filter((r) => (r.kind === "MANDATORY" || r.kind === "PR_ADMIN") && r.status === "PENDING")
    .toSorted((a, b) => (a.stage ?? 99) - (b.stage ?? 99));
  const current = pendingMandatory[0];
  if (!current) return false;

  if (current.user_id && current.user_id === user.id) return true;
  if (current.user_id) return false;

  const stageOrgId = current.org_slug
    ? ORG_IDS[current.org_slug.toLowerCase() as OrgSlug]
    : undefined;
  return !!stageOrgId && canApproveProcurement(user, stageOrgId);
}

/**
 * PR admin (`poster.review`) or a pending optional reviewer assigned to this poster.
 * Mirrors Android poster multi-approver rules.
 */
export function canActOnPosterReview(
  user: User,
  reviewers: Array<{
    user_id?: string | null;
    kind: string;
    status: string;
  }>,
): boolean {
  if (isSuper(user) || isGeneral(user)) return true;
  if (canPosterReview(user)) return true;
  return reviewers.some(
    (r) => r.kind === "OPTIONAL" && r.status === "PENDING" && r.user_id === user.id,
  );
}

/** Finance approvers may mark an approved spend dispatched or clear that mark. */
export function canDispatchProcurement(user: User): boolean {
  return isSuper(user) || isGeneral(user) || canApproveProcurement(user, ORG_IDS.finance);
}

/** Reject during review, or pull back an already-approved spend/bill. */
export function canRejectFinance(
  user: User,
  item: {
    status: string;
    reviewers: Array<{
      user_id?: string | null;
      kind: string;
      status: string;
      org_slug?: string | null;
      stage?: number | null;
    }>;
  },
): boolean {
  if (item.status === "IN_REVIEW") return canActOnFinanceReview(user, item.reviewers);
  if (item.status === "APPROVED") {
    return isSuper(user) || isGeneral(user) || canApproveProcurement(user, ORG_IDS.finance);
  }
  return false;
}

/** Reject during review, or pull back an already-approved poster. */
export function canRejectPoster(
  user: User,
  poster: {
    status: string;
    reviewers: Array<{
      user_id?: string | null;
      kind: string;
      status: string;
    }>;
  },
): boolean {
  if (poster.status === "IN_REVIEW") return canActOnPosterReview(user, poster.reviewers);
  if (poster.status === "APPROVED") {
    return isSuper(user) || isGeneral(user) || canPosterReview(user);
  }
  return false;
}

export type Desk = "work" | "hub" | "transport" | "stay" | "finance" | "pr" | "users";

/** Work list is for desk members only — admins use Hub / People / vertical desks. */
export const needsWork = (user: User) =>
  user.memberships.some((m) => m.role.toLowerCase() === "member");

const DESK_ORG: Record<Exclude<Desk, "work" | "hub" | "users">, OrgSlug> = {
  transport: "transport",
  stay: "accommodation",
  finance: "finance",
  pr: "pr",
};

export function visibleDesks(user: User): Desk[] {
  const desks: Desk[] = [];
  // Members land on Work; venue admins get Hub instead.
  if (needsWork(user)) desks.push("work");
  if (needsHub(user)) desks.push("hub");
  for (const [desk, slug] of Object.entries(DESK_ORG) as [
    Exclude<Desk, "work" | "hub" | "users">,
    OrgSlug,
  ][]) {
    // Any desk member can open Finance to propose spend — not only finance vertical.
    if (desk === "finance" ? needsFinance(user) : hasVertical(user, slug)) {
      desks.push(desk);
    }
  }
  // Last so it never steals the post-login landing from Stay / Hub / Transport.
  if (needsUsers(user)) desks.push("users");
  return desks;
}

/** First desk in the sidebar — used as the post-login landing. */
export function homePathFor(
  user: User,
): "/staff/work" | "/hub" | "/transport" | "/finance" | "/stay" | "/pr" | "/users" | "/home" {
  const first = visibleDesks(user)[0];
  switch (first) {
    case "work":
      return "/staff/work";
    case "hub":
      return "/hub";
    case "transport":
      return "/transport";
    case "stay":
      return "/stay";
    case "finance":
      return "/finance";
    case "pr":
      return "/pr";
    case "users":
      return "/users";
    default:
      return "/home";
  }
}
