import {
  Building2,
  CarFront,
  Check,
  GraduationCap,
  MapPin,
  Phone,
  Plane,
  TrainFront,
  X,
} from "lucide-react";
import { type Step, Stepper, type Tone } from "@/components/desk/kit";
import {
  campusLabel,
  isOverdue,
  legStatusLabel,
  locationLabel,
  tripClock,
  tripDay,
  tripRelative,
} from "@/lib/transport/sections";
import type {
  CampusLocation,
  Fleet,
  LegLocation,
  TransportLeg,
  TripLeg,
} from "@/lib/transport/types";
import { cn } from "cn";

export function legTone(trip: TripLeg, now: number): Tone {
  switch (trip.status) {
    case "SCHEDULED":
      return isOverdue(trip, now) ? "danger" : "attention";
    case "ALLOTTED":
      return trip.change_request ? "attention" : "info";
    case "DONE":
      return "success";
    case "CANCELLED":
      return "muted";
  }
}

export function PlaceIcon({
  location,
  className,
}: {
  location: LegLocation | CampusLocation;
  className?: string;
}) {
  const Icon =
    location === "AIRPORT"
      ? Plane
      : location === "RAILWAY_STATION"
        ? TrainFront
        : location === "GOOGLE_MAPS_URL"
          ? MapPin
          : location === "COLLEGE"
            ? GraduationCap
            : Building2;
  return <Icon className={className} aria-hidden />;
}

function offCampusLabel(trip: TripLeg) {
  return trip.location === "GOOGLE_MAPS_URL" ? "Map pin" : locationLabel(trip.location);
}

function isMapsPin(place: LegLocation | CampusLocation) {
  return place === "GOOGLE_MAPS_URL";
}

/** Official Google Maps pin (Wikimedia Commons, 2026 icon). */
export function GoogleMapsGlyph({ className }: { className?: string }) {
  return (
    <img
      src="/brand/google-maps.png"
      alt=""
      width={20}
      height={20}
      decoding="async"
      className={cn("size-3.5 object-contain", className)}
      aria-hidden
    />
  );
}

/**
 * Opens the pin URL. Rendered as a button so it works inside queue card <Link>s.
 */
export function GoogleMapsLink({
  href,
  compact = false,
  className,
}: {
  href: string;
  compact?: boolean;
  className?: string;
}) {
  const label = compact ? "Google Maps" : "Open in Google Maps";
  return (
    <button
      type="button"
      aria-label="Open in Google Maps"
      title="Open in Google Maps"
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1 rounded-sm text-left font-medium text-sky-700 underline-offset-2 hover:underline dark:text-sky-300",
        className,
      )}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        window.open(href, "_blank", "noopener,noreferrer");
      }}
    >
      <GoogleMapsGlyph className="size-3.5 shrink-0" />
      <span className="truncate">{label}</span>
    </button>
  );
}

function endpoints(trip: TripLeg, leg: TransportLeg) {
  const off = { place: trip.location, label: offCampusLabel(trip), href: trip.maps_url };
  const campus = {
    place: trip.campus_location as LegLocation | CampusLocation,
    label: campusLabel(trip.campus_location),
    href: null as string | null | undefined,
  };
  return leg === "pickup" ? [off, campus] : [campus, off];
}

function RouteEndpoint({
  point,
  compact,
}: {
  point: {
    place: LegLocation | CampusLocation;
    label: string;
    href?: string | null;
  };
  compact?: boolean;
}) {
  if (isMapsPin(point.place) && point.href) {
    return <GoogleMapsLink href={point.href} compact={compact} />;
  }
  return (
    <>
      <PlaceIcon location={point.place} className="size-3.5 shrink-0 opacity-70" />
      <span className="truncate">{point.label}</span>
    </>
  );
}

/** Icon-led "from → to" on one line, for list rows. */
export function RouteInline({
  trip,
  leg,
  className,
}: {
  trip: TripLeg;
  leg: TransportLeg;
  className?: string;
}) {
  const [from, to] = endpoints(trip, leg);
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <RouteEndpoint point={from!} compact />
      <span aria-hidden className="h-px w-3 shrink-0 bg-current opacity-40" />
      <RouteEndpoint point={to!} compact />
    </span>
  );
}

