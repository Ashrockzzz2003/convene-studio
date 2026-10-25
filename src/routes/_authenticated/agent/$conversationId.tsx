import { createFileRoute, redirect } from "@tanstack/react-router";

const CONVERSATION_ID = /^[A-Za-z0-9_-]{1,80}$/;

export const Route = createFileRoute("/_authenticated/agent/$conversationId")({
  beforeLoad: ({ params }) => {
    if (!CONVERSATION_ID.test(params.conversationId)) throw redirect({ to: "/agent", replace: true });
  },
  component: () => null,
});
