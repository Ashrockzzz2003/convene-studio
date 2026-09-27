import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router";
import { cn } from "cn";
import { AppErrorScreen, SplashScreen } from "@/components/app-states";
import { DottedLogo } from "@/components/brand/dotted-logo";
import { buttonVariants } from "@/components/ui/button";
import { useDocumentTitle } from "@/lib/use-document-title";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  pendingComponent: SplashScreen,
  errorComponent: ({ error }) => <AppErrorScreen error={error} />,
  notFoundComponent: NotFound,
});

function NotFound() {
  useDocumentTitle("Page not found");
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <DottedLogo size={72} />
      <h1 className="font-heading text-2xl">Page not found</h1>
      <p className="max-w-sm text-muted-foreground">That link doesn't lead anywhere in Convene.</p>
      <Link to="/" className={cn(buttonVariants(), "h-11 rounded-full px-5")}>
        Go home
      </Link>
    </main>
  );
}
