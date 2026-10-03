import { z } from "zod";

export const STAFF_ROLES = ["member", "admin"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** UI / filter ids — wire format is uppercase (`STUDENT` | `FACULTY` | `INDUSTRY` | `OTHER`). */
export const STAFF_CATEGORIES = ["student", "faculty", "industry", "other"] as const;
export type StaffCategory = (typeof STAFF_CATEGORIES)[number];

export const STAFF_TYPES = ["STUDENT", "FACULTY", "INDUSTRY", "OTHER"] as const;
export type StaffType = (typeof STAFF_TYPES)[number];

/** Conference role catalog — wire uppercase; null = none selected. */
export const CONFERENCE_ROLES = [
  "PAPER_AUTHOR",
  "WORKING_GROUP",
  "KEYNOTE_SPEAKER",
  "CONFERENCE_CHAIR",
  "PROGRAM_CHAIR",
  "LOCAL_ORGANIZING_CHAIR",
  "PUBLICATION_CHAIR",
  "SPONSORSHIP_INDUSTRY_CHAIR",
  "WORKSHOP_CHAIR",
  "WORKING_GROUP_CHAIR",
  "POSTERS_CHAIR",
  "WEBSITE_CHAIR",
  "OUTREACH_SOCIAL_MEDIA_CHAIR",
  "LOCAL_ORGANIZING_COMMITTEE",
  "STEERING_COMMITTEE",
] as const;
export type ConferenceRole = (typeof CONFERENCE_ROLES)[number];

export const CONFERENCE_ROLE_GROUPS = {
  program: ["PAPER_AUTHOR", "WORKING_GROUP", "KEYNOTE_SPEAKER"] as const satisfies readonly ConferenceRole[],
  committee: [
    "CONFERENCE_CHAIR",
    "PROGRAM_CHAIR",
    "LOCAL_ORGANIZING_CHAIR",
    "PUBLICATION_CHAIR",
    "SPONSORSHIP_INDUSTRY_CHAIR",
    "WORKSHOP_CHAIR",
    "WORKING_GROUP_CHAIR",
    "POSTERS_CHAIR",
    "WEBSITE_CHAIR",
    "OUTREACH_SOCIAL_MEDIA_CHAIR",
    "LOCAL_ORGANIZING_COMMITTEE",
    "STEERING_COMMITTEE",
  ] as const satisfies readonly ConferenceRole[],
};

const CONFERENCE_ROLE_SET = new Set<string>(CONFERENCE_ROLES);

export const staffOrgSchema = z.object({
  org_id: z.string(),
  org_slug: z.string(),
  role: z.string().nullish(),
  member_id: z.string().nullish(),
});

/** Normalize API `type` (or legacy `category`) to the UI category id. */
export function normalizeStaffCategory(value?: string | null): StaffCategory {
  const key = (value ?? "").trim().toLowerCase();
  if (key === "faculty" || key === "college" || key === "college_staff") return "faculty";
  if (key === "student") return "student";
  if (key === "industry") return "industry";
  if (key === "other") return "other";
  return "other";
}

export function toApiStaffType(category: StaffCategory): StaffType {
  switch (category) {
    case "faculty":
      return "FACULTY";
    case "student":
      return "STUDENT";
    case "industry":
      return "INDUSTRY";
    case "other":
      return "OTHER";
  }
}

/** Normalize API conference_role; unknown → null. */
export function normalizeConferenceRole(value?: string | null): ConferenceRole | null {
  const key = (value ?? "").trim().toUpperCase();
  if (!key) return null;
  return CONFERENCE_ROLE_SET.has(key) ? (key as ConferenceRole) : null;
}

/** Wire value for write; empty/null → null (PATCH uses `""` to clear). */
export function toApiConferenceRole(value?: ConferenceRole | "" | null): string | null {
  if (!value) return null;
  return value;
}

export const staffUserSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    phone: z.string().nullish(),
    /** API: `STUDENT` | `FACULTY` | `INDUSTRY` | `OTHER` (defaults OTHER). */
    type: z.string().nullish(),
    /** Legacy client field — ignored once `type` is present. */
    category: z.string().nullish(),
    conference_role: z.string().nullish(),
    affiliation: z.string().nullish(),
    state: z.string().nullish(),
    /** PLATFORM `general_admin` role — directory shows Convene platform. */
    is_general_admin: z.coerce.boolean().default(false),
    /** Present when the API includes it; used to hide platform admins from guest pickers. */
    is_platform_administrator: z.coerce.boolean().default(false),
    /** True when provisioned (or reset) via temporary shared demo password. */
    demo_password: z.boolean().default(false),
    orgs: z.array(staffOrgSchema).default([]),
    provisional_password: z.string().nullish(),
    created_at: z.string().nullish(),
    updated_at: z.string().nullish(),
  })
  .transform((user) => {
    const { category: legacy, type: wire, conference_role, affiliation, ...rest } = user;
    const aff = affiliation?.trim() || null;
    return {
      ...rest,
      type: normalizeStaffCategory(wire ?? legacy),
      conference_role: normalizeConferenceRole(conference_role),
      affiliation: aff,
    };
  });

export const staffListSchema = z.object({
  users: z.array(staffUserSchema).default([]),
});

export type StaffOrg = z.infer<typeof staffOrgSchema>;
export type StaffUser = z.infer<typeof staffUserSchema>;

export type StaffMembershipDraft = {
  orgSlug: string;
  orgId: string;
  role: StaffRole;
};

export type StaffCreateDraft = {
  name: string;
  email: string;
  phone?: string | null;
  type?: StaffCategory;
  conferenceRole?: ConferenceRole | null;
  affiliation?: string | null;
  isGeneralAdmin?: boolean;
  /** When true, API sets password to the shared demo value and returns it once. */
  demoPassword?: boolean;
  memberships: StaffMembershipDraft[];
};

export type StaffUpdateDraft = {
  name: string;
  phone?: string | null;
  type?: StaffCategory;
  conferenceRole?: ConferenceRole | null;
  affiliation?: string | null;
  memberships: StaffMembershipDraft[];
};

export type StaffSaveResult = {
  user: StaffUser;
  provisionalPassword?: string | null;
};
