import {
  guestLegsForFilters,
  locationLabel,
  routeLabel,
  type GuestQueueFilters,
  type GuestQueueItem,
  type TripItem,
} from "@/lib/transport/sections";
import { isOpenLeg, type LegLocation, type TransportLeg, type TripLeg } from "@/lib/transport/types";

const IST = "Asia/Kolkata";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: IST,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export type CabCoordinatorRow = {
  serial: number;
  departureDate: string;
  guestName: string;
  departureTime: string;
  mode: string;
  serviceDetails: string;
  departurePoint: string;
  mobile: string;
  leg: TransportLeg;
};

/** Legs visible on the desk queue tab + filters, ready for cab coordinators. */
export function tripsForCabExport(
  guests: GuestQueueItem[],
  filters: GuestQueueFilters,
  tab: "upcoming" | "history",
): TripItem[] {
  const rows: TripItem[] = [];
  for (const guest of guests) {
    const { legs } = guestLegsForFilters(guest, filters);
    for (const item of legs) {
      if (tab === "upcoming" && isOpenLeg(item.trip.status)) rows.push(item);
      if (tab === "history" && !isOpenLeg(item.trip.status)) rows.push(item);
    }
  }
  return rows;
}

export function cabCoordinatorRows(
  trips: TripItem[],
  phoneByEmail: ReadonlyMap<string, string>,
): CabCoordinatorRow[] {
  const ordered = trips.toSorted(
    (a, b) => new Date(a.trip.expected_at).getTime() - new Date(b.trip.expected_at).getTime(),
  );
  return ordered.map((item, index) => rowForTrip(item, index + 1, phoneByEmail));
}

function rowForTrip(
  item: TripItem,
  serial: number,
  phoneByEmail: ReadonlyMap<string, string>,
): CabCoordinatorRow {
  const at = new Date(item.trip.expected_at);
  const notes = item.request.notes?.trim() ?? "";
  const emailKey = item.request.guest_email.trim().toLowerCase();
  const phone = phoneByEmail.get(emailKey)?.trim() ?? "";
  return {
    serial,
    departureDate: dateFormatter.format(at),
    guestName: item.request.guest_name,
    departureTime: timeFormatter.format(at),
    mode: transportMode(item.trip, notes),
    serviceDetails: serviceDetails(item.leg, item.trip, notes),
    departurePoint: departurePoint(item.leg, item.trip, notes),
    mobile: formatMobile(phone),
    leg: item.leg,
  };
}

export function transportMode(trip: TripLeg, notes: string): string {
  if (trip.location === "AIRPORT") {
    return flightToken(notes) ? "Flight" : "Airport transfer";
  }
  if (trip.location === "RAILWAY_STATION") {
    return trainToken(notes) ? "Train" : "Train";
  }
  if (trip.location === "GOOGLE_MAPS_URL") return "Cab";
  return "Cab";
}

