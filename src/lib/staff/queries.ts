import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createStaff,
  deleteStaff,
  listStaff,
  updateStaff,
} from "@/lib/staff/api";
import type { StaffCreateDraft, StaffUpdateDraft } from "@/lib/staff/types";

export const staffKeys = {
  all: ["staff"] as const,
  list: (q?: string) => [...staffKeys.all, "list", q ?? ""] as const,
};

export const staffListQuery = (q?: string) =>
  queryOptions({
    queryKey: staffKeys.list(q),
    queryFn: ({ signal }) => listStaff({ q, signal }),
  });

export function useStaffList(q?: string, enabled = true) {
  return useQuery({ ...staffListQuery(q), enabled });
}

function useInvalidateStaff() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: staffKeys.all });
}

export function useCreateStaff() {
  const invalidate = useInvalidateStaff();
  return useMutation({
    mutationFn: (draft: StaffCreateDraft) => createStaff(draft),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateStaff(id: string) {
  const invalidate = useInvalidateStaff();
  return useMutation({
    mutationFn: (draft: StaffUpdateDraft) => updateStaff(id, draft),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteStaff() {
  const invalidate = useInvalidateStaff();
  return useMutation({
    mutationFn: (id: string) => deleteStaff(id),
    onSuccess: () => invalidate(),
  });
}
