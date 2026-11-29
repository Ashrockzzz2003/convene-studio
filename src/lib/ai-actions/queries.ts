import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveAiAction,
  cancelAiAction,
  getAgentUpload,
  getAiAction,
  listAiActions,
  type ListAiActionsParams,
  rejectAiAction,
} from "@/lib/ai-actions/api";
import { isActionExpired } from "@/lib/ai-actions/types";

export const aiActionsKeys = {
  all: ["ai-actions"] as const,
  list: (filters: Omit<ListAiActionsParams, "signal">) => [...aiActionsKeys.all, "list", filters] as const,
  detail: (id: string) => [...aiActionsKeys.all, "detail", id] as const,
  pendingCount: () => [...aiActionsKeys.all, "pending-count"] as const,
  upload: (id: string) => [...aiActionsKeys.all, "upload", id] as const,
};

export function useAgentUpload(id: string | null | undefined, options?: { enabled?: boolean }) {
  const extraEnabled = options?.enabled ?? true;
  return useQuery({
    queryKey: aiActionsKeys.upload(id ?? ""),
    queryFn: ({ signal }) => getAgentUpload(id!, signal),
    enabled: Boolean(id) && extraEnabled,
    staleTime: 60_000,
    retry: false,
  });
}

export function useAiActions(filters: Omit<ListAiActionsParams, "signal"> = {}, enabled = true) {
  return useQuery({
    queryKey: aiActionsKeys.list(filters),
    queryFn: ({ signal }) => listAiActions({ ...filters, signal }),
    enabled,
  });
}

export function useAiAction(id: string, options?: { enabled?: boolean }) {
  const extraEnabled = options?.enabled ?? true;
  return useQuery({
    queryKey: aiActionsKeys.detail(id),
    queryFn: ({ signal }) => getAiAction(id, signal),
    enabled: Boolean(id) && extraEnabled,
    staleTime: 30_000,
  });
}

/** Lightweight sidebar badge query for the signed-in user's unexpired pending approvals. */
export function usePendingAiActionCount(enabled: boolean) {
  return useQuery({
    queryKey: aiActionsKeys.pendingCount(),
    queryFn: async ({ signal }) => {
      try {
        const rows = await listAiActions({ status: "PENDING", mine: true, limit: 50, signal });
        const now = Date.now();
        return rows.filter((row) => !isActionExpired(row, now)).length;
      } catch {
        return 0;
      }
    },
    enabled,
    retry: false,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

export function useApproveAiAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) => approveAiAction(id, note),
    onSuccess: (result, { id }) => {
      queryClient.setQueryData(aiActionsKeys.detail(id), result.action);
      void queryClient.invalidateQueries({ queryKey: aiActionsKeys.all });
      // Refresh desk caches in case the executed write mutated a record the user is viewing.
      void queryClient.invalidateQueries({ queryKey: ["finance"] });
      void queryClient.invalidateQueries({ queryKey: ["transport"] });
      void queryClient.invalidateQueries({ queryKey: ["pr"] });
      void queryClient.invalidateQueries({ queryKey: ["staff"] });
      void queryClient.invalidateQueries({ queryKey: ["hub"] });
      void queryClient.invalidateQueries({ queryKey: ["status"] });
    },
  });
}

export function useRejectAiAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) => rejectAiAction(id, note),
    onSuccess: (action, { id }) => {
      queryClient.setQueryData(aiActionsKeys.detail(id), action);
      void queryClient.invalidateQueries({ queryKey: aiActionsKeys.all });
    },
  });
}

export function useCancelAiAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cancelAiAction(id),
    onSuccess: (action, id) => {
      queryClient.setQueryData(aiActionsKeys.detail(id), action);
      void queryClient.invalidateQueries({ queryKey: aiActionsKeys.all });
    },
  });
}
