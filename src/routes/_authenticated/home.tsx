import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { DottedLogo } from "@/components/brand/dotted-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useSession, useSignOut } from "@/lib/auth/session";
import { displayName, isGuest, roleSummary } from "@/lib/auth/types";
import { useDocumentTitle } from "@/lib/use-document-title";

export const Route = createFileRoute("/_authenticated/home")({
  component: HomePage,
});

function HomePage() {
  useDocumentTitle("Home");
  const user = useSession();
  const signOut = useSignOut();
  const navigate = useNavigate();

  if (!user) return null;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between border-b bg-surface px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <DottedLogo size={28} />
          <span className="font-heading text-lg tracking-tight">Convene</span>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button
            variant="ghost"
            className="rounded-full"
            disabled={signOut.isPending}
            onClick={() =>
              signOut.mutate(undefined, {
                onSettled: () => navigate({ to: "/sign-in", replace: true }),
              })
            }
          >
            {signOut.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <LogOut data-icon="inline-start" />
            )}
            Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2">
          <p className="text-muted-foreground">Signed in as {user.email}</p>
          <h1 className="font-heading text-3xl tracking-tight">Hi, {displayName(user)}</h1>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{roleSummary(user)}</Badge>
          </div>
        </div>
        <p className="rounded-2xl border bg-card p-5 text-muted-foreground">
          {isGuest(user) ? "Your cab bookings will appear here." : "Your desks will appear here."}
        </p>
      </main>
    </div>
  );
}
