import { createFileRoute, redirect } from "@tanstack/react-router";
import { isGuest } from "@/lib/auth/types";
import { homePathFor } from "@/lib/access";
import { hasSeenWelcome, sessionQuery } from "@/lib/auth/session";

export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery);
    if (!user) throw redirect({ to: hasSeenWelcome() ? "/sign-in" : "/welcome" });
    if (isGuest(user)) throw redirect({ to: "/home" });
    throw redirect({ to: homePathFor(user) });
  },
});
