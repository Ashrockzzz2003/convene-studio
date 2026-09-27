import {
  queryOptions,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ORG_IDS, readableVenueOrgs } from "@/lib/access";
import type { User } from "@/lib/auth/types";
import { createVenue, getVenue, hideVenue, listVenues, updateVenue } from "@/lib/venues/api";
import type { Venue, VenueDraft } from "@/lib/venues/types";

export const venueKeys = {
  all: ["venues"] as const,
  lists: () => [...venueKeys.all, "list"] as const,
  list: (orgId: string | null, includeHidden: boolean) =>
    [...venueKeys.lists(), { orgId, includeHidden }] as const,
  detail: (id: string) => [...venueKeys.all, "detail", id] as const,
};

export const venueDetailQuery = (id: string) =>
  queryOptions({
    queryKey: venueKeys.detail(id),
    queryFn: ({ signal }) => getVenue(id, signal),
  });

const venueListQuery = (orgId: string | null, includeHidden: boolean) =>
  queryOptions({
    queryKey: venueKeys.list(orgId, includeHidden),
    queryFn: ({ signal }) => listVenues({ orgId: orgId ?? undefined, includeHidden }, signal),
  });

/**
 * Platform/general admins read every venue in one call; vertical members must
 * ask per org they belong to, so those lists are fetched in parallel and merged.
 */
export function useVenues(user: User, includeHidden: boolean) {
  const orgs = readableVenueOrgs(user);
  const orgIds = orgs === null ? [null] : orgs.map((slug) => ORG_IDS[slug]);

  return useQueries({
    queries: orgIds.map((orgId) => venueListQuery(orgId, includeHidden)),
    combine: (results) => {
      const seen = new Map<string, Venue>();
      for (const result of results)
        for (const venue of result.data ?? []) seen.set(venue.id, venue);
      return {
        venues: [...seen.values()].toSorted((a, b) => a.name.localeCompare(b.name)),
        isPending: results.some((r) => r.isPending),
        isFetching: results.some((r) => r.isFetching),
        error: results.find((r) => r.error)?.error ?? null,
        refetch: () => Promise.all(results.map((r) => r.refetch())),
      };
    },
  });
}

export function useVenue(id: string) {
  return useQuery(venueDetailQuery(id));
}

function useSyncVenue() {
  const queryClient = useQueryClient();
  return (venue: Venue) => {
    queryClient.setQueryData(venueKeys.detail(venue.id), venue);
    return queryClient.invalidateQueries({ queryKey: venueKeys.lists() });
  };
}

export function useCreateVenue() {
  const sync = useSyncVenue();
  return useMutation({ mutationFn: (draft: VenueDraft) => createVenue(draft), onSuccess: sync });
}

export function useUpdateVenue(id: string) {
  const sync = useSyncVenue();
  return useMutation({
    mutationFn: (patch: Parameters<typeof updateVenue>[1]) => updateVenue(id, patch),
    onSuccess: sync,
  });
}

export function useSetVenueHidden(id: string) {
  const sync = useSyncVenue();
  return useMutation({
    mutationFn: (hidden: boolean) =>
      hidden ? hideVenue(id) : updateVenue(id, { isHidden: false }),
    onSuccess: sync,
  });
}
