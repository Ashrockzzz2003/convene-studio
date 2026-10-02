import { z } from "zod";

export const STAFF_ROLES = ["member", "admin"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const STAFF_CATEGORIES = ["college", "student", "other"] as const;
export type StaffCategory = (typeof STAFF_CATEGORIES)[number];

export const staffOrgSchema = z.object({
  org_id: z.string(),
  org_slug: z.string(),
  role: z.string().nullish(),
  member_id: z.string().nullish(),
});

export const staffUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string().nullish(),
  state: z.string().nullish(),
  is_general_admin: z.boolean().default(false),
  orgs: z.array(staffOrgSchema).default([]),
  provisional_password: z.string().nullish(),
  created_at: z.string().nullish(),
  updated_at: z.string().nullish(),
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
  isGeneralAdmin?: boolean;
  memberships: StaffMembershipDraft[];
};

export type StaffUpdateDraft = {
  name: string;
  phone?: string | null;
  memberships: StaffMembershipDraft[];
};

export type StaffSaveResult = {
  user: StaffUser;
  provisionalPassword?: string | null;
};
