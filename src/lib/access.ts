import type { User } from "@/lib/auth/types";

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
  isSuper(user) || isGeneral(user) || VENUE_ORGS.some((slug) => hasVertical(user, slug));

export type Desk = "hub" | "transport" | "stay" | "finance" | "pr";

const DESK_ORG: Record<Exclude<Desk, "hub">, OrgSlug> = {
  transport: "transport",
  stay: "accommodation",
  finance: "finance",
  pr: "pr",
};

export function visibleDesks(user: User): Desk[] {
  const desks: Desk[] = [];
  if (needsHub(user)) desks.push("hub");
  for (const [desk, slug] of Object.entries(DESK_ORG) as [Exclude<Desk, "hub">, OrgSlug][]) {
    if (hasVertical(user, slug)) desks.push(desk);
  }
  return desks;
}
