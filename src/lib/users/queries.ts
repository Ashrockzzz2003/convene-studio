import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getRevenue,
  listMentees,
  listRegistrations,
  patchRegistrationDesk,
  syncRegistrations,
} from "@/lib/users/api";
import type { Registration } from "@/lib/users/types";

export const usersKeys = {
  all: ["users"] as const,
  registrations: (q?: string, status?: string) =>
    [...usersKeys.all, "registrations", q ?? "", status ?? ""] as const,
  mentees: (q?: string) => [...usersKeys.all, "mentees", q ?? ""] as const,
  revenue: ["users", "revenue"] as const,
};

/** Loads the full registration list once; text search is client-side on the Registrations page. */
export const usersRegistrationsQuery = (q?: string, status?: "pending" | "done") => ({
  queryKey: usersKeys.registrations(q, status),
  queryFn: ({ signal }: { signal?: AbortSignal }) =>
    listRegistrations({ q: q?.trim() || undefined, status, signal }),
});

export function useUsersRegistrations(q?: string, status?: "pending" | "done") {
  return useQuery(usersRegistrationsQuery(q, status));
}

export const usersMenteesQuery = (q?: string) => ({
  queryKey: usersKeys.mentees(q),
  queryFn: ({ signal }: { signal?: AbortSignal }) => listMentees({ q: q?.trim() || undefined, signal }),
});

export function useUsersMentees(q?: string) {
  return useQuery(usersMenteesQuery(q));
}

function applyDeskPatch(
  person: Registration,
  body: { present?: boolean; kit_issued?: boolean },
) {
  const next = { ...person };
  if (body.present != null) {
    next.present = body.present;
    next.present_at = body.present ? new Date().toISOString() : null;
    next.present_by = body.present ? next.present_by : null;
  }
  if (body.kit_issued != null) {
    next.kit_issued = body.kit_issued;
    next.kit_issued_at = body.kit_issued ? new Date().toISOString() : null;
    next.kit_issued_by = body.kit_issued ? next.kit_issued_by : null;
  }
  return next;
}

function replaceDeskRowInCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  email: string,
  row: Registration,
) {
  const key = email.trim().toLowerCase();
  queryClient.setQueriesData<Registration[]>(
    { queryKey: [...usersKeys.all, "registrations"] },
    (old) =>
      old?.map((person) => (person.email.trim().toLowerCase() === key ? row : person)),
  );
}

function patchDeskInCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  email: string,
  body: { present?: boolean; kit_issued?: boolean },
) {
  const key = email.trim().toLowerCase();
  queryClient.setQueriesData<Registration[]>(
    { queryKey: [...usersKeys.all, "registrations"] },
    (old) =>
      old?.map((person) =>
        person.email.trim().toLowerCase() === key ? applyDeskPatch(person, body) : person,
      ),
  );
}

export function usePatchRegistrationDesk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; present?: boolean; kit_issued?: boolean }) =>
      patchRegistrationDesk(body),
    onMutate: (body) => {
      patchDeskInCaches(queryClient, body.email, body);
    },
    onSuccess: (row, body) => {
      replaceDeskRowInCaches(queryClient, body.email, row);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: [...usersKeys.all, "registrations"] });
    },
  });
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
      void queryClient.invalidateQueries({ queryKey: [...usersKeys.all, "mentees"] });
    },
  });
}
