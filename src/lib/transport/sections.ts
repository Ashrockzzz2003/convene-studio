import {
  type CampusLocation,
  type ChangeIntent,
  type DerivedStatus,
  isOpenLeg,
  type LegLocation,
  type LegStatus,
  type TransportLeg,
  type TransportRequest,
  type TripLeg,
} from "@/lib/transport/types";

export type TripItem = {
  request: TransportRequest;
  leg: TransportLeg;
  trip: TripLeg;
  key: string;
};

export function tripsOf(request: TransportRequest): TripItem[] {
  const items: TripItem[] = [];
  if (request.pickup) {
    items.push({
      request,
      leg: "pickup",
      trip: request.pickup,
      key: `${request.id}-pickup`,
    });
  }
  if (request.drop) {
    items.push({
      request,
      leg: "drop",
      trip: request.drop,
      key: `${request.id}-drop`,
    });
  }
  return items;
}

export function legNoun(leg: TransportLeg) {
  return leg;
}

export function legTitle(leg: TransportLeg) {
  return leg === "pickup" ? "Pickup" : "Drop";
}

export function locationLabel(location: LegLocation): string {
  switch (location) {
    case "AIRPORT":
      return "Airport";
    case "RAILWAY_STATION":
      return "Railway station";
    case "GOOGLE_MAPS_URL":
      return "Map location";
    case "AB3_FRONT_DESK":
      return "AB3 front desk";
    case "AB2_FRONT_DESK":
      return "AB2 front desk";
  }
}

export function campusLabel(campus: CampusLocation): string {
  switch (campus) {
    case "COLLEGE":
      return "Campus";
    case "AB3_FRONT_DESK":
      return "AB3 front desk";
    case "AB2_FRONT_DESK":
      return "AB2 front desk";
  }
}

/** Off-campus → campus (pickup) or campus → off-campus (drop). */
export function routeLabel(trip: TripLeg, leg: TransportLeg, mapPin = "map pin"): string {
  const off =
    trip.location === "GOOGLE_MAPS_URL" ? mapPin : locationLabel(trip.location);
  const campus = campusLabel(trip.campus_location);
  return leg === "pickup" ? `${off} → ${campus}` : `${campus} → ${off}`;
}

export function legStatusLabel(status: LegStatus): string {
  switch (status) {
    case "SCHEDULED":
      return "Needs a cab";
    case "ALLOTTED":
      return "Cab assigned";
    case "DONE":
      return "Completed";
    case "CANCELLED":
      return "Cancelled";
  }
}

export function derivedStatusLabel(status: DerivedStatus): string {
  switch (status) {
    case "OPEN":
      return "Open";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
      return "Cancelled";
  }
}

export function changeIntentLabel(intent: ChangeIntent): string {
  return intent === "CANCEL" ? "Cancel" : "Move";
}

export function changeChipLabel(intent: ChangeIntent): string {
  return intent === "CANCEL" ? "Guest · Cancel" : "Guest · Move";
}

const clockFormat = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
});

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function tripClock(iso: string): string {
  return clockFormat.format(new Date(iso));
}

