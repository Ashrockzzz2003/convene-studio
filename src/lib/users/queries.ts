import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRevenue, listRegistrations, syncRegistrations } from "@/lib/users/api";

export const usersKeys = {
  all: ["users"] as const,
  registrations: (q?: string, status?: string) =>
    [...usersKeys.all, "registrations", q ?? "", status ?? ""] as const,
  revenue: ["users", "revenue"] as const,
};

export const usersRegistrationsQuery = (q?: string, status?: "pending" | "done") => ({
  queryKey: usersKeys.registrations(q, status),
  queryFn: ({ signal }: { signal?: AbortSignal }) => listRegistrations({ q, status, signal }),
});

export function useUsersRegistrations(q?: string, status?: "pending" | "done") {
  return useQuery(usersRegistrationsQuery(q, status));
}

export const usersRevenueQuery = () => ({
  queryKey: usersKeys.revenue,
  queryFn: ({ signal }: { signal?: AbortSignal }) => getRevenue(signal),
});

export function useUsersRevenue(enabled: boolean) {
  return useQuery({ ...usersRevenueQuery(), enabled });
}

export function useSyncRegistrations() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => syncRegistrations(),
    onSuccess: (report) => {
      if (report.revenue) queryClient.setQueryData(usersKeys.revenue, report.revenue);
      void queryClient.invalidateQueries({ queryKey: [...usersKeys.all, "registrations"] });
    },
  });
}
