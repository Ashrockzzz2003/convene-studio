import { ORG_IDS, ORG_SLUGS, type OrgSlug, slugForOrgId } from "@/lib/access";
import type {
  ConferenceRole,
  StaffCategory,
  StaffMembershipDraft,
  StaffRole,
  StaffUser,
} from "@/lib/staff/types";

export type { StaffCategory } from "@/lib/staff/types";

export function deskName(slug: string): string {
  const key = slug.toLowerCase();
  if (key === "pr") return "Design";
  return key.charAt(0).toUpperCase() + key.slice(1);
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
  const out: StaffMembershipDraft[] = [];
  for (const org of user.orgs) {
    const slug = (org.org_slug?.toLowerCase() || slugForOrgId(org.org_id)) as OrgSlug | undefined;
    if (!slug || !(ORG_SLUGS as readonly string[]).includes(slug)) continue;
    out.push({
      orgSlug: slug,
      orgId: org.org_id || ORG_IDS[slug],
      role: normalizeRole(org.role),
    });
  }
  return out;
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
      title: "General admin",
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
      const slug = (org.org_slug?.toLowerCase() || slugForOrgId(org.org_id)) as OrgSlug | undefined;
      if (slug && (ORG_SLUGS as readonly string[]).includes(slug)) set.add(slug);
    }
  }
  return ORG_SLUGS.filter((s) => set.has(s));
}
