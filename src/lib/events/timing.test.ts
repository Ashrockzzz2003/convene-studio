import { describe, expect, it } from "vitest";
import {
  eventPhase,
  fromLocalInputs,
  groupEvents,
  phaseLabel,
  toLocalInputs,
} from "@/lib/events/timing";

const at = (iso: string) => new Date(iso).getTime();
const event = (start: string, end: string) => ({
  start_at: new Date(start).toISOString(),
  end_at: new Date(end).toISOString(),
});

describe("event timing", () => {
  const now = at("2026-09-27T12:00:00");

  it("classifies phases", () => {
    expect(eventPhase(event("2026-09-27T11:00:00", "2026-09-27T13:00:00"), now)).toBe("live");
    expect(eventPhase(event("2026-09-27T14:00:00", "2026-09-27T15:00:00"), now)).toBe("upcoming");
    expect(eventPhase(event("2026-09-27T09:00:00", "2026-09-27T12:00:00"), now)).toBe("ended");
  });

  it("labels phases for people, not machines", () => {
    expect(phaseLabel(event("2026-09-27T11:00:00", "2026-09-27T12:45:00"), now)).toBe(
      "Happening now · 45 min left",
    );
    expect(phaseLabel(event("2026-09-27T12:20:00", "2026-09-27T13:00:00"), now)).toBe(
      "Starts in 20 min",
    );
    expect(phaseLabel(event("2026-09-27T15:00:00", "2026-09-27T16:00:00"), now)).toBe(
      "Starts in 3 h",
    );
    expect(phaseLabel(event("2026-09-28T10:00:00", "2026-09-28T11:00:00"), now)).toMatch(
      /^Tomorrow, /,
    );
    expect(phaseLabel(event("2026-09-26T10:00:00", "2026-09-26T11:00:00"), now)).toBe("Ended");
  });

  it("groups events: live and upcoming soonest first, past newest first", () => {
    const e1 = { id: "past-old", ...event("2026-09-25T10:00:00", "2026-09-25T11:00:00") };
    const e2 = { id: "past-new", ...event("2026-09-26T10:00:00", "2026-09-26T11:00:00") };
    const e3 = { id: "live", ...event("2026-09-27T11:30:00", "2026-09-27T13:00:00") };
    const e4 = { id: "later", ...event("2026-09-29T10:00:00", "2026-09-29T11:00:00") };
    const e5 = { id: "soon", ...event("2026-09-27T15:00:00", "2026-09-27T16:00:00") };
    const groups = groupEvents([e4, e1, e3, e5, e2], now);
    expect(groups.live.map((e) => e.id)).toEqual(["live"]);
    expect(groups.upcoming.map((e) => e.id)).toEqual(["soon", "later"]);
    expect(groups.past.map((e) => e.id)).toEqual(["past-new", "past-old"]);
  });

  it("round-trips local date and time inputs", () => {
    const iso = new Date("2026-09-21T10:30:00").toISOString();
    const { date, time } = toLocalInputs(iso);
    expect(date).toBe("2026-09-21");
    expect(time).toBe("10:30");
    expect(fromLocalInputs(date, time)?.toISOString()).toBe(iso);
    expect(fromLocalInputs("", "10:00")).toBeNull();
  });
});