/** Two-node journey with a connector, for detail cards. */
export function Journey({ trip, leg }: { trip: TripLeg; leg: TransportLeg }) {
  const [from, to] = endpoints(trip, leg);
  const node = (point: typeof from) => {
    if (isMapsPin(point!.place) && point!.href) {
      return (
        <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-muted">
            <GoogleMapsGlyph className="size-5" />
          </span>
          <GoogleMapsLink href={point!.href} className="text-xs" />
        </div>
      );
    }
    return (
      <div className="flex min-w-0 flex-col items-center gap-1.5">
        <span className="flex size-10 items-center justify-center rounded-2xl bg-muted">
          <PlaceIcon location={point!.place} className="size-5 text-foreground/80" />
        </span>
        <span className="max-w-full truncate text-xs text-muted-foreground">{point!.label}</span>
      </div>
    );
  };
  return (
    <div className="flex items-start gap-2">
      <div className="w-28 shrink-0">{node(from)}</div>
      <div className="relative mt-5 flex flex-1 items-center">
        <span aria-hidden className="h-px flex-1 border-t border-dashed border-muted-foreground/40" />
        <CarFront className="mx-1.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span aria-hidden className="h-px flex-1 border-t border-dashed border-muted-foreground/40" />
      </div>
      <div className="w-28 shrink-0">{node(to)}</div>
    </div>
  );
}

/** Big clock + day + countdown — the "when" is the hero of a trip. */
export function TimeBlock({
  iso,
  now,
  size = "md",
  tone,
}: {
  iso: string;
  now: number;
  size?: "sm" | "md" | "lg";
  tone?: Tone;
}) {
  const hoursAway = Math.abs(new Date(iso).getTime() - now) / 3_600_000;
  const sub =
    size === "sm"
      ? hoursAway < 12
        ? tripRelative(iso, now)
        : tripDay(iso, now)
      : `${tripDay(iso, now)} · ${tripRelative(iso, now)}`;
  return (
    <div className="flex flex-col leading-none">
      <span
        className={cn(
          "font-heading tracking-tight whitespace-nowrap tabular-nums",
          size === "lg" ? "text-4xl sm:text-5xl" : size === "md" ? "text-2xl" : "text-base",
          tone === "danger" && "text-destructive",
          tone === "attention" && "text-amber-700 dark:text-amber-300",
          tone === "info" && "text-sky-700 dark:text-sky-300",
          tone === "success" && "text-emerald-700 dark:text-emerald-300",
        )}
      >
        {tripClock(iso)}
      </span>
      <span
        className={cn(
          "mt-1 truncate text-xs",
          tone === "danger"
            ? "text-destructive/80"
            : tone === "attention"
              ? "text-amber-700/80 dark:text-amber-300/80"
              : "text-muted-foreground",
        )}
      >
        {sub}
      </span>
    </div>
  );
}

export function LegStepper({ trip, leg }: { trip: TripLeg; leg: TransportLeg }) {
  const done = trip.status === "DONE";
  const cancelled = trip.status === "CANCELLED";
  const assigned = trip.status === "ALLOTTED" || done;
  const steps: Step[] = [
    { id: "req", label: "Booked", state: "done", icon: <Check strokeWidth={3} /> },
    {
      id: "cab",
      label: "Cab",
      state: cancelled ? "upcoming" : assigned ? "done" : "current",
      icon: assigned ? <Check strokeWidth={3} /> : undefined,
    },
    {
      id: "end",
      label: cancelled ? "Cancelled" : leg === "pickup" ? "Arrived" : "Dropped",
      state: cancelled ? "failed" : done ? "done" : assigned ? "current" : "upcoming",
      icon: cancelled ? <X strokeWidth={3} /> : done ? <Check strokeWidth={3} /> : undefined,
    },
  ];
  return <Stepper steps={steps} label={legStatusLabel(trip.status)} />;
}

export function DriverCard({
  fleet,
  cabType,
}: {
  fleet: Fleet;
  cabType?: TripLeg["cab_type"];
}) {
  const initials = fleet.driver_name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted/50 p-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-sm font-medium text-sky-700 dark:text-sky-300">
        {initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{fleet.driver_name}</p>
        <p className="truncate text-xs text-muted-foreground">
          <span className="rounded bg-background px-1.5 py-0.5 font-mono text-[0.7rem] tracking-wide text-foreground/80">
            {fleet.registration_number}
          </span>{" "}
          {fleet.car_model}
          {cabType ? ` · ${cabType === "COLLEGE" ? "College" : "Private"}` : ""}
        </p>
      </div>
      <a
        href={`tel:${fleet.driver_contact}`}
        aria-label={`Call ${fleet.driver_name}`}
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white transition-colors hover:bg-emerald-600"
      >
        <Phone className="size-4" />
      </a>
    </div>
  );
}
