import { CalendarDays, CalendarPlus, ChevronDown, RotateCw } from "lucide-react";
import { useState } from "react";
import { EventFormDialog } from "@/components/events/event-form-dialog";
import { EventRow } from "@/components/events/event-bits";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { canEventWrite } from "@/lib/access";
import type { User } from "@/lib/auth/types";
import { useVenueEvents } from "@/lib/events/queries";
import { groupEvents } from "@/lib/events/timing";
import type { ConveneEvent } from "@/lib/events/types";
import { useNow } from "@/lib/use-now";
import type { Venue } from "@/lib/venues/types";

const PAST_PREVIEW = 3;

/** The events a hall venue hosts: happening now, then upcoming, then past. */
export function VenueEvents({ user, venue }: { user: User; venue: Venue }) {
  const events = useVenueEvents(venue.id);
  const writer = canEventWrite(user, venue.org_id);
  const [creating, setCreating] = useState(false);
  const [showAllPast, setShowAllPast] = useState(false);

  const now = useNow();
  const groups = groupEvents(events.data ?? [], now);
  const total = events.data?.length ?? 0;
  const past = showAllPast ? groups.past : groups.past.slice(0, PAST_PREVIEW);

  return (
    <section aria-labelledby="venue-events" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="venue-events" className="flex items-baseline gap-2 text-lg font-semibold">
          Events
          {total ? (
            <span className="text-sm font-normal text-muted-foreground">{total}</span>
          ) : null}
        </h2>
        {writer && total > 0 ? (
          <Button
            variant="outline"
            className="h-9 rounded-full px-4"
            onClick={() => setCreating(true)}
          >
            <CalendarPlus data-icon="inline-start" />
            New event
          </Button>
        ) : null}
      </div>

      {events.isPending ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : events.error ? (
        <Empty className="rounded-2xl border border-dashed py-10">
          <EmptyHeader>
            <EmptyTitle>Couldn't load events</EmptyTitle>
            <EmptyDescription>{events.error.message}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" className="rounded-full" onClick={() => events.refetch()}>
              <RotateCw data-icon="inline-start" />
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      ) : total === 0 ? (
        <Empty className="rounded-2xl border border-dashed py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarDays />
            </EmptyMedia>
            <EmptyTitle>Nothing scheduled here yet</EmptyTitle>
            <EmptyDescription>
              {writer
                ? "Schedule the first event — speakers, registrations and the gate all live inside it."
                : "When the hall team schedules an event here, it'll show up in this list."}
            </EmptyDescription>
          </EmptyHeader>
          {writer ? (
            <EmptyContent>
              <Button className="h-10 rounded-full px-5" onClick={() => setCreating(true)}>
                <CalendarPlus data-icon="inline-start" />
                Schedule an event
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="flex flex-col gap-5">
          <EventGroup title="Happening now" events={groups.live} />
          <EventGroup title="Upcoming" events={groups.upcoming} />
          {groups.past.length ? (
            <div className="flex flex-col gap-2">
              <EventGroup title="Past" events={past} />
              {groups.past.length > PAST_PREVIEW ? (
                <Button
                  variant="ghost"
                  className="w-fit rounded-full text-muted-foreground"
                  aria-expanded={showAllPast}
                  onClick={() => setShowAllPast((v) => !v)}
                >
                  <ChevronDown
                    data-icon="inline-start"
                    className={
                      showAllPast ? "rotate-180 transition-transform" : "transition-transform"
                    }
                  />
                  {showAllPast ? "Show fewer" : `Show all ${groups.past.length} past events`}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {writer ? (
        <EventFormDialog
          open={creating}
          onOpenChange={setCreating}
          venueId={venue.id}
          venueName={venue.name}
        />
      ) : null}
    </section>
  );
}

function EventGroup({ title, events }: { title: string; events: ConveneEvent[] }) {
  if (!events.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
      <ul className="flex flex-col gap-2">
        {events.map((event) => (
          <li key={event.id}>
            <EventRow event={event} />
          </li>
        ))}
      </ul>
    </div>
  );
}
