import { createFileRoute, redirect } from "@tanstack/react-router";
import { Construction } from "lucide-react";
import { GuestHome } from "@/components/transport/guest-home";
import { DESK_META } from "@/components/shell/desks";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  needsFinance,
  needsHub,
  needsPr,
  needsStay,
  needsTransport,
  visibleDesks,
} from "@/lib/access";
import { useSession } from "@/lib/auth/session";
import { displayName, isGuest } from "@/lib/auth/types";
import { useDocumentTitle } from "@/lib/use-document-title";

/** Landing for guests (cab self-serve) and staff whose desks aren't on the web yet. */
export const Route = createFileRoute("/_authenticated/home")({
  beforeLoad: ({ context }) => {
    const { user } = context;
    if (needsHub(user)) throw redirect({ to: "/hub", replace: true });
    if (!isGuest(user) && needsTransport(user)) {
      throw redirect({ to: "/transport", replace: true });
    }
    if (!isGuest(user) && needsFinance(user)) {
      throw redirect({ to: "/finance", replace: true });
    }
    if (!isGuest(user) && needsStay(user)) {
      throw redirect({ to: "/stay", replace: true });
    }
    if (!isGuest(user) && needsPr(user)) {
      throw redirect({ to: "/pr", replace: true });
    }
  },
  component: HomePage,
});

function HomePage() {
  useDocumentTitle("Home");
  const user = useSession();
  if (!user) return null;

  if (isGuest(user)) return <GuestHome user={user} />;

  const desks = visibleDesks(user).map((desk) => DESK_META[desk].label);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 sm:px-6 lg:py-16">
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground">Signed in as {user.email}</p>
        <h1 className="font-heading text-3xl tracking-tight">Hi, {displayName(user)}</h1>
      </div>
      <Empty className="rounded-3xl border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Construction />
          </EmptyMedia>
          <EmptyTitle>Your desk is coming to the web</EmptyTitle>
          <EmptyDescription>
            {desks.length
              ? `${desks.join(", ")} ${desks.length > 1 ? "are" : "is"} still app-only. Keep using the Convene app for now — this page will open your desk as soon as it's ready.`
              : "Keep using the Convene app for now."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
