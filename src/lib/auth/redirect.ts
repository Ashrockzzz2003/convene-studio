import { z } from "zod";

export const authSearchSchema = z.object({
  redirect: z.string().optional().catch(undefined),
  email: z.string().optional().catch(undefined),
});

/**
 * Only same-app paths; anything else (absolute URLs, protocol-relative) falls back
 * to `/`, which routes to the right landing for the user's role.
 */
export function safeRedirect(target: string | undefined): string {
  if (!target?.startsWith("/") || target.startsWith("//")) return "/";
  if (target.startsWith("/sign-in") || target.startsWith("/welcome")) return "/";
  return target;
}
