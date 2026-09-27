import { ArrowRightLeft, Clock, Plus, RotateCcw } from "lucide-react";
import { StatusRail } from "@/components/desk/kit";
import {
  DriverCard,
  Journey,
  LegStepper,
  legTone,
  RouteInline,
  TimeBlock,
} from "@/components/transport/bits";
import { Button } from "@/components/ui/button";
import { legTitle, tripClock, tripDay } from "@/lib/transport/sections";
import type { TransportLeg, TripLeg } from "@/lib/transport/types";
import { cn } from "cn";

export function GuestActiveLegCard({
  leg,
  trip,
  now,
  busy,
  hero,
  onChange,
  onCancel,
  onChangePlans,
  onWithdrawChange,
}: {
  leg: TransportLeg;
  trip: TripLeg;
  now: number;
  busy?: boolean;
  hero?: boolean;
  onChange: () => void;
  onCancel: () => void;
  onChangePlans: () => void;
  onWithdrawChange: () => void;
}) {
  const tone = legTone(trip, now);
  const cr = trip.change_request;

  return (
    <article
      className={cn(
        "relative flex flex-col gap-5 overflow-hidden rounded-3xl border bg-card p-5 pl-6",
        hero && "sm:p-6 sm:pl-7",
      )}
    >
      <StatusRail tone={tone} className="inset-y-0 w-1.5 rounded-none" />

      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-2">
          <span className="w-fit rounded bg-muted px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
            {legTitle(leg)}
          </span>
          <TimeBlock iso={trip.expected_at} now={now} size={hero ? "lg" : "md"} />
        </div>
      </header>

      <Journey trip={trip} leg={leg} />
      <LegStepper trip={trip} leg={leg} />

      {trip.status === "ALLOTTED" && trip.fleet ? (
        <DriverCard fleet={trip.fleet} />
      ) : trip.status === "SCHEDULED" ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Clock className="size-3.5" />
          Driver details appear here once assigned
        </p>
      ) : null}

      {cr ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-amber-500/40 bg-amber-500/5 px-3.5 py-2.5">
          <p className="flex min-w-0 items-center gap-2 text-sm">
            <ArrowRightLeft className="size-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <span className="truncate">
              {cr.intent === "CANCEL" ? "Cancel" : "Move"} requested
              {cr.proposed_schedule
                ? ` · ${tripClock(cr.proposed_schedule.expected_at)}, ${tripDay(cr.proposed_schedule.expected_at, now)}`
                : ""}
            </span>
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="shrink-0 rounded-full"
            disabled={busy}
            onClick={onWithdrawChange}
          >
            Withdraw
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {trip.status === "SCHEDULED" ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              disabled={busy}
              onClick={onChange}
            >
              Change
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full text-muted-foreground"
              disabled={busy}
              onClick={onCancel}
            >
              Cancel
            </Button>
          </>
        ) : null}
        {trip.status === "ALLOTTED" && !cr ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            disabled={busy}
            onClick={onChangePlans}
          >
            Change plans
          </Button>
        ) : null}
      </div>
    </article>
  );
}

export function GuestQuietLegCard({
  leg,
  trip,
  now,
  onRebook,
}: {
  leg: TransportLeg;
  trip: TripLeg;
  now: number;
  onRebook?: () => void;
}) {
  const tone = legTone(trip, now);
  return (
    <article className="relative flex items-center gap-4 overflow-hidden rounded-2xl border py-3 pr-3 pl-5 opacity-80">
      <StatusRail tone={tone} />
      <div className="w-[4.75rem] shrink-0">
        <TimeBlock iso={trip.expected_at} now={now} size="sm" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {legTitle(leg)} · {trip.status === "DONE" ? "Done" : "Cancelled"}
        </p>
        <RouteInline trip={trip} leg={leg} className="mt-0.5 text-sm" />
      </div>
      {trip.status === "CANCELLED" && onRebook ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0 rounded-full"
          onClick={onRebook}
        >
          <RotateCcw data-icon="inline-start" />
          Rebook
        </Button>
      ) : null}
    </article>
  );
}

export function AddLegCard({
  leg,
  onAdd,
}: {
  leg: TransportLeg;
  onAdd: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onAdd}
      className="flex w-full items-center justify-center gap-2 rounded-3xl border border-dashed px-5 py-5 text-sm text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
    >
      <Plus className="size-4" />
      {leg === "drop" ? "Add a ride back" : "Add a ride in"}
    </button>
  );
}
