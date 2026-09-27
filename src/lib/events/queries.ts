import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addRegistration,
  addSpeaker,
  addWalkIn,
  checkIn,
  createEvent,
  deleteEvent,
  getEvent,
  listEntries,
  listEvents,
  listRegistrations,
  removeEntry,
  removeSpeaker,
  updateEvent,
  updateGateNote,
  updateSpeaker,
} from "@/lib/events/api";
import type {
  ConveneEvent,
  Entry,
  EventDraft,
  PersonDraft,
  Speaker,
  WalkInDraft,
} from "@/lib/events/types";

export const eventKeys = {
  all: ["events"] as const,
  byVenue: (venueId: string) => [...eventKeys.all, "venue", venueId] as const,
  detail: (eventId: string) => [...eventKeys.all, "detail", eventId] as const,
  registrations: (eventId: string) => [...eventKeys.detail(eventId), "registrations"] as const,
  entries: (eventId: string) => [...eventKeys.detail(eventId), "entries"] as const,
};

export const venueEventsQuery = (venueId: string) =>
  queryOptions({
    queryKey: eventKeys.byVenue(venueId),
    queryFn: ({ signal }) => listEvents(venueId, signal),
  });

export const useVenueEvents = (venueId: string, enabled = true) =>
  useQuery({ ...venueEventsQuery(venueId), enabled });

export const useEvent = (eventId: string) =>
  useQuery({
    queryKey: eventKeys.detail(eventId),
    queryFn: ({ signal }) => getEvent(eventId, signal),
  });

export const useRegistrations = (eventId: string) =>
  useQuery({
    queryKey: eventKeys.registrations(eventId),
    queryFn: ({ signal }) => listRegistrations(eventId, signal),
  });

/** Gate entries poll while the page is open so several gate volunteers stay in sync. */
export const useEntries = (eventId: string, enabled: boolean) =>
  useQuery({
    queryKey: eventKeys.entries(eventId),
    queryFn: ({ signal }) => listEntries(eventId, signal),
    enabled,
    refetchInterval: 20_000,
  });

function useInvalidateEvent() {
  const queryClient = useQueryClient();
  return (event: Pick<ConveneEvent, "id" | "venue_id">) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: eventKeys.detail(event.id), exact: true }),
      queryClient.invalidateQueries({ queryKey: eventKeys.byVenue(event.venue_id) }),
    ]);
}

export function useCreateEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: EventDraft) => createEvent(draft),
    onSuccess: (event) => {
      queryClient.setQueryData(eventKeys.detail(event.id), event);
      return queryClient.invalidateQueries({ queryKey: eventKeys.byVenue(event.venue_id) });
    },
  });
}

export function useUpdateEvent(event: ConveneEvent) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: Omit<EventDraft, "venueId">) => updateEvent(event.id, draft),
    onSuccess: (updated) => {
      queryClient.setQueryData(eventKeys.detail(event.id), (old: ConveneEvent | undefined) => ({
        ...updated,
        speakers: updated.speakers.length ? updated.speakers : (old?.speakers ?? []),
      }));
      return queryClient.invalidateQueries({ queryKey: eventKeys.byVenue(event.venue_id) });
    },
  });
}

export function useDeleteEvent(event: ConveneEvent) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteEvent(event.id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: eventKeys.detail(event.id) });
      return queryClient.invalidateQueries({ queryKey: eventKeys.byVenue(event.venue_id) });
    },
  });
}

/** Apply a speaker change to the cached event right away, then refresh from the server. */
function usePatchSpeakers(event: ConveneEvent) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateEvent();
  return (update: (speakers: Speaker[]) => Speaker[]) => {
    queryClient.setQueryData<ConveneEvent>(eventKeys.detail(event.id), (old) => {
      if (!old) return old;
      const speakers = update(old.speakers);
      return { ...old, speakers, speaker_count: speakers.length };
    });
    return invalidate(event);
  };
}

export function useSaveSpeaker(event: ConveneEvent, speakerId?: string) {
  const patch = usePatchSpeakers(event);
  return useMutation({
    mutationFn: (draft: PersonDraft) =>
      speakerId ? updateSpeaker(event.id, speakerId, draft) : addSpeaker(event.id, draft),
    onSuccess: (saved) =>
      patch((speakers) =>
        speakers.some((s) => s.id === saved.id)
          ? speakers.map((s) => (s.id === saved.id ? saved : s))
          : [...speakers, saved],
      ),
  });
}

export function useRemoveSpeaker(event: ConveneEvent) {
  const patch = usePatchSpeakers(event);
  return useMutation({
    mutationFn: (speakerId: string) => removeSpeaker(event.id, speakerId),
    onSuccess: (_, speakerId) => patch((speakers) => speakers.filter((s) => s.id !== speakerId)),
  });
}

export function useAddRegistration(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: PersonDraft) => addRegistration(eventId, draft),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: eventKeys.registrations(eventId) }),
  });
}

/** Gate writes update the entries cache immediately so the next attendee can be scanned. */
function useEntriesCache(eventId: string) {
  const queryClient = useQueryClient();
  const key = eventKeys.entries(eventId);
  return {
    add: (entries: Entry[]) =>
      queryClient.setQueryData<Entry[]>(key, (old = []) => [...old, ...entries]),
    replace: (entry: Entry) =>
      queryClient.setQueryData<Entry[]>(key, (old = []) =>
        old.map((e) => (e.id === entry.id ? entry : e)),
      ),
    remove: (entryId: string) =>
      queryClient.setQueryData<Entry[]>(key, (old = []) => old.filter((e) => e.id !== entryId)),
    refresh: () => queryClient.invalidateQueries({ queryKey: key }),
  };
}

export function useCheckIn(eventId: string) {
  const cache = useEntriesCache(eventId);
  return useMutation({
    mutationFn: (registrationIds: string[]) => checkIn(eventId, registrationIds),
    onSuccess: cache.add,
    onError: cache.refresh,
  });
}

export function useAddWalkIn(eventId: string) {
  const cache = useEntriesCache(eventId);
  return useMutation({
    mutationFn: (draft: WalkInDraft) => addWalkIn(eventId, draft),
    onSuccess: cache.add,
  });
}

export function useUpdateGateNote(eventId: string) {
  const cache = useEntriesCache(eventId);
  return useMutation({
    mutationFn: ({ entryId, note }: { entryId: string; note: string }) =>
      updateGateNote(eventId, entryId, note),
    onSuccess: cache.replace,
  });
}

export function useRemoveEntry(eventId: string) {
  const cache = useEntriesCache(eventId);
  return useMutation({
    mutationFn: (entryId: string) => removeEntry(eventId, entryId),
    onSuccess: (_, entryId) => cache.remove(entryId),
    onError: cache.refresh,
  });
}
