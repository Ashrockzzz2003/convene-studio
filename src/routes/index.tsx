import { createFileRoute, redirect } from "@tanstack/react-router";
import { needsHub } from "@/lib/access";
import { hasSeenWelcome, sessionQuery } from "@/lib/auth/session";

export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery);
    if (user) throw redirect({ to: needsHub(user) ? "/hub" : "/home" });
    throw redirect({ to: hasSeenWelcome() ? "/sign-in" : "/welcome" });
  },
});
