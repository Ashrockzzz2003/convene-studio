import { Link } from "@tanstack/react-router";
import { ArrowRightLeft, Plus } from "lucide-react";
import { StatusRail, ToneDot, type Tone, toneText } from "@/components/desk/kit";
import { legTone, RouteInline, TimeBlock } from "@/components/transport/bits";
import {
  type GuestQueueItem,
  type GuestQueueUrgency,
  legStatusLabel,
  legTitle,
  tripDay,
} from "@/lib/transport/sections";
import type { TripItem } from "@/lib/transport/sections";
import { cn } from "cn";

function urgencyTone(urgency: GuestQueueUrgency): Tone {
  switch (urgency) {
    case "overdue":
      return "danger";
    case "change":
    case "needs":
      return "attention";
    case "assigned":
      return "info";
    case "nodrop":
    case "settled":
      return "muted";
  }
}

function urgencyLabel(urgency: GuestQueueUrgency): string {
  switch (urgency) {
    case "overdue":
      return "Overdue";
    case "change":
      return "Guest change";
    case "needs":
      return "Needs cab";
    case "assigned":
      return "Assigned";
    case "nodrop":
      return "Needs drop";
    case "settled":
      return "Done";
  }
}

const toneSurface: Record<Tone, string> = {
  danger: "bg-destructive/[0.06]",
  attention: "bg-amber-500/[0.08]",
  info: "bg-sky-500/[0.07]",
  success: "bg-emerald-500/[0.07]",
  muted: "bg-muted/40",
};

const toneChip: Record<Tone, string> = {
  danger: "bg-destructive/15 text-destructive",
  attention: "bg-amber-500/15 text-amber-900 dark:text-amber-200",
  info: "bg-sky-500/15 text-sky-800 dark:text-sky-200",
  success: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  muted: "bg-muted text-muted-foreground",
};

/** One guest/request card with pickup + drop status rows inside. */
export function GuestQueueCard({ item, now }: { item: GuestQueueItem; now: number }) {
  const { request, legs, urgency, needsDrop } = item;
  const tone = urgencyTone(urgency);
  const initials = request.guest_name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <Link
      to="/transport/$requestId"
      params={{ requestId: request.id }}
      className={cn(
        "relative flex flex-col overflow-hidden rounded-2xl border bg-card transition-colors hover:bg-muted/30",
        urgency === "change" && "border-amber-500/40",
      )}
    >
      <StatusRail tone={tone} />
      <div className="flex items-start gap-3 px-4 py-3.5 pl-5">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-2xl text-sm font-semibold",
            tone === "danger" && "bg-destructive/10 text-destructive",
            tone === "attention" && "bg-amber-500/15 text-amber-900 dark:text-amber-200",
            tone === "info" && "bg-sky-500/10 text-sky-700 dark:text-sky-300",
            (tone === "muted" || tone === "success") && "bg-muted text-muted-foreground",
          )}
        >
          {initials || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <p className="truncate font-medium">{request.guest_name}</p>
            <span
              className={cn(
                "text-[0.65rem] font-medium tracking-wide uppercase",
                toneText[tone],
              )}
            >
              {urgencyLabel(urgency)}
            </span>
          </div>
          <p className="truncate text-sm text-muted-foreground">{request.guest_email}</p>
        </div>
      </div>

      <ul className="flex flex-col border-t border-border/70">
        {legs.map((legItem) => (
          <LegStatusRow key={legItem.key} item={legItem} now={now} />
        ))}
        {needsDrop ? (
          <li
            className={cn(
              "flex items-center gap-3 border-t border-dashed border-border/70 px-4 py-2.5 pl-5 text-xs",
              toneSurface.muted,
            )}
          >
            <ToneDot tone="muted" />
            <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase", toneChip.muted)}>
              Drop
            </span>
            <span className="min-w-0 flex-1 text-muted-foreground">Not booked yet</span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-muted-foreground">
              <Plus className="size-3" />
              Add
            </span>
          </li>
        ) : null}
      </ul>
    </Link>
  );
}

function LegStatusRow({ item, now }: { item: TripItem; now: number }) {
  const { leg, trip } = item;
  const tone = legTone(trip, now);
  const settled = trip.status === "DONE" || trip.status === "CANCELLED";

  return (
    <li
      className={cn(
        "flex items-center gap-3 border-t border-border/40 px-4 py-2.5 pl-5 first:border-t-0",
        toneSurface[tone],
        settled && "opacity-80",
      )}
    >
      <ToneDot tone={tone} pulse={tone === "danger" || tone === "attention"} />
      <div className="w-[4.25rem] shrink-0">
        <TimeBlock iso={trip.expected_at} now={now} size="sm" tone={tone} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs font-medium">
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-[0.65rem] tracking-wide uppercase",
              toneChip[tone],
            )}
          >
            {legTitle(leg)}
          </span>
          <span className={cn(toneText[tone])}>{legStatusLabel(trip.status)}</span>
          {trip.change_request ? (
            <ArrowRightLeft
              className="size-3 shrink-0 text-amber-600 dark:text-amber-300"
              aria-label="Guest asked for a change"
            />
          ) : null}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          <RouteInline trip={trip} leg={leg} />
          {settled ? (
            <span className="text-muted-foreground/80"> · {tripDay(trip.expected_at, now)}</span>
          ) : null}
        </p>
      </div>
      {trip.fleet && !settled ? (
        <span
          className={cn(
            "hidden shrink-0 rounded px-1.5 py-0.5 font-mono text-[0.7rem] tracking-wide sm:inline",
            toneChip[tone],
          )}
        >
          {trip.fleet.registration_number}
        </span>
      ) : null}
    </li>
  );
}
