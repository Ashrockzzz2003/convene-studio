import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listRegistrations, syncRegistrations } from "@/lib/users/api";

export const usersKeys = {
  all: ["users"] as const,
  registrations: (q?: string, status?: string) =>
    [...usersKeys.all, "registrations", q ?? "", status ?? ""] as const,
};

export const usersRegistrationsQuery = (q?: string, status?: "pending" | "done") => ({
  queryKey: usersKeys.registrations(q, status),
  queryFn: ({ signal }: { signal?: AbortSignal }) => listRegistrations({ q, status, signal }),
});

export function useUsersRegistrations(q?: string, status?: "pending" | "done") {
  return useQuery(usersRegistrationsQuery(q, status));
}

export function useSyncRegistrations() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => syncRegistrations(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersKeys.all }),
  });
}
