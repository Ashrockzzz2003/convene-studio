import { ORG_IDS, ORG_SLUGS, type OrgSlug, slugForOrgId } from "@/lib/access";
import type {
  ConferenceRole,
  StaffCategory,
  StaffMembershipDraft,
  StaffRole,
  StaffUser,
} from "@/lib/staff/types";

export type { StaffCategory } from "@/lib/staff/types";

/** Shown when the person holds the PLATFORM `general_admin` role. */
export const PLATFORM_ORG_LABEL = "Convene platform";

/** Org labels — `pr` and `design` are the same Design desk (prefer `pr`). */
export function deskName(slug: string): string {
  const key = slug.toLowerCase();
  if (key === "pr" || key === "design") return "Design";
  if (key === "registration") return "Registrations";
  return key.charAt(0).toUpperCase() + key.slice(1);
}

/** Directory / card line — general_admin role → Convene platform. */
export function staffOrgLine(person: StaffUser, highlightOrg?: OrgSlug | null): string {
  const memberships = person.orgs
    .map((o) => {
      const slug = o.org_slug.toLowerCase();
      return `${deskName(slug)} · ${roleLabel(o.role)}`;
    })
    .join("  ·  ");
  if (person.is_general_admin) {
    return memberships ? `${PLATFORM_ORG_LABEL} · ${memberships}` : PLATFORM_ORG_LABEL;
  }
  return memberships || (highlightOrg ? deskName(highlightOrg) : "No org");
}

/** Fallback when the API omits `type` (should be rare — defaults to OTHER). */
export function inferStaffCategory(email: string): StaffCategory {
  const normalized = email.trim().toLowerCase();
  if (
    normalized.includes("@student.") ||
    normalized.startsWith("student") ||
    normalized.includes(".student@")
  ) {
    return "student";
  }
  if (normalized.includes("vendor.") || normalized.includes("@vendor")) {
    return "other";
  }
  if (
    normalized.endsWith(".edu") ||
    normalized.endsWith(".ac.in") ||
    normalized.includes("amrita")
  ) {
    return "faculty";
  }
  return "other";
}

/** Prefer API `type`; fall back to email heuristic only if missing. */
export function staffCategory(user: {
  email: string;
  type?: StaffCategory | null;
}): StaffCategory {
  return user.type ?? inferStaffCategory(user.email);
}

export function categoryLabel(category: StaffCategory): string {
  switch (category) {
    case "faculty":
      return "Faculty";
    case "student":
      return "Student";
    case "industry":
      return "Industry";
    case "other":
      return "Other";
  }
}

const CONFERENCE_ROLE_LABELS: Record<ConferenceRole, string> = {
  PAPER_AUTHOR: "Paper author",
  WORKING_GROUP: "Working group",
  KEYNOTE_SPEAKER: "Keynote speaker",
  CONFERENCE_CHAIR: "Conference chair",
  PROGRAM_CHAIR: "Program chair",
  LOCAL_ORGANIZING_CHAIR: "Local organizing chair",
  PUBLICATION_CHAIR: "Publication chair",
  SPONSORSHIP_INDUSTRY_CHAIR: "Sponsorship / industry chair",
  WORKSHOP_CHAIR: "Workshop chair",
  WORKING_GROUP_CHAIR: "Working group chair",
  POSTERS_CHAIR: "Posters chair",
  WEBSITE_CHAIR: "Website chair",
  OUTREACH_SOCIAL_MEDIA_CHAIR: "Outreach / social media chair",
  LOCAL_ORGANIZING_COMMITTEE: "Local organizing committee",
  STEERING_COMMITTEE: "Steering committee",
};

export function conferenceRoleLabel(role: ConferenceRole): string {
  return CONFERENCE_ROLE_LABELS[role];
}

export function roleLabel(role: string | null | undefined): string {
  return role?.toLowerCase() === "admin" ? "Admin" : "Member";
}

export function normalizeRole(role: string | null | undefined): StaffRole {
  return role?.toLowerCase() === "admin" ? "admin" : "member";
}

export function membershipsOf(user: StaffUser): StaffMembershipDraft[] {
  const bySlug = new Map<OrgSlug, StaffMembershipDraft>();
  for (const org of user.orgs) {
    let slug = (org.org_slug?.toLowerCase() || slugForOrgId(org.org_id)) as OrgSlug | undefined;
    if (!slug || !(ORG_SLUGS as readonly string[]).includes(slug)) continue;
    // `design` is the same Design desk as `pr` — keep one row on `pr`.
    if (slug === "design") slug = "pr";
    const role = normalizeRole(org.role);
    const prev = bySlug.get(slug);
    if (prev) {
      if (role === "admin") prev.role = "admin";
      continue;
    }
    bySlug.set(slug, {
      orgSlug: slug,
      orgId: ORG_IDS[slug],
      role,
    });
  }
  return [...bySlug.values()];
}

