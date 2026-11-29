import type { AgentAction } from "@/components/agent/a2ui-view";
import type { RunStep } from "@/components/agent/step-ticker";
import type { AgentTextFile } from "@/lib/agent/attachments";
import type { AgentImage } from "@/lib/agent/images";
import type { AgentModelProfile } from "@/lib/agent/model-profile";
import type { PageContext } from "@/lib/agent/page-context";
import { agentFetch } from "@/lib/agent/transport";

export type TurnFile = { mime_type: string; data: string; alt?: string };

export type DonePayload = {
  id: string;
  environment_id: string;
  text: string;
  a2ui: unknown[];
  files: TurnFile[];
  followups?: string[];
};

export async function postTurn(
  body: {
    text?: string;
    images?: AgentImage[];
    files?: AgentTextFile[];
    action?: AgentAction;
    previous_interaction_id?: string;
    environment_id?: string;
    thread_id?: string;
    thread_kind?: string;
    page_context?: PageContext;
    guidance?: string;
    model_profile?: AgentModelProfile;
  },
  onEvent: {
    delta: (text: string) => void;
    step: (step: RunStep) => void;
    file: (file: TurnFile) => void;
  },
  signal: AbortSignal,
): Promise<DonePayload> {
  const response = await agentFetch("/agent/turn", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(310_000)]),
  });
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream")) {
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(payload?.message || fallbackMessage(response.status));
  }
  if (!response.body) throw new Error("Something went wrong. Please try again.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let done: DonePayload | null = null;
  for (;;) {
    // The stream has to be read in order; each chunk depends on the last.
    // oxlint-disable-next-line no-await-in-loop
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const event = frame.match(/^event: (.+)$/m)?.[1];
      const data = frame.match(/^data: (.+)$/m)?.[1];
      if (!event || !data) continue;
      const payload = JSON.parse(data) as {
        text?: string;
        message?: string;
        index?: number;
        title?: string;
        body?: string;
        state?: "running" | "done";
        mime_type?: string;
        data?: string;
        followups?: string[];
      };
      if (event === "delta" && payload.text) onEvent.delta(payload.text);
      if (event === "step" && typeof payload.index === "number" && payload.title) {
        onEvent.step({
          index: payload.index,
          title: payload.title,
          body: payload.body ?? "",
          state: payload.state === "done" ? "done" : "running",
        });
      }
      if (event === "file" && payload.data && payload.mime_type) {
        onEvent.file({ data: payload.data, mime_type: payload.mime_type });
      }
      if (event === "error") throw new Error(payload.message || "Something went wrong. Please try again.");
      if (event === "done") done = payload as DonePayload;
    }
  }
  if (!done) throw new Error("Something went wrong. Please try again.");
  return done;
}

export function failureMessage(error: unknown) {
  if (error instanceof Error && error.name === "TimeoutError") return "That took too long.";
  if (error instanceof TypeError) return "That didn't go through.";
  if (error instanceof Error && error.message) return error.message;
  return "That didn't go through.";
}

function fallbackMessage(status: number) {
  if (status === 401) return "Sign in again.";
  if (status === 403) return "You don't have access to AI mode.";
  return "Something went wrong. Please try again.";
}
