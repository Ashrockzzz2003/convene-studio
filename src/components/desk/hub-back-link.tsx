import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { getEvent } from "@/lib/events/api";
import { eventKeys } from "@/lib/events/queries";
import { hubBackTarget } from "@/lib/hub-nav";
import { venueDetailQuery } from "@/lib/venues/queries";
import { cn } from "cn";

/**
 * Back control for desk pages opened from Hub.
 * Links to the venue or event the user came from when venueId/eventId are present.
 */
export function HubBackLink({
  venueId,
  eventId,
  label,
  className,
}: {
  venueId?: string | null;
  eventId?: string | null;
  /** Optional override; otherwise uses the venue/event name when loaded. */
  label?: string;
  className?: string;
}) {
  const eventQuery = useQuery({
    queryKey: eventKeys.detail(eventId ?? ""),
    queryFn: ({ signal }) => getEvent(eventId!, signal),
    enabled: !!eventId,
  });

  const resolvedVenueId = venueId || eventQuery.data?.venue_id || undefined;
  const venueQuery = useQuery({
    ...venueDetailQuery(resolvedVenueId ?? ""),
    enabled: !!resolvedVenueId && !eventId,
  });

  const target = hubBackTarget({
    venueId: resolvedVenueId,
    eventId: eventId || undefined,
  });
  if (!target) return null;

  const resolvedLabel =
    label ||
    (target.kind === "event"
      ? eventQuery.data?.name || "Event"
      : venueQuery.data?.name || "Venue");

  return (
    <Link
      to={target.to}
      params={target.params}
      className={cn(
        "-ml-2 mb-2 flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      <ArrowLeft className="size-4" />
      {resolvedLabel}
    </Link>
  );
}