/** One directory row per email, with every org membership kept on that person. */
export function uniqueStaffByEmail(users: StaffUser[]): StaffUser[] {
  const byEmail = new Map<string, StaffUser>();
  for (const user of users) {
    const key = user.email.trim().toLowerCase();
    const prev = byEmail.get(key);
    if (!prev) {
      byEmail.set(key, user);
      continue;
    }
    const orgs = [...prev.orgs];
    for (const org of user.orgs) {
      const slug = (org.org_slug || "").toLowerCase();
      const already = orgs.some(
        (existing) =>
          existing.org_id === org.org_id &&
          (existing.org_slug || "").toLowerCase() === slug &&
          normalizeRole(existing.role) === normalizeRole(org.role),
      );
      if (!already) orgs.push(org);
    }
    byEmail.set(key, {
      ...prev,
      name: prev.name.trim() || user.name,
      phone: prev.phone || user.phone,
      affiliation: prev.affiliation || user.affiliation,
      conference_role: prev.conference_role || user.conference_role,
      is_general_admin: prev.is_general_admin || user.is_general_admin,
      is_platform_administrator: prev.is_platform_administrator || user.is_platform_administrator,
      demo_password: prev.demo_password || user.demo_password,
      orgs,
    });
  }
  return [...byEmail.values()];
}

export function matchesStaff(user: StaffUser, query: string): boolean {
  if (!query.trim()) return true;
  const q = query.trim().toLowerCase();
  return [user.name, user.email, user.phone, ...user.orgs.map((o) => o.org_slug)]
    .filter(Boolean)
    .some((v) => v!.toLowerCase().includes(q));
}

export type StaffGroup = {
  key: string;
  title: string;
  kind: "general" | "org" | "none";
  slug?: OrgSlug;
  members: StaffUser[];
};

/** Group directory rows: general admins first, then each org, then no-org. */
export function groupStaffByOrg(
  users: StaffUser[],
  orgFilter?: OrgSlug | null,
): StaffGroup[] {
  const general = users.filter((u) => u.is_general_admin);
  const byOrg = new Map<OrgSlug, StaffUser[]>();
  const none: StaffUser[] = [];

  for (const user of users) {
    if (user.is_general_admin && user.orgs.length === 0) continue;
    const slugs = [
      ...new Set(
        user.orgs
          .map((o) => (o.org_slug?.toLowerCase() || slugForOrgId(o.org_id)) as OrgSlug | undefined)
          .filter((s): s is OrgSlug => !!s && (ORG_SLUGS as readonly string[]).includes(s)),
      ),
    ];
    if (!slugs.length) {
      if (!user.is_general_admin) none.push(user);
      continue;
    }
    for (const slug of slugs) {
      if (orgFilter && slug !== orgFilter) continue;
      const list = byOrg.get(slug) ?? [];
      list.push(user);
      byOrg.set(slug, list);
    }
  }

  const groups: StaffGroup[] = [];
  if (!orgFilter && general.length) {
    groups.push({
      key: "general",
      title: PLATFORM_ORG_LABEL,
      kind: "general",
      members: general.toSorted((a, b) => a.name.localeCompare(b.name)),
    });
  }

  const order = orgFilter ? [orgFilter] : [...ORG_SLUGS];
  for (const slug of order) {
    const members = byOrg.get(slug);
    if (!members?.length) continue;
    const unique = [...new Map(members.map((m) => [m.id, m])).values()].toSorted((a, b) =>
      a.name.localeCompare(b.name),
    );
    groups.push({
      key: slug,
      title: deskName(slug),
      kind: "org",
      slug,
      members: unique,
    });
  }

  if (!orgFilter && none.length) {
    groups.push({
      key: "none",
      title: "No org",
      kind: "none",
      members: none.toSorted((a, b) => a.name.localeCompare(b.name)),
    });
  }

  return groups;
}

export function orgsPresent(users: StaffUser[]): OrgSlug[] {
  const set = new Set<OrgSlug>();
  for (const user of users) {
    for (const org of user.orgs) {
      let slug = (org.org_slug?.toLowerCase() || slugForOrgId(org.org_id)) as OrgSlug | undefined;
      if (slug === "design") slug = "pr";
      if (slug && (ORG_SLUGS as readonly string[]).includes(slug)) set.add(slug);
    }
  }
  return ORG_SLUGS.filter((s) => s !== "design" && set.has(s));
}
