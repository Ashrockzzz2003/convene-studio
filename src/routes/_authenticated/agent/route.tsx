import { createFileRoute, Outlet, redirect, useRouterState } from "@tanstack/react-router";
import { AgentThread } from "@/components/agent/agent-thread";
import { canUseAgent } from "@/lib/access";
import { useSession } from "@/lib/auth/session";
import { useDocumentTitle } from "@/lib/use-document-title";

export const Route = createFileRoute("/_authenticated/agent")({
  beforeLoad: ({ context }) => {
    if (!canUseAgent(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: AgentPage,
});

function AgentPage() {
  useDocumentTitle("AI mode");
  const user = useSession();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (!user) return null;
  return (
    <>
      <AgentThread key={user.id} userId={user.id} conversationId={conversationIdFromPath(pathname)} />
      <Outlet />
    </>
  );
}

function conversationIdFromPath(pathname: string) {
  const match = /^\/agent\/([^/]+)$/.exec(pathname);
  if (!match?.[1]) return "";
  let id = "";
  try {
    id = decodeURIComponent(match[1]);
  } catch {
    return "";
  }
  return /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : "";
}
