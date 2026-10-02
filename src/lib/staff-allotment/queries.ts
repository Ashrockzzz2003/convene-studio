import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createStaffAllotment,
  deleteStaffAllotment,
  getStaffAllotment,
  listStaffAllotments,
  updateStaffAllotment,
} from "@/lib/staff-allotment/api";
import type {
  AllotmentDraft,
  AllotmentUpdateDraft,
  ListAllotmentFilters,
} from "@/lib/staff-allotment/types";

export const allotmentKeys = {
  all: ["staff-allotment"] as const,
  lists: () => [...allotmentKeys.all, "list"] as const,
  list: (filters: ListAllotmentFilters) => [...allotmentKeys.lists(), filters] as const,
  detail: (id: string) => [...allotmentKeys.all, "detail", id] as const,
};

export function useStaffAllotments(filters: ListAllotmentFilters, enabled = true) {
  return useQuery({
    queryKey: allotmentKeys.list(filters),
    queryFn: ({ signal }) => listStaffAllotments(filters, signal),
    enabled,
  });
}

export function useStaffAllotment(id: string, enabled = true) {
  return useQuery({
    queryKey: allotmentKeys.detail(id),
    queryFn: ({ signal }) => getStaffAllotment(id, signal),
    enabled: !!id && enabled,
  });
}

function useInvalidateAllotments() {
  const queryClient = useQueryClient();
  return (id?: string) => {
    const tasks = [queryClient.invalidateQueries({ queryKey: allotmentKeys.lists() })];
    if (id) tasks.push(queryClient.invalidateQueries({ queryKey: allotmentKeys.detail(id) }));
    return Promise.all(tasks);
  };
}

export function useCreateStaffAllotment() {
  const invalidate = useInvalidateAllotments();
  return useMutation({
    mutationFn: (draft: AllotmentDraft) => createStaffAllotment(draft),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateStaffAllotment(id: string) {
  const invalidate = useInvalidateAllotments();
  return useMutation({
    mutationFn: (draft: AllotmentUpdateDraft) => updateStaffAllotment(id, draft),
    onSuccess: () => invalidate(id),
  });
}

export function useDeleteStaffAllotment() {
  const invalidate = useInvalidateAllotments();
  return useMutation({
    mutationFn: (id: string) => deleteStaffAllotment(id),
    onSuccess: () => invalidate(),
  });
}
