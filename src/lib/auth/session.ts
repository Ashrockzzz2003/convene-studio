import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { fetchCurrentUser, login, logout } from "@/lib/auth/service";

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: ({ signal }) => fetchCurrentUser(signal),
  staleTime: 5 * 60 * 1000,
  retry: false,
});

export function useSession() {
  return useSuspenseQuery(sessionQuery).data;
}

const LAST_EMAIL_KEY = "convene.last-email";
const SEEN_WELCOME_KEY = "convene.seen-welcome";

export const rememberedEmail = () => localStorage.getItem(LAST_EMAIL_KEY) ?? "";
export const hasSeenWelcome = () => localStorage.getItem(SEEN_WELCOME_KEY) === "1";
export const markWelcomeSeen = () => localStorage.setItem(SEEN_WELCOME_KEY, "1");

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      login(email, password),
    onSuccess: (user) => {
      localStorage.setItem(LAST_EMAIL_KEY, user.email);
      markWelcomeSeen();
      queryClient.setQueryData(sessionQuery.queryKey, user);
    },
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(sessionQuery.queryKey, null);
    },
  });
}
