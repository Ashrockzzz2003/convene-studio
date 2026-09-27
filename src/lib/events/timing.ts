export type EventPhase = "live" | "upcoming" | "ended";

export function eventPhase(
  event: { start_at: string; end_at: string },
  now = Date.now(),
): EventPhase {
  const start = new Date(event.start_at).getTime();
  const end = new Date(event.end_at).getTime();
  if (now < start) return "upcoming";
  if (now < end) return "live";
  return "ended";
}

const dayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const monthShort = new Intl.DateTimeFormat(undefined, { month: "short" });
const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: "short" });

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "Mon, 21 Sep · 10:00 – 11:30" or "Mon, 21 Sep 10:00 – Tue, 22 Sep 18:00". */
export function formatEventWindow(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (sameDay(start, end)) {
    return `${dayFormat.format(start)} · ${timeFormat.format(start)} – ${timeFormat.format(end)}`;
  }
  return `${dayFormat.format(start)} ${timeFormat.format(start)} – ${dayFormat.format(end)} ${timeFormat.format(end)}`;
}

export function formatTimeRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const range = `${timeFormat.format(start)} – ${timeFormat.format(end)}`;
  return sameDay(start, end) ? range : `${range} (${dayFormat.format(end)})`;
}

export function formatTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

export function dateTile(iso: string) {
  const date = new Date(iso);
  return {
    weekday: weekdayShort.format(date),
    day: String(date.getDate()),
    month: monthShort.format(date),
  };
}

/** Short phase label: "Happening now", "Starts in 2 h", "Tomorrow, 10:00", "Ended". */
export function phaseLabel(event: { start_at: string; end_at: string }, now = Date.now()): string {
  const phase = eventPhase(event, now);
  if (phase === "live") {
    const left = Math.round((new Date(event.end_at).getTime() - now) / 60_000);
    return left <= 90 ? `Happening now · ${left} min left` : "Happening now";
  }
  if (phase === "ended") return "Ended";
  const start = new Date(event.start_at);
  const minutes = Math.round((start.getTime() - now) / 60_000);
  if (minutes < 60) return `Starts in ${Math.max(1, minutes)} min`;
  if (minutes < 12 * 60) return `Starts in ${Math.round(minutes / 60)} h`;
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (sameDay(start, new Date(now))) return `Today, ${timeFormat.format(start)}`;
  if (sameDay(start, tomorrow)) return `Tomorrow, ${timeFormat.format(start)}`;
  return `${dayFormat.format(start)}, ${timeFormat.format(start)}`;
}

/** Split into the three buckets the venue page shows; past is newest-first. */
export function groupEvents<T extends { start_at: string; end_at: string }>(
  events: T[],
  now = Date.now(),
) {
  const byStart = events.toSorted(
    (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime(),
  );
  return {
    live: byStart.filter((e) => eventPhase(e, now) === "live"),
    upcoming: byStart.filter((e) => eventPhase(e, now) === "upcoming"),
    past: byStart.filter((e) => eventPhase(e, now) === "ended").toReversed(),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** `<input type="date">` / `type="time"` values in local time. */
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
