import { createFileRoute, redirect } from "@tanstack/react-router";
import { isGuest } from "@/lib/auth/types";
import { needsFinance, needsHub, needsPr, needsStay, needsTransport } from "@/lib/access";
import { hasSeenWelcome, sessionQuery } from "@/lib/auth/session";

export const Route = createFileRoute("/")({
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery);
    if (!user) throw redirect({ to: hasSeenWelcome() ? "/sign-in" : "/welcome" });
    if (isGuest(user)) throw redirect({ to: "/home" });
    if (needsHub(user)) throw redirect({ to: "/hub" });
    if (needsTransport(user)) throw redirect({ to: "/transport" });
    if (needsFinance(user)) throw redirect({ to: "/finance" });
    if (needsStay(user)) throw redirect({ to: "/stay" });
    if (needsPr(user)) throw redirect({ to: "/pr" });
    throw redirect({ to: "/home" });
  },
});
