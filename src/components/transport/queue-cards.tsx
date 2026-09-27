import { Link } from "@tanstack/react-router";
import { ArrowRightLeft, Plus } from "lucide-react";
import { StatusRail } from "@/components/desk/kit";
import { legTone, RouteInline, TimeBlock } from "@/components/transport/bits";
import { legTitle, tripDay } from "@/lib/transport/sections";
import type { TripItem } from "@/lib/transport/sections";
import type { TransportRequest } from "@/lib/transport/types";
import { cn } from "cn";

export function TripQueueCard({ item, now }: { item: TripItem; now: number }) {
  const { request, leg, trip } = item;
  const tone = legTone(trip, now);
  const settled = trip.status === "DONE" || trip.status === "CANCELLED";
  return (
    <Link
      to="/transport/$requestId"
      params={{ requestId: request.id }}
      className={cn(
        "relative flex items-center gap-4 overflow-hidden rounded-2xl border bg-card py-3 pr-4 pl-5 transition-colors hover:bg-muted/40",
        trip.change_request && "border-amber-500/40 bg-amber-500/[0.04]",
        settled && "opacity-75",
      )}
    >
      <StatusRail tone={tone} />
      <div className="w-[4.75rem] shrink-0">
        <TimeBlock iso={trip.expected_at} now={now} size="sm" tone={tone} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate font-medium">
          <span className="truncate">{request.guest_name}</span>
          {trip.change_request ? (
            <ArrowRightLeft
              className="size-3.5 shrink-0 text-amber-600 dark:text-amber-300"
              aria-label="Guest asked for a change"
            />
          ) : null}
        </p>
        <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase">
            {legTitle(leg)}
          </span>
          <RouteInline trip={trip} leg={leg} />
        </p>
      </div>
      {trip.fleet && !settled ? (
        <span className="hidden shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[0.7rem] tracking-wide text-foreground/80 sm:inline">
          {trip.fleet.registration_number}
        </span>
      ) : null}
    </Link>
  );
}

export function NoDropCard({ request, now }: { request: TransportRequest; now: number }) {
  const expected = request.pickup?.expected_at;
  const day = expected ? tripDay(expected, now) : null;
  const arrived = day
    ? `Arrived ${/^(Today|Yesterday|Tomorrow)$/.test(day) ? day.toLowerCase() : day}`
    : "Arrived";
  return (
    <Link
      to="/transport/$requestId"
      params={{ requestId: request.id }}
      className="flex items-center gap-4 rounded-2xl border border-dashed py-3 pr-4 pl-5 transition-colors hover:bg-muted/40"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{request.guest_name}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{arrived}</p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs">
        <Plus className="size-3" />
        Drop
      </span>
    </Link>
  );
}
