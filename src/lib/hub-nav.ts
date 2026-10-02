/** Resolve Hub place destinations from venue/event scope in desk search params. */

export type PlaceScope = {
  venueId?: string | null;
  eventId?: string | null;
};

export type HubBackTarget =
  | {
      kind: "event";
      to: "/hub/venues/$venueId/events/$eventId";
      params: { venueId: string; eventId: string };
    }
  | {
      kind: "venue";
      to: "/hub/venues/$venueId";
      params: { venueId: string };
    };

export function hubBackTarget(scope: PlaceScope): HubBackTarget | null {
  const venueId = scope.venueId || undefined;
  const eventId = scope.eventId || undefined;
  if (eventId && venueId) {
    return {
      kind: "event",
      to: "/hub/venues/$venueId/events/$eventId",
      params: { venueId, eventId },
    };
  }
  if (venueId) {
    return {
      kind: "venue",
      to: "/hub/venues/$venueId",
      params: { venueId },
    };
  }
  return null;
}

/** Search params to keep a desk list scoped to the Hub place.
 *  Pass only the scope from the current URL / entry point — do not fill these
 *  from a record's own venue_id/event_id, or Back links invent a Hub filter.
 */
export function placeSearch(scope: PlaceScope): { venueId?: string; eventId?: string } {
  const venueId = scope.venueId || undefined;
  const eventId = scope.eventId || undefined;
  return {
    ...(venueId ? { venueId } : {}),
    ...(eventId ? { eventId } : {}),
  };
}
