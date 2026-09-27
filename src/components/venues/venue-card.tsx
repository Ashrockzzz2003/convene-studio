import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ChevronRight, EyeOff } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { VENUE_KIND, VenueKindTile } from "@/components/venues/venue-kind";
import { formatDateTime, formatRelative } from "@/lib/format";
import { type Venue, venueKind } from "@/lib/venues/types";

/** A compact row on phones, a card from `sm` up. */
export function VenueCard({ venue }: { venue: Venue }) {
  const kind = venueKind(venue);
  return (
    <Link
      to="/hub/venues/$venueId"
      params={{ venueId: venue.id }}
      className={cn(
        "group relative flex h-full gap-4 rounded-2xl border bg-card p-4 text-card-foreground outline-none transition-[border-color,box-shadow,transform] hover:border-foreground/15 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.99] sm:flex-col sm:p-5",
        venue.is_hidden && "border-dashed bg-card/60",
      )}
    >
      <VenueKindTile kind={kind} className={cn(venue.is_hidden && "opacity-60")} />
      <ChevronRight className="absolute top-4 right-4 size-5 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground sm:top-5 sm:right-5" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pr-6 sm:pr-0">
        <h3 className="text-base leading-snug font-semibold text-balance">{venue.name}</h3>
        {venue.description ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">{venue.description}</p>
        ) : null}
        <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground sm:mt-auto sm:pt-3">
          <span className="flex items-center gap-1.5 font-medium text-foreground/80">
            <span className={cn("size-2 rounded-full", VENUE_KIND[kind].dot)} />
            {VENUE_KIND[kind].label}
          </span>
          {venue.is_hidden ? (
            <span className="flex items-center gap-1">
              <EyeOff className="size-3.5" /> Hidden
            </span>
          ) : null}
          <span className="ml-auto truncate" title={formatDateTime(venue.updated_at)}>
            Updated {formatRelative(venue.updated_at)}
          </span>
        </div>
      </div>
    </Link>
  );
}

export function VenueCardSkeleton() {
  return (
    <div className="flex gap-4 rounded-2xl border bg-card p-4 sm:flex-col sm:p-5">
      <Skeleton className="size-11 shrink-0 rounded-xl" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-5 w-3/5" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-3.5 w-24 sm:mt-3" />
      </div>
    </div>
  );
}
