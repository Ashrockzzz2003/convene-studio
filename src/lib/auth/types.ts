import { z } from "zod";

export const membershipSchema = z.object({
  org_id: z.string(),
  org_slug: z.string(),
  role: z.string(),
});

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullish(),
  is_platform_administrator: z.boolean().default(false),
  is_general_admin: z.boolean().default(false),
  memberships: z
    .array(membershipSchema)
    .nullish()
    .transform((m) => m ?? []),
});

export type Membership = z.infer<typeof membershipSchema>;
export type User = z.infer<typeof userSchema>;

export const loginDataSchema = z.object({ user: userSchema });
export const meDataSchema = z.object({ user: userSchema });

export interface ResetChallenge {
  email: string;
  expiresAt: number;
}

export function displayName(user: User): string {
  const name = user.name?.trim();
  if (name) return name;
  const local = user.email.split("@")[0] ?? user.email;
  return local.charAt(0).toUpperCase() + local.slice(1);
}

/** Case-insensitive email equality (trimmed). */
export function emailsMatch(a?: string | null, b?: string | null): boolean {
  const left = a?.trim().toLowerCase();
  const right = b?.trim().toLowerCase();
  return !!left && !!right && left === right;
}

/**
 * Label for a person in lists/details. When their email matches the signed-in
 * user, returns "You" instead of their name.
 */
export function labelForPerson(
  person: { name?: string | null; email?: string | null },
  sessionEmail?: string | null,
  fallback = "Unnamed",
): string {
  if (emailsMatch(person.email, sessionEmail)) return "You";
  const name = person.name?.trim();
  if (name) return name;
  const email = person.email?.trim();
  if (email) return email;
  return fallback;
}

export function isGuest(user: User): boolean {
  return !user.is_platform_administrator && !user.is_general_admin && user.memberships.length === 0;
}

export function roleSummary(user: User): string {
  if (user.is_platform_administrator) return "Platform admin";
  if (user.is_general_admin) return "General admin";
  if (user.memberships.length === 0) return "Guest";
  return user.memberships
    .map((m) => `${m.org_slug.charAt(0).toUpperCase()}${m.org_slug.slice(1)} ${m.role}`)
    .join(" · ");
}
