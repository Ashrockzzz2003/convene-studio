import { z } from "zod";

export const STAFF_ROLES = ["member", "admin"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** UI / filter ids — wire format is uppercase (`COLLEGE` | `STUDENT` | `OTHER`). */
export const STAFF_CATEGORIES = ["college", "student", "other"] as const;
export type StaffCategory = (typeof STAFF_CATEGORIES)[number];

export const STAFF_TYPES = ["COLLEGE", "STUDENT", "OTHER"] as const;
export type StaffType = (typeof STAFF_TYPES)[number];

export const staffOrgSchema = z.object({
  org_id: z.string(),
  org_slug: z.string(),
  role: z.string().nullish(),
  member_id: z.string().nullish(),
});

/** Normalize API `type` (or legacy `category`) to the UI category id. */
export function normalizeStaffCategory(value?: string | null): StaffCategory {
  const key = (value ?? "").trim().toLowerCase();
  if (key === "college" || key === "college_staff") return "college";
  if (key === "student") return "student";
  if (key === "other") return "other";
  return "other";
}

export function toApiStaffType(category: StaffCategory): StaffType {
  switch (category) {
    case "college":
      return "COLLEGE";
    case "student":
      return "STUDENT";
    case "other":
      return "OTHER";
  }
}

export const staffUserSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    phone: z.string().nullish(),
    /** API: `COLLEGE` | `STUDENT` | `OTHER` (defaults OTHER). */
    type: z.string().nullish(),
    /** Legacy client field — ignored once `type` is present. */
    category: z.string().nullish(),
    state: z.string().nullish(),
    is_general_admin: z.boolean().default(false),
    /** True when provisioned (or reset) via temporary shared demo password. */
    demo_password: z.boolean().default(false),
    orgs: z.array(staffOrgSchema).default([]),
    provisional_password: z.string().nullish(),
    created_at: z.string().nullish(),
    updated_at: z.string().nullish(),
  })
  .transform((user) => {
    const { category: legacy, type: wire, ...rest } = user;
    return {
      ...rest,
      type: normalizeStaffCategory(wire ?? legacy),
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
  isGeneralAdmin?: boolean;
  /** When true, API sets password to the shared demo value and returns it once. */
  demoPassword?: boolean;
  memberships: StaffMembershipDraft[];
};

export type StaffUpdateDraft = {
  name: string;
  phone?: string | null;
  type?: StaffCategory;
  memberships: StaffMembershipDraft[];
};

export type StaffSaveResult = {
  user: StaffUser;
  provisionalPassword?: string | null;
};