export function tripDay(iso: string, now = Date.now()): string {
  const day = new Date(iso);
  const today = new Date(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (sameDay(day, today)) return "Today";
  if (sameDay(day, tomorrow)) return "Tomorrow";
  if (sameDay(day, yesterday)) return "Yesterday";
  return dayFormat.format(day);
}

export function tripWhen(iso: string, now = Date.now()): string {
  return `${tripDay(iso, now)} · ${tripClock(iso)}`;
}

/** "in 45 min", "2 h ago", "now". */
export function tripRelative(iso: string, now = Date.now()): string {
  const diffMinutes = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (Math.abs(diffMinutes) < 1) return "now";
  const total = Math.abs(diffMinutes);
  const days = Math.floor(total / (60 * 24));
  const hours = Math.floor((total % (60 * 24)) / 60);
  const minutes = total % 60;
  const span =
    days > 0
      ? `${days} d${hours > 0 ? ` ${hours} h` : ""}`
      : hours > 0
        ? `${hours} h${minutes > 0 ? ` ${minutes} min` : ""}`
        : `${minutes} min`;
  return diffMinutes > 0 ? `in ${span}` : `${span} ago`;
}

export function isOverdue(trip: TripLeg, now = Date.now()): boolean {
  return trip.status === "SCHEDULED" && new Date(trip.expected_at).getTime() < now;
}

/** Pickup done and no return yet — desk usually books a drop next. */
export function awaitingDrop(request: TransportRequest): boolean {
  return request.pickup?.status === "DONE" && !request.drop;
}

export function tripMatches(item: TripItem, query: string): boolean {
  if (!query.trim()) return true;
  const q = query.trim().toLowerCase();
  return [
    item.request.guest_name,
    item.request.guest_email,
    legNoun(item.leg),
    locationLabel(item.trip.location),
    campusLabel(item.trip.campus_location),
    item.trip.fleet?.driver_name,
    item.trip.fleet?.registration_number,
    item.request.notes,
  ]
    .filter(Boolean)
    .some((value) => value!.toLowerCase().includes(q));
}

export function requestMatches(request: TransportRequest, query: string): boolean {
  if (!query.trim()) return true;
  const q = query.trim().toLowerCase();
  return (
    request.guest_name.toLowerCase().includes(q) ||
    request.guest_email.toLowerCase().includes(q) ||
    (request.notes?.toLowerCase().includes(q) ?? false)
  );
}

export interface QueueSections {
  needsCab: TripItem[];
  cabAssigned: TripItem[];
  noDrop: TransportRequest[];
  history: TripItem[];
}

/** Split the desk list the way Android does: Upcoming (3 buckets) + History. */
export function sectionQueue(
  requests: TransportRequest[],
  query = "",
): QueueSections {
  const allTrips = requests.flatMap(tripsOf);
  const trips = allTrips.filter((t) => tripMatches(t, query));
  const needsCab = trips
    .filter((t) => t.trip.status === "SCHEDULED")
    .toSorted(
      (a, b) =>
        new Date(a.trip.expected_at).getTime() - new Date(b.trip.expected_at).getTime(),
    );
  const cabAssigned = trips
    .filter((t) => t.trip.status === "ALLOTTED")
    .toSorted(
      (a, b) =>
        new Date(a.trip.expected_at).getTime() - new Date(b.trip.expected_at).getTime(),
    );
  const history = trips
    .filter((t) => !isOpenLeg(t.trip.status))
    .toSorted(
      (a, b) =>
        new Date(b.trip.expected_at).getTime() - new Date(a.trip.expected_at).getTime(),
    );
  const noDrop = requests
    .filter((r) => awaitingDrop(r) && requestMatches(r, query))
    .toSorted(
      (a, b) =>
        new Date(b.pickup!.expected_at).getTime() -
        new Date(a.pickup!.expected_at).getTime(),
    );
  return { needsCab, cabAssigned, noDrop, history };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function toLocalInputs(iso: string) {
  const date = new Date(iso);
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

export function fromLocalInputs(date: string, time: string): Date | null {
  if (!date || !time) return null;
  const value = new Date(`${date}T${time}`);
  return Number.isNaN(value.getTime()) ? null : value;
}

/** Default chips: +1h, +2h, tomorrow 10:00. */
export function timeChipIso(kind: "plus1h" | "plus2h" | "tomorrow10", now = Date.now()): string {
  const date = new Date(now);
  if (kind === "plus1h") {
    date.setHours(date.getHours() + 1, 0, 0, 0);
  } else if (kind === "plus2h") {
    date.setHours(date.getHours() + 2, 0, 0, 0);
  } else {
    date.setDate(date.getDate() + 1);
    date.setHours(10, 0, 0, 0);
  }
  return date.toISOString();
}
