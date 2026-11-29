import { useState } from "react";
import { Check } from "lucide-react";
import { ConfirmDialog } from "@/components/desk/kit";
import { Button } from "@/components/ui/button";
import type { Registration } from "@/lib/users/types";
import { cn } from "cn";

export function DeskFlags({
  person,
  canWrite,
  pending,
  onPatch,
  layout = "row",
  emphasize,
  variant = "roster",
}: {
  person: Registration;
  canWrite: boolean;
  pending?: boolean;
  onPatch: (body: { email: string; present?: boolean; kit_issued?: boolean }) => void;
  layout?: "row" | "stack" | "grid";
  emphasize?: "present" | "kit";
  /** Desk check-in: solid actions, combine shortcut, muted done badges. */
  variant?: "roster" | "desk";
}) {
  const [clearing, setClearing] = useState<null | "present" | "kit">(null);
  const present = Boolean(person.present);
  const kit = Boolean(person.kit_issued);

  if (!canWrite) {
    if (!present && !kit) return null;
    return (
      <div className={cn("flex gap-1.5", layout === "stack" ? "flex-col items-stretch" : "flex-wrap")}>
        {present ? <FlagBadge label="Checked in" /> : null}
        {kit ? <FlagBadge label="Kit issued" /> : null}
      </div>
    );
  }

  const isDesk = variant === "desk";
  const gridLayout = layout === "grid" || (isDesk && layout !== "stack" && layout !== "row");

  return (
    <>
      <div
        className={cn(
          isDesk ? "flex w-full flex-col gap-2" : "flex gap-1.5",
          !isDesk && layout === "stack" ? "flex-col items-stretch" : !isDesk && "flex-wrap",
        )}
        role="group"
        aria-label="Desk check-in"
      >
        {isDesk && !present && !kit ? (
          <Button
            type="button"
            size="lg"
            disabled={pending}
            className="h-11 w-full rounded-xl text-sm font-semibold"
            onClick={() =>
              onPatch({ email: person.email, present: true, kit_issued: true })
            }
          >
            Check in + issue kit
          </Button>
        ) : null}
        <div
          className={cn(
            gridLayout ? "grid w-full grid-cols-2 gap-2" : "contents",
          )}
        >
          {isDesk ? (
            <>
              <DeskAction
                done={present}
                doneLabel="Checked in"
                actionLabel="Mark present"
                disabled={pending}
                primary={!present && (kit || emphasize !== "kit")}
                onMark={() => onPatch({ email: person.email, present: true })}
                onUndo={() => setClearing("present")}
              />
              <DeskAction
                done={kit}
                doneLabel="Kit issued"
                actionLabel="Issue kit"
                disabled={pending}
                primary={!kit && (present || emphasize === "kit")}
                onMark={() => onPatch({ email: person.email, kit_issued: true })}
                onUndo={() => setClearing("kit")}
              />
            </>
          ) : (
            <>
              <RosterAction
                done={present}
                doneLabel="Present"
                actionLabel="Mark present"
                disabled={pending}
                large={emphasize === "present"}
                onMark={() => onPatch({ email: person.email, present: true })}
                onClear={() => setClearing("present")}
              />
              <RosterAction
                done={kit}
                doneLabel="Kit issued"
                actionLabel="Issue kit"
                disabled={pending}
                large={emphasize === "kit"}
                onMark={() => onPatch({ email: person.email, kit_issued: true })}
                onClear={() => setClearing("kit")}
              />
            </>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={clearing != null}
        onOpenChange={(open) => {
          if (!open) setClearing(null);
        }}
        title={clearing === "kit" ? "Clear kit issued?" : "Mark as not checked in?"}
        description={
          clearing === "kit"
            ? `${person.name} will show as still waiting for a kit.`
            : `${person.name} will show as not checked in at the desk.`
        }
        confirmLabel="Undo"
        cancelLabel="Keep"
        pending={pending}
        onConfirm={() => {
          if (clearing === "kit") onPatch({ email: person.email, kit_issued: false });
          else if (clearing === "present") onPatch({ email: person.email, present: false });
          setClearing(null);
        }}
      />
    </>
  );
}

function DeskAction({
  done,
  doneLabel,
  actionLabel,
  disabled,
  primary,
  onMark,
  onUndo,
}: {
  done: boolean;
  doneLabel: string;
  actionLabel: string;
  disabled?: boolean;
  primary?: boolean;
  onMark: () => void;
  onUndo: () => void;
}) {
  if (done) {
    return (
      <div className="flex h-10 items-center justify-between gap-1 rounded-lg border border-border/80 bg-muted/35 px-2.5">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Check className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <span className="truncate">{doneLabel}</span>
        </span>
        <button
          type="button"
          disabled={disabled}
          className="shrink-0 text-[0.65rem] font-medium text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground disabled:opacity-50"
          onClick={onUndo}
        >
          Undo
        </button>
      </div>
    );
  }
  return (
    <Button
      type="button"
      size="sm"
      variant={primary ? "default" : "secondary"}
      disabled={disabled}
      className={cn(
        "h-10 w-full min-w-0 rounded-lg text-xs font-semibold",
        primary && "shadow-sm",
      )}
      onClick={onMark}
    >
      {actionLabel}
    </Button>
  );
}

function RosterAction({
  done,
  doneLabel,
  actionLabel,
  disabled,
  large,
  onMark,
  onClear,
}: {
  done: boolean;
  doneLabel: string;
  actionLabel: string;
  disabled?: boolean;
  large?: boolean;
  onMark: () => void;
  onClear: () => void;
}) {
  return (
    <Button
      type="button"
      size={large ? "lg" : "sm"}
      variant="outline"
      disabled={disabled}
      aria-pressed={done}
      className={cn(
        "min-w-0 justify-start gap-1.5 rounded-lg px-2.5 text-left text-xs font-medium shadow-none",
        large ? "h-12 w-full text-sm gap-2 rounded-xl px-3" : "h-8",
        done
          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-900 hover:bg-emerald-500/20 dark:text-emerald-100"
          : "border-dashed border-foreground/25 bg-transparent text-foreground hover:border-foreground/40 hover:bg-muted/50",
      )}
      onClick={() => (done ? onClear() : onMark())}
    >
      {done ? (
        <Check className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
      ) : null}
      <span className="truncate">{done ? doneLabel : actionLabel}</span>
    </Button>
  );
}

function FlagBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-100">
      <Check className="size-3.5 shrink-0" aria-hidden />
      {label}
    </span>
  );
}