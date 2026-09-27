import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ChevronRight, Mic } from "lucide-react";
import { type ConveneEvent } from "@/lib/events/types";
import { useNow } from "@/lib/use-now";
import {
  dateTile,
  type EventPhase,
  eventPhase,
  formatTimeRange,
  phaseLabel,
} from "@/lib/events/timing";

export function EventDateTile({
  iso,
  phase,
  size = "md",
}: {
  iso: string;
  phase: EventPhase;
  size?: "md" | "lg";
}) {
  const { weekday, day, month } = dateTile(iso);
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 flex-col items-center justify-center rounded-xl border leading-none",
        size === "md" ? "size-14 gap-0.5" : "size-16 gap-1",
        phase === "live" && "border-transparent bg-success text-success-foreground",
        phase === "upcoming" && "bg-accent/60 text-accent-foreground dark:border-transparent",
        phase === "ended" && "bg-muted/50 text-muted-foreground",
      )}
    >
      <span className="text-[0.65rem] font-medium tracking-wide uppercase">{weekday}</span>
      <span className={cn("font-heading", size === "md" ? "text-xl" : "text-2xl")}>{day}</span>
      <span className="text-[0.65rem] font-medium tracking-wide uppercase">{month}</span>
    </span>
  );
}

export function PhaseBadge({ event, className }: { event: ConveneEvent; className?: string }) {
  const now = useNow();
  const phase = eventPhase(event, now);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        phase === "live" && "bg-success text-success-foreground",
        phase === "upcoming" && "bg-accent text-accent-foreground",
        phase === "ended" && "bg-muted text-muted-foreground",
        className,
      )}
    >
      {phase === "live" ? (
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-current" />
        </span>
      ) : null}
      {phaseLabel(event, now)}
    </span>
  );
}

const DAY = 24 * 3_600_000;

export function EventRow({ event }: { event: ConveneEvent }) {
  const now = useNow();
  const phase = eventPhase(event, now);
  // Beyond a day out, the date tile and time already say everything the badge would.
  const soon = phase === "live" || new Date(event.start_at).getTime() - now < DAY;
  return (
    <Link
      to="/hub/venues/$venueId/events/$eventId"
      params={{ venueId: event.venue_id, eventId: event.id }}
      className={cn(
        "group flex items-center gap-4 rounded-2xl border bg-card p-3 pr-4 outline-none transition-[border-color,box-shadow] hover:border-foreground/15 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50",
        phase === "ended" && "bg-card/60",
      )}
    >
      <EventDateTile iso={event.start_at} phase={phase} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn("font-semibold", phase === "ended" && "text-foreground/75")}>
            {event.name}
          </span>
          {phase !== "ended" && soon ? <PhaseBadge event={event} /> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
          <span className="tabular-nums">{formatTimeRange(event.start_at, event.end_at)}</span>
          <span className="flex items-center gap-1">
            <Mic className="size-3.5" />
            {event.speaker_count === 0
              ? "No speakers yet"
              : `${event.speaker_count} ${event.speaker_count === 1 ? "speaker" : "speakers"}`}
          </span>
        </div>
        {event.latest_status?.message ? (
          <p className="line-clamp-1 text-sm text-foreground/80">{event.latest_status.message}</p>
        ) : null}
      </div>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}
