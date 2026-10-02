import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createStatusUpdate,
  deleteStatusUpdate,
  listStatusUpdates,
  updateStatusUpdate,
} from "@/lib/status/api";
import type {
  StatusCreateDraft,
  StatusTargetType,
  StatusUpdateDraft,
} from "@/lib/status/types";

export const statusKeys = {
  all: ["status"] as const,
  lists: () => [...statusKeys.all, "list"] as const,
  list: (targetType: StatusTargetType, targetId: string) =>
    [...statusKeys.lists(), targetType, targetId] as const,
};

export function useStatusUpdates(targetType: StatusTargetType, targetId: string, enabled = true) {
  return useQuery({
    queryKey: statusKeys.list(targetType, targetId),
    queryFn: ({ signal }) => listStatusUpdates({ targetType, targetId }, signal),
    enabled: !!targetId && enabled,
  });
}

function useInvalidateStatus() {
  const queryClient = useQueryClient();
  return (targetType?: StatusTargetType, targetId?: string) => {
    if (targetType && targetId) {
      return queryClient.invalidateQueries({ queryKey: statusKeys.list(targetType, targetId) });
    }
    return queryClient.invalidateQueries({ queryKey: statusKeys.lists() });
  };
}

export function useCreateStatusUpdate(targetType: StatusTargetType, targetId: string) {
  const invalidate = useInvalidateStatus();
  return useMutation({
    mutationFn: (draft: StatusCreateDraft) => createStatusUpdate(draft),
    onSuccess: () => invalidate(targetType, targetId),
  });
}

export function useUpdateStatusUpdate(targetType: StatusTargetType, targetId: string) {
  const invalidate = useInvalidateStatus();
  return useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: StatusUpdateDraft }) =>
      updateStatusUpdate(id, draft),
    onSuccess: () => invalidate(targetType, targetId),
  });
}

export function useDeleteStatusUpdate(targetType: StatusTargetType, targetId: string) {
  const invalidate = useInvalidateStatus();
  return useMutation({
    mutationFn: (id: string) => deleteStatusUpdate(id),
    onSuccess: () => invalidate(targetType, targetId),
  });
}
