import { GraduationCap } from "lucide-react";
import { cn } from "cn";

/** Roster chip for registrants who volunteered as mentees. */
export function MenteeBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-md border border-indigo-500/35 bg-indigo-500/12 px-1.5 text-[0.68rem] font-medium text-indigo-950 dark:text-indigo-100",
        className,
      )}
    >
      <GraduationCap className="size-3 shrink-0" aria-hidden />
      Mentee
    </span>
  );
}
