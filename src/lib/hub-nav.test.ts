import { describe, expect, it } from "vitest";
import { hubBackTarget, placeSearch } from "@/lib/hub-nav";

describe("hub-nav", () => {
  it("prefers event hub target when both ids exist", () => {
    expect(hubBackTarget({ venueId: "v1", eventId: "e1" })).toEqual({
      kind: "event",
      to: "/hub/venues/$venueId/events/$eventId",
      params: { venueId: "v1", eventId: "e1" },
    });
  });

  it("falls back to venue when only venueId is set", () => {
    expect(hubBackTarget({ venueId: "v1" })).toEqual({
      kind: "venue",
      to: "/hub/venues/$venueId",
      params: { venueId: "v1" },
    });
  });

  it("returns null without a venue id", () => {
    expect(hubBackTarget({ eventId: "e1" })).toBeNull();
    expect(hubBackTarget({})).toBeNull();
  });

  it("builds place search without empty keys", () => {
    expect(placeSearch({ venueId: "v1", eventId: null })).toEqual({ venueId: "v1" });
    expect(placeSearch({ venueId: "", eventId: "e1" })).toEqual({ eventId: "e1" });
    expect(placeSearch({})).toEqual({});
  });
});
