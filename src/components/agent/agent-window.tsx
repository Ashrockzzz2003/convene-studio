import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";

/** Full-screen AI mode surface. Desk sidebar, desk nav, and the floating bar stay off. */
export function AgentWindow({ children }: { children: ReactNode }) {
  const linkClass = cn(
    buttonVariants({ variant: "ghost", size: "sm" }),
    "h-8 gap-1.5 px-2.5 text-muted-foreground [&_svg]:block",
  );

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[#e8edf2] [--desk-nav-h:0px] [--sidebar-w:0px] dark:bg-[#121418]">
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-background/50 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-sm sm:px-6">
        <Link to="/agent" className={linkClass}>
          <ArrowLeft />
          Chat
        </Link>
        <p className="truncate px-2 text-sm font-medium text-foreground">AI actions</p>
        <Link to="/hub" className={cn(linkClass, "gap-2")}>
          <ArrowLeft />
          <span className="hidden sm:inline">Back to Convene</span>
          <span className="sm:hidden">Convene</span>
        </Link>
      </header>
      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