export function serviceDetails(leg: TransportLeg, trip: TripLeg, notes: string): string {
  const bits: string[] = [];
  bits.push(leg === "pickup" ? "Pickup" : "Drop");
  const flight = flightToken(notes);
  const train = trainToken(notes);
  if (flight) bits.push(flight);
  else if (train) bits.push(train);
  const pnr = pnrToken(notes);
  if (pnr) bits.push(`PNR ${pnr}`);
  if (!flight && !train && notes) {
    const scrubbed = notes
      .replace(/Ticket (image|file|id):[^\n]*/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (scrubbed) bits.push(scrubbed.slice(0, 120));
  }
  bits.push(routeLabel(trip, leg));
  if (trip.fleet?.registration_number) {
    bits.push(
      `Cab ${trip.fleet.registration_number}${trip.fleet.driver_contact ? ` · ${trip.fleet.driver_contact}` : ""}`,
    );
  }
  return bits.filter(Boolean).join(" · ");
}

export function departurePoint(leg: TransportLeg, trip: TripLeg, notes: string): string {
  if (trip.location === "GOOGLE_MAPS_URL") {
    const pin = trip.maps_url?.trim();
    return pin ? `Map · ${pin}` : "Map location";
  }
  const place = placeName(trip.location, notes) ?? locationLabel(trip.location);
  if (leg === "pickup") {
    return trip.location === "AIRPORT" || trip.location === "RAILWAY_STATION"
      ? place
      : `${place} (pickup)`;
  }
  return place;
}

function placeName(location: LegLocation, notes: string): string | null {
  const hay = notes.toLowerCase();
  if (location === "AIRPORT") {
    if (/\bkochi\b|cok\b/i.test(notes)) return "Airport (Kochi COK)";
    if (/\bcoimbatore\b|cjb\b/i.test(notes)) return "Airport (Coimbatore CJB)";
    if (/\bchennai\b|maa\b/i.test(notes)) return "Airport (Chennai MAA)";
    if (hay.includes("airport")) {
      const line = notes.split("\n").find((l) => /airport/i.test(l));
      if (line) return line.trim().slice(0, 80);
    }
    return "Airport";
  }
  if (location === "RAILWAY_STATION") {
    if (/\bcoimbatore\b/i.test(notes)) return "Coimbatore Railway Station";
    if (/\bthrissur\b/i.test(notes)) return "Thrissur Railway Station";
    if (/\bernakulam\b/i.test(notes)) return "Ernakulam Junction";
    if (/\bettimadai\b|bus stop/i.test(notes)) return "Ettimadai Bus Stop";
    const trainLine = notes
      .split("\n")
      .find((l) => /\btrain\b|\bexpress\b|\bjunction\b/i.test(l));
    if (trainLine) return trainLine.trim().slice(0, 80);
    return "Railway station";
  }
  return null;
}

function flightToken(notes: string): string | null {
  const match = notes.match(/\b(?:Flight|flight)\s+([A-Z0-9]{2,3}\s*\d{1,4}(?:\s*\([A-Z0-9]+\))?)/);
  if (match?.[1]) return `Flight ${match[1].replace(/\s+/g, " ").trim()}`;
  const loose = notes.match(/\b([A-Z]{2})\s*(\d{3,4})\b/);
  if (loose?.[1] && loose[2]) return `Flight ${loose[1]} ${loose[2]}`;
  return null;
}

function trainToken(notes: string): string | null {
  const match = notes.match(
    /\b(?:Train|train)\s+(\d{4,5}(?:\s+[\w\s]+(?:Express|SF|SF Express))?)/i,
  );
  if (match?.[1]) return `Train ${match[1].replace(/\s+/g, " ").trim()}`;
  const digits = notes.match(/\bTrain\s+(\d{4,5})\b/i);
  return digits?.[1] ? `Train ${digits[1]}` : null;
}

function pnrToken(notes: string): string | null {
  const match = notes.match(/\bPNR[:\s]+([A-Z0-9]{6,8})\b/i);
  return match?.[1] ? match[1].toUpperCase() : null;
}

function formatMobile(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return digits;
}

const CAB_HEADERS = [
  "S. No",
  "Departure Date",
  "Guest Name",
  "Departure Time",
  "Mode of Transport",
  "Service / Train Details",
  "Drop-off / Departure Point",
  "Mobile Number",
] as const;

function csvCell(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

export function cabCoordinatorCsv(rows: CabCoordinatorRow[]): string {
  const lines = [
    CAB_HEADERS.join(","),
    ...rows.map((row) =>
      [
        String(row.serial),
        row.departureDate,
        row.guestName,
        row.departureTime,
        row.mode,
        row.serviceDetails,
        row.departurePoint,
        row.mobile,
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  return lines.join("\n");
}

export function downloadCabCoordinatorCsv(rows: CabCoordinatorRow[], filename = "transport-cab-desk.csv") {
  const blob = new Blob([cabCoordinatorCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function phonesByEmail(
  registrations: readonly { email: string; phone?: string | null }[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of registrations) {
    const key = row.email.trim().toLowerCase();
    if (!key || map.has(key)) continue;
    const phone = row.phone?.trim();
    if (phone) map.set(key, phone);
  }
  return map;
}