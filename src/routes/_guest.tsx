import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { authSearchSchema, safeRedirect } from "@/lib/auth/redirect";
import { sessionQuery } from "@/lib/auth/session";

/** Signed-out only: welcome, sign-in, forgot password. */
export const Route = createFileRoute("/_guest")({
  validateSearch: authSearchSchema,
  beforeLoad: async ({ context, search }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery);
    if (user) throw redirect({ href: safeRedirect(search.redirect) });
  },
  component: Outlet,
});
