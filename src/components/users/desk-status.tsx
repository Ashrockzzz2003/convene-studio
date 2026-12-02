import { Check, Circle } from "lucide-react";
import type { Registration } from "@/lib/users/types";
import { cn } from "cn";

type DeskFlags = Pick<
  Registration,
  "present" | "present_by" | "kit_issued" | "kit_issued_by"
>;

/** Read-only present / kit status for the main registrations roster. */
export function DeskStatus({
  person,
  layout = "row",
}: {
  person: DeskFlags;
  layout?: "row" | "stack";
}) {
  return (
    <div
      className={cn(
        "flex gap-1.5",
        layout === "stack" ? "flex-col items-stretch" : "flex-wrap items-center",
      )}
      aria-label="On-site status"
    >
      <StatusPill
        done={Boolean(person.present)}
        doneLabel="Checked in"
        pendingLabel="Not checked in"
        by={person.present_by}
      />
      <StatusPill
        done={Boolean(person.kit_issued)}
        doneLabel="Kit issued"
        pendingLabel="Kit pending"
        by={person.kit_issued_by}
      />
    </div>
  );
}

function StatusPill({
  done,
  doneLabel,
  pendingLabel,
  by,
}: {
  done: boolean;
  doneLabel: string;
  pendingLabel: string;
  by?: { email: string; name: string } | null;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[0.68rem] font-medium",
        done
          ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-900 dark:text-emerald-100"
          : "border-border/70 bg-muted/25 text-foreground/65",
      )}
      title={done && by?.email ? by.email : undefined}
    >
      {done ? (
        <Check className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
      ) : (
        <Circle className="size-2.5 shrink-0 opacity-40" aria-hidden />
      )}
      <span>
        {done ? doneLabel : pendingLabel}
        {done && (by?.name || by?.email) ? ` · ${by.name || by.email}` : null}
      </span>
    </span>
  );
}