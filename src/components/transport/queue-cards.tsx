import { Link } from "@tanstack/react-router";
import { ArrowRightLeft, Plus } from "lucide-react";
import { StatusRail, ToneDot, type Tone, toneText } from "@/components/desk/kit";
import { legTone, RouteInline, TimeBlock } from "@/components/transport/bits";
import { categoryLabel, conferenceRoleLabel } from "@/lib/staff/sections";
import {
  type GuestQueueItem,
  type GuestQueueUrgency,
  legStatusLabel,
  legTitle,
  tripDay,
} from "@/lib/transport/sections";
import type { TripItem } from "@/lib/transport/sections";
import type { TransportLeg } from "@/lib/transport/types";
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
      return "attention";
    case "settled":
      return "success";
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

/** Pickup = arriving on campus (teal). Drop = leaving (violet). */
function legChip(leg: TransportLeg) {
  return leg === "pickup"
    ? "bg-teal-500/15 text-teal-900 dark:text-teal-200"
    : "bg-violet-500/15 text-violet-900 dark:text-violet-200";
}

const toneChip: Record<Tone, string> = {
  danger: "bg-destructive/15 text-destructive",
  attention: "bg-amber-500/15 text-amber-900 dark:text-amber-200",
  info: "bg-sky-500/15 text-sky-800 dark:text-sky-200",
  success: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  muted: "bg-muted text-muted-foreground",
};

/** Quiet row cue — direction stripe only; status stays on the time/chip. */
function legRowAccent(leg: TransportLeg) {
  return leg === "pickup"
    ? "border-l-2 border-l-teal-500/40"
    : "border-l-2 border-l-violet-500/40";
}

/** One guest/request card with pickup + drop status rows inside. */
export function GuestQueueCard({
  item,
  now,
  legs: legsOverride,
  showNeedsDrop,
}: {
  item: GuestQueueItem;
  now: number;
  /** When set (e.g. after desk filters), only these legs are shown. */
  legs?: GuestQueueItem["legs"];
  showNeedsDrop?: boolean;
}) {
  const { request, urgency, needsDrop } = item;
  const legs = legsOverride ?? item.legs;
  const dropPlaceholder = showNeedsDrop ?? needsDrop;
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
        "relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-colors hover:bg-muted/30",
        urgency === "overdue" && "border-destructive/35",
        urgency === "change" && "border-amber-500/40",
        urgency === "needs" && "border-amber-500/25",
      )}
    >
      <StatusRail tone={tone} className="inset-y-auto top-3 left-0 h-10" />
      <div className="flex items-start gap-3 px-4 py-3.5 pl-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-muted text-sm font-semibold text-muted-foreground">
          {initials || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="truncate font-medium">{request.guest_name}</p>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase",
                toneChip[tone],
              )}
            >
              {urgencyLabel(urgency)}
            </span>
          </div>
          <p className="truncate text-sm text-muted-foreground">{request.guest_email}</p>
          {request.type || request.conference_role ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground/80">
              {[
                request.type ? categoryLabel(request.type) : null,
                request.conference_role
                  ? conferenceRoleLabel(request.conference_role)
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
        </div>
      </div>

      <ul className="flex flex-col border-t border-border/50">
        {legs
          .filter((legItem) => legItem.leg === "pickup")
          .map((legItem) => (
            <LegStatusRow key={legItem.key} item={legItem} now={now} />
          ))}
        {legs
          .filter((legItem) => legItem.leg === "drop")
          .map((legItem) => (
            <LegStatusRow key={legItem.key} item={legItem} now={now} />
          ))}
        {dropPlaceholder ? (
          <li className="flex items-center gap-3 border-t border-dashed border-border/70 border-l-2 border-l-violet-500/40 px-4 py-2.5 pl-5 text-xs">
            <ToneDot tone="muted" />
            <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase", legChip("drop"))}>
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
        legRowAccent(leg),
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
              legChip(leg),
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
            "max-w-[5.5rem] shrink-0 truncate rounded px-1.5 py-0.5 font-mono text-[0.65rem] tracking-wide",
            toneChip[tone],
          )}
          title={trip.fleet.registration_number}
        >
          {trip.fleet.registration_number}
        </span>
      ) : null}
    </li>
  );
}
