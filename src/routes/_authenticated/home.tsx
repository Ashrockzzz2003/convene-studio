import { createFileRoute, redirect } from "@tanstack/react-router";
import { CarFront, Construction } from "lucide-react";
import { DESK_META } from "@/components/shell/desks";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { needsHub, visibleDesks } from "@/lib/access";
import { useSession } from "@/lib/auth/session";
import { displayName, isGuest } from "@/lib/auth/types";
import { useDocumentTitle } from "@/lib/use-document-title";

/** Landing for people with no web desk yet: guests and Transport/Stay/Finance/PR-only staff. */
export const Route = createFileRoute("/_authenticated/home")({
  beforeLoad: ({ context }) => {
    if (needsHub(context.user)) throw redirect({ to: "/hub", replace: true });
  },
  component: HomePage,
});

function HomePage() {
  useDocumentTitle("Home");
  const user = useSession();
  if (!user) return null;

  const guest = isGuest(user);
  const desks = visibleDesks(user).map((desk) => DESK_META[desk].label);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 sm:px-6 lg:py-16">
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground">Signed in as {user.email}</p>
        <h1 className="font-heading text-3xl tracking-tight">Hi, {displayName(user)}</h1>
      </div>
      <Empty className="rounded-3xl border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">{guest ? <CarFront /> : <Construction />}</EmptyMedia>
          <EmptyTitle>
            {guest ? "Cab bookings are on their way" : "Your desk is coming to the web"}
          </EmptyTitle>
          <EmptyDescription>
            {guest
              ? "Booking and tracking your cab from the browser is next on our list. Until then, use the Convene app or reply to the event team's email."
              : `${desks.join(", ")} ${desks.length > 1 ? "are" : "is"} still app-only. Keep using the Convene app for now — this page will open your desk as soon as it's ready.`}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}
