import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

/** Full-screen AI mode surface. Desk sidebar, desk nav, and the floating bar stay off. */
export function AgentWindow({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[#e8edf2] [--desk-nav-h:0px] [--sidebar-w:0px] dark:bg-[#121418]">
      <header className="relative z-10 flex shrink-0 items-center justify-between gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <Link
          to="/agent"
          className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground [&_svg]:block"
        >
          <ArrowLeft />
          Chat
        </Link>
        <div className="flex items-center gap-1">
          <span className="px-2.5 text-sm font-medium">AI actions</span>
          <Link
            to="/hub"
            className="inline-flex h-8 items-center gap-2 rounded-md px-2.5 text-sm text-muted-foreground shadow-none hover:bg-transparent hover:text-foreground [&_svg]:block"
          >
            <ArrowLeft />
            Back to Convene
          </Link>
        </div>
      </header>
      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}
