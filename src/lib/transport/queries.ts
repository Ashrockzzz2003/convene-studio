import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  allotTransport,
  createChangeRequest,
  createDeskTransport,
  createSelfTransport,
  deleteChangeRequest,
  getSelfTransport,
  getTransport,
  listTransport,
  patchSelfTransport,
  patchTransport,
} from "@/lib/transport/api";
import type {
  AllotDraft,
  ChangeRequestDraft,
  LegScheduleDraft,
  TransportDraft,
  TransportLeg,
  TransportRequest,
} from "@/lib/transport/types";
import { isOpenLeg } from "@/lib/transport/types";

export const transportKeys = {
  all: ["transport"] as const,
  list: () => [...transportKeys.all, "list"] as const,
  detail: (id: string) => [...transportKeys.all, "detail", id] as const,
  self: () => [...transportKeys.all, "self"] as const,
};

function hasOpenLeg(request: TransportRequest | null | undefined) {
  if (!request) return false;
  return [request.pickup, request.drop].some((leg) => leg && isOpenLeg(leg.status));
}

export const transportListQuery = () =>
  queryOptions({
    queryKey: transportKeys.list(),
    queryFn: ({ signal }) => listTransport(signal),
  });

export const transportDetailQuery = (id: string) =>
  queryOptions({
    queryKey: transportKeys.detail(id),
    queryFn: ({ signal }) => getTransport(id, signal),
  });

export const selfTransportQuery = () =>
  queryOptions({
    queryKey: transportKeys.self(),
    queryFn: ({ signal }) => getSelfTransport(signal),
  });

export function useTransportList(enabled = true) {
  return useQuery({ ...transportListQuery(), enabled });
}

export function useTransport(id: string, enabled = true) {
  return useQuery({ ...transportDetailQuery(id), enabled });
}

/** Poll every 45s while the guest has an open leg (matches Android GuestHome). */
export function useSelfTransport(enabled = true) {
  return useQuery({
    ...selfTransportQuery(),
    enabled,
    refetchInterval: (query) => (hasOpenLeg(query.state.data) ? 45_000 : false),
  });
}

function useInvalidateTransport() {
  const queryClient = useQueryClient();
  return (request?: TransportRequest | null) => {
    const tasks = [
      queryClient.invalidateQueries({ queryKey: transportKeys.list() }),
      queryClient.invalidateQueries({ queryKey: transportKeys.self() }),
    ];
    if (request?.id) {
      queryClient.setQueryData(transportKeys.detail(request.id), request);
      tasks.push(queryClient.invalidateQueries({ queryKey: transportKeys.detail(request.id) }));
    }
    return Promise.all(tasks);
  };
}

export function useCreateSelfTransport() {
  const invalidate = useInvalidateTransport();
  return useMutation({
    mutationFn: (draft: TransportDraft) => createSelfTransport(draft),
    onSuccess: (request) => invalidate(request),
  });
}

export function usePatchSelfTransport() {
  const invalidate = useInvalidateTransport();
  return useMutation({
    mutationFn: (patch: {
      leg: TransportLeg;
      status?: "CANCELLED";
      cancellationReason?: string;
      schedule?: LegScheduleDraft;
    }) => patchSelfTransport(patch),
    onSuccess: (request) => invalidate(request),
  });
}

export function useCreateChangeRequest() {
  const invalidate = useInvalidateTransport();
  return useMutation({
    mutationFn: (draft: ChangeRequestDraft) => createChangeRequest(draft),
    onSuccess: (request) => invalidate(request),
  });
}

export function useDeleteChangeRequest() {
  const invalidate = useInvalidateTransport();
  return useMutation({
    mutationFn: (leg: TransportLeg) => deleteChangeRequest(leg),
    onSuccess: (request) => invalidate(request),
  });
}

export function useCreateDeskTransport() {
  const invalidate = useInvalidateTransport();
  return useMutation({
    mutationFn: (draft: TransportDraft) => createDeskTransport(draft),
    onSuccess: (request) => invalidate(request),
  });
}

export function usePatchTransport(id: string) {
  const invalidate = useInvalidateTransport();
  return useMutation({
    mutationFn: (patch: {
      leg: TransportLeg;
      status?: string;
      cancellationReason?: string;
      distanceKm?: number;
      schedule?: LegScheduleDraft;
    }) => patchTransport(id, patch),
    onSuccess: (request) => invalidate(request),
  });
}

export function useAllotTransport(id: string) {
  const invalidate = useInvalidateTransport();
  return useMutation({
    mutationFn: (draft: AllotDraft) => allotTransport(id, draft),
    onSuccess: (request) => invalidate(request),
  });
}
