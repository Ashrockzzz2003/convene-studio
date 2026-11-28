import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export function AiActionsLink({
  pendingCount,
  variant = "button",
  className,
}: {
  pendingCount: number;
  variant?: "button" | "row";
  className?: string;
}) {
  const label = pendingCount > 0 ? `AI actions, ${pendingCount} waiting` : "AI actions";
  const count =
    pendingCount > 0 ? (
      <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums dark:text-amber-300">
        {pendingCount > 99 ? "99+" : pendingCount}
      </span>
    ) : null;

  if (variant === "row") {
    return (
      <Link
        to="/ai-actions"
        aria-label={label}
        className={cn(
          "flex w-full items-center gap-2 rounded-xl border border-foreground/10 bg-background/70 px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-background",
          className,
        )}
      >
        <ShieldCheck className="size-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate">AI actions</span>
        {count ?? <span className="text-xs font-normal text-muted-foreground">Approvals</span>}
      </Link>
    );
  }

  return (
    <Link
      to="/ai-actions"
      aria-label={label}
      className={cn(
        buttonVariants({ variant: "ghost", size: "sm" }),
        "h-8 gap-1.5 px-2.5 text-muted-foreground [&_svg]:block",
        className,
      )}
    >
      <ShieldCheck />
      <span>AI actions</span>
      {count}
    </Link>
  );
}
