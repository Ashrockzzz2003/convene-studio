import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  allotGuest,
  createPool,
  createRoom,
  deletePool,
  deleteRoom,
  getPool,
  getRoom,
  getSelfStay,
  listAssignCandidates,
  listPools,
  moveRoom,
  requestStay,
  unassignGuest,
  updateAllotment,
  updatePool,
  updateRoom,
} from "@/lib/stay/api";
import type {
  BedAllotDraft,
  BedAllotUpdate,
  PoolDraft,
  RoomDraft,
  StayRequestDraft,
} from "@/lib/stay/types";

export const stayKeys = {
  all: ["stay"] as const,
  pools: () => [...stayKeys.all, "pools"] as const,
  pool: (id: string) => [...stayKeys.all, "pool", id] as const,
  room: (poolId: string, roomId: string) =>
    [...stayKeys.all, "room", poolId, roomId] as const,
  self: () => [...stayKeys.all, "self"] as const,
  assignCandidates: () => [...stayKeys.all, "assign-candidates"] as const,
};

export const stayPoolsQuery = () => ({
  queryKey: stayKeys.pools(),
  queryFn: ({ signal }: { signal?: AbortSignal }) => listPools(signal),
});

export const stayPoolQuery = (id: string) => ({
  queryKey: stayKeys.pool(id),
  queryFn: ({ signal }: { signal?: AbortSignal }) => getPool(id, signal),
});

export const stayRoomQuery = (poolId: string, roomId: string) => ({
  queryKey: stayKeys.room(poolId, roomId),
  queryFn: ({ signal }: { signal?: AbortSignal }) => getRoom(poolId, roomId, signal),
});

export const staySelfQuery = () => ({
  queryKey: stayKeys.self(),
  queryFn: ({ signal }: { signal?: AbortSignal }) => getSelfStay(signal),
});

export function useStayPools() {
  return useQuery(stayPoolsQuery());
}

export function useStayPool(id: string, enabled = true) {
  return useQuery({ ...stayPoolQuery(id), enabled: !!id && enabled });
}

export function useStayRoom(poolId: string, roomId: string, enabled = true) {
  return useQuery({
    ...stayRoomQuery(poolId, roomId),
    enabled: !!poolId && !!roomId && enabled,
  });
}

export function useStaySelf(enabled = true) {
  return useQuery({ ...staySelfQuery(), enabled });
}

export const stayAssignCandidatesQuery = () => ({
  queryKey: stayKeys.assignCandidates(),
  queryFn: ({ signal }: { signal?: AbortSignal }) => listAssignCandidates(signal),
});

export function useStayAssignCandidates(enabled = true) {
  return useQuery({ ...stayAssignCandidatesQuery(), enabled });
}

function useInvalidateStay() {
  const queryClient = useQueryClient();
  return (poolId?: string, roomId?: string) => {
    const tasks = [
      queryClient.invalidateQueries({ queryKey: stayKeys.pools() }),
      queryClient.invalidateQueries({ queryKey: stayKeys.self() }),
      queryClient.invalidateQueries({ queryKey: stayKeys.assignCandidates() }),
    ];
    if (poolId) tasks.push(queryClient.invalidateQueries({ queryKey: stayKeys.pool(poolId) }));
    if (poolId && roomId) {
      tasks.push(queryClient.invalidateQueries({ queryKey: stayKeys.room(poolId, roomId) }));
    }
    return Promise.all(tasks);
  };
}

export function useCreatePool() {
  const invalidate = useInvalidateStay();
  return useMutation({
    mutationFn: (draft: PoolDraft) => createPool(draft),
    onSuccess: (pool) => invalidate(pool.id),
  });
}

export function useUpdatePool(id: string) {
  const invalidate = useInvalidateStay();
  return useMutation({
    mutationFn: (draft: Partial<PoolDraft>) => updatePool(id, draft),
    onSuccess: () => invalidate(id),
  });
}

export function useDeletePool() {
  const invalidate = useInvalidateStay();
  return useMutation({
    mutationFn: (id: string) => deletePool(id),
    onSuccess: () => invalidate(),
  });
}

export function useCreateRoom(poolId: string) {
  const invalidate = useInvalidateStay();
  return useMutation({
    mutationFn: (draft: RoomDraft) => createRoom(poolId, draft),
    onSuccess: (room) => invalidate(poolId, room.id),
  });
}

export function useUpdateRoom(poolId: string, roomId: string) {
  const invalidate = useInvalidateStay();
  return useMutation({
    mutationFn: (draft: Partial<RoomDraft>) => updateRoom(poolId, roomId, draft),
    onSuccess: () => invalidate(poolId, roomId),
  });
}

export function useDeleteRoom(poolId: string) {
  const invalidate = useInvalidateStay();
  return useMutation({
    mutationFn: (roomId: string) => deleteRoom(poolId, roomId),
    onSuccess: () => invalidate(poolId),
  });
}

export function useMoveRoom(sourcePoolId: string, roomId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (destPoolId: string) => moveRoom(sourcePoolId, roomId, destPoolId),
    onSuccess: (room, destPoolId) => {
      // Seed the dest route cache and leave the current room query intact so
      // the detail page can navigate without flashing "not found".
      queryClient.setQueryData(stayKeys.room(destPoolId, room.id), room);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: stayKeys.pools() }),
        queryClient.invalidateQueries({ queryKey: stayKeys.self() }),
        queryClient.invalidateQueries({ queryKey: stayKeys.pool(sourcePoolId) }),
        queryClient.invalidateQueries({ queryKey: stayKeys.pool(destPoolId) }),
      ]);
    },
  });
}

export function useAllotGuest(poolId: string, roomId: string) {
  const invalidate = useInvalidateStay();
  return useMutation({
    mutationFn: (draft: BedAllotDraft) => allotGuest(poolId, roomId, draft),
    onSuccess: () => invalidate(poolId, roomId),
  });
}

export function useUpdateAllotment(poolId: string, roomId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ allotmentId, draft }: { allotmentId: string; draft: BedAllotUpdate }) =>
      updateAllotment(poolId, roomId, allotmentId, draft),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: stayKeys.all }),
  });
}

export function useUnassignGuest(poolId: string, roomId: string) {
  const invalidate = useInvalidateStay();
  return useMutation({
    mutationFn: (allotmentId: string) => unassignGuest(poolId, roomId, allotmentId),
    onSuccess: () => invalidate(poolId, roomId),
  });
}

export function useRequestStay() {
  const invalidate = useInvalidateStay();
  return useMutation({
    mutationFn: (draft: StayRequestDraft) => requestStay(draft),
    onSuccess: () => invalidate(),
  });
}
