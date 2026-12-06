import { describe, expect, it } from "vitest";
import {
  cabCoordinatorCsv,
  departurePoint,
  serviceDetails,
  transportMode,
} from "@/lib/transport/cab-export";
import type { TripLeg } from "@/lib/transport/types";

const baseLeg = (patch: Partial<TripLeg> & Pick<TripLeg, "location" | "expected_at">): TripLeg => ({
  status: "SCHEDULED",
  campus_location: "COLLEGE",
  maps_url: null,
  cab_type: null,
  fleet: null,
  distance_km: null,
  cancellation_reason: null,
  change_request: null,
  ...patch,
});

describe("cab export", () => {
  it("detects flight mode and builds service line", () => {
    const trip = baseLeg({
      location: "AIRPORT",
      expected_at: "2026-12-02T06:00:00+05:30",
    });
    const notes = "Flight 6E 7285 · PNR Q86U158 · Kochi COK";
    expect(transportMode(trip, notes)).toBe("Flight");
    expect(serviceDetails("pickup", trip, notes)).toContain("Flight 6E 7285");
    expect(departurePoint("pickup", trip, notes)).toContain("Kochi");
  });

  it("emits CSV with quoted cells", () => {
    const csv = cabCoordinatorCsv([
      {
        serial: 1,
        departureDate: "02/12/2026",
        guestName: `Dr. O'Brien`,
        departureTime: "6:00 am",
        mode: "Train",
        serviceDetails: "Drop · Train 22640",
        departurePoint: "Coimbatore Railway Station",
        mobile: "9442272280",
        leg: "drop",
      },
    ]);
    expect(csv.split("\n")[0]).toBe(
      "S. No,Departure Date,Guest Name,Departure Time,Mode of Transport,Service / Train Details,Drop-off / Departure Point,Mobile Number",
    );
    expect(csv).toContain(`"Dr. O'Brien"`);
  });
});