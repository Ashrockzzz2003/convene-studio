import { useSyncExternalStore } from "react";
import type { AgentAction } from "@/components/agent/a2ui-view";
import type { RunStep } from "@/components/agent/step-ticker";
import { fallbackFollowups } from "@/lib/agent/answer";
import {
  ingestBatchGuidance,
  ingestStepBody,
  ingestStepTitle,
  isIngestStepTitle,
  splitAttachmentBatches,
} from "@/lib/agent/attachment-pipeline";
import type { AgentTextFile } from "@/lib/agent/attachments";
import type { AgentImage } from "@/lib/agent/images";
import type { AgentModelProfile } from "@/lib/agent/model-profile";
import type { PageContext } from "@/lib/agent/page-context";
import { failureMessage, postTurn, type TurnFile } from "@/lib/agent/turn-stream";
import { agentFetch } from "@/lib/agent/transport";

export type LiveKind = "threads" | "archives" | "open" | "local";

export type LiveTurn = {
  id: string;
  role: "user" | "agent";
  text: string;
  images: AgentImage[];
  /** Names of text files sent with a user message. The file body stays out of the transcript. */
  attachmentNames?: string[];
  a2ui: unknown[];
  files: TurnFile[];
  steps: RunStep[];
  followups: string[];
  pending?: boolean;
  /** Elephant UI: file upload split into API batches (goldfish ingest). */
  ingest?: { batch: number; total: number; files?: number };
};

export type LivePhase = "running" | "done" | "error" | "stopped";

export type LiveRun = {
  threadId: string;
  kind: LiveKind;
  title: string;
  phase: LivePhase;
  source: "browser" | "remote";
  turns: LiveTurn[];
  chain: { id: string; environmentId: string };
  notice: string;
  restoreText: string;
  restoreImages: AgentImage[];
  restoreFiles: AgentTextFile[];
  created: boolean;
  persisted: boolean;
  consumed: boolean;
  updatedAt: number;
};

type RemoteRun = {
  id: string;
  kind: LiveKind;
  title: string;
  phase: "running" | "done" | "error";
  userText: string;
  text: string;
  steps: RunStep[];
  a2ui: unknown[];
  followups: string[];
  chainId: string;
  error: string;
  updatedAt: number;
};

const runs = new Map<string, LiveRun>();
const savedTurns = new Map<string, LiveTurn[]>();
const listeners = new Set<() => void>();
const settleListeners = new Set<(run: LiveRun) => void>();
let snapshot: LiveRun[] = [];
let pollTimer = 0;
let pollStarted = false;

export function useLiveRuns() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function getLiveRun(threadId: string) {
  return runs.get(threadId);
}

export function onLiveSettle(listener: (run: LiveRun) => void) {
  settleListeners.add(listener);
  return () => {
    settleListeners.delete(listener);
  };
}

export function startLiveRun(input: {
  threadId: string;
  kind: LiveKind;
  title: string;
  created: boolean;
  prior: LiveTurn[];
  userText: string;
  images: AgentImage[];
  files?: AgentTextFile[];
  chain: { id: string; environmentId: string };
  action?: AgentAction;
  pageContext?: PageContext;
  guidance?: string;
  modelProfile?: AgentModelProfile;
}) {
  const current = runs.get(input.threadId);
  if (current?.phase === "running") return;
  const controller = new AbortController();
  const ingestBatches =
    input.action || input.images.length + (input.files?.length ?? 0) === 0
      ? []
      : splitAttachmentBatches(input.images, input.files ?? []);
  const batchCount = Math.max(ingestBatches.length, 1);
  const attachmentCount =
    input.action ? 0 : input.images.length + (input.files?.length ?? 0);
  const userTurn: LiveTurn = {
    id: crypto.randomUUID(),
    role: "user",
    text: input.action ? input.action.userMessage || input.action.name : input.userText,
    images: input.action ? [] : input.images,
    attachmentNames: input.action ? [] : (input.files ?? []).map((file) => file.name),
    a2ui: [],
    files: [],
    steps: [],
    followups: [],
  };
  const pendingId = crypto.randomUUID();
  const agentTurn: LiveTurn = {
    id: pendingId,
    role: "agent",
    text: "",
    images: [],
    a2ui: [],
    files: [],
    steps: [],
    followups: [],
    pending: true,
    ingest: batchCount > 1 ? { batch: 0, total: batchCount, files: attachmentCount } : undefined,
  };
  const run: LiveRun = {
    threadId: input.threadId,
    kind: input.kind,
    title: input.title,
    phase: "running",
    source: "browser",
    turns: [...input.prior.filter((turn) => !turn.pending), userTurn, agentTurn],
    chain: input.chain,
    notice: "",
    restoreText: input.userText,
    restoreImages: input.images,
    restoreFiles: input.files ?? [],
    created: input.created,
    persisted: false,
    consumed: false,
    updatedAt: Date.now(),
  };
  runs.set(input.threadId, run);
  controllers.set(input.threadId, controller);
  publish();

  void streamIngestTurns({
    run,
    pendingId,
    userTurnId: userTurn.id,
    controller,
    batchCount,
    attachmentCount,
    ingestBatches: ingestBatches.length > 0 ? ingestBatches : [{ images: input.images, files: input.files ?? [] }],
    batchIndex: 0,
    input,
    accumulatedText: "",
    accumulatedSteps: [],
    accumulatedFiles: [] as TurnFile[],
    accumulatedA2ui: [] as unknown[],
  });
}

type IngestState = {
  run: LiveRun;
  pendingId: string;
  userTurnId: string;
  controller: AbortController;
  batchCount: number;
  attachmentCount: number;
  ingestBatches: { images: AgentImage[]; files: AgentTextFile[] }[];
  batchIndex: number;
  input: Parameters<typeof startLiveRun>[0];
  accumulatedText: string;
  accumulatedSteps: RunStep[];
  accumulatedFiles: TurnFile[];
  accumulatedA2ui: unknown[];
};

function streamIngestTurns(state: IngestState) {
  const { run, pendingId, controller, ingestBatches, batchIndex, input, batchCount, attachmentCount } = state;
  const batch = ingestBatches[batchIndex] ?? { images: [], files: [] };
  const isFirst = batchIndex === 0;
  const isLast = batchIndex >= ingestBatches.length - 1;
  const guidance = [
    input.guidance,
    ingestBatchGuidance(batchIndex + 1, batchCount),
  ]
    .filter(Boolean)
    .join("\n\n");

  if (batchCount > 1) {
    patchAgent(run, pendingId, (turn) => ({
      ...turn,
      ingest: { batch: batchIndex + 1, total: batchCount, files: attachmentCount },
      steps: [
        ...turn.steps.filter((step) => !isIngestStepTitle(step.title)),
        {
          index: 9000 + batchIndex,
          title: ingestStepTitle(batchIndex + 1, batchCount, attachmentCount),
          body: ingestStepBody(batchIndex + 1, batchCount, attachmentCount),
          state: isLast ? "running" : "done",
        },
      ],
    }));
  }

  let textFlushTimer = 0;
  let lastTextFlush = 0;
  const TEXT_FLUSH_MS = 48;
  const flushStreamedText = () => {
    patchAgent(run, pendingId, (turn) => ({ ...turn, text: state.accumulatedText }));
  };

  void postTurn(
    {
      text: input.action ? undefined : isFirst ? input.userText : "",
      images: input.action ? undefined : batch.images,
      files: input.action ? undefined : batch.files,
      action: input.action,
      previous_interaction_id: run.chain.id || undefined,
      environment_id: run.chain.environmentId || undefined,
      thread_id: input.threadId,
      thread_kind: input.kind,
      ...(input.pageContext ? { page_context: input.pageContext } : {}),
      ...(guidance ? { guidance } : {}),
      ...(isFirst && !run.chain.id && input.modelProfile ? { model_profile: input.modelProfile } : {}),
    },
    {
      delta(chunk) {
        if (!isLast) return;
        state.accumulatedText += chunk;
        const now = Date.now();
        if (now - lastTextFlush >= TEXT_FLUSH_MS) {
          lastTextFlush = now;
          if (textFlushTimer) {
            window.clearTimeout(textFlushTimer);
            textFlushTimer = 0;
          }
          flushStreamedText();
          return;
        }
        if (!textFlushTimer) {
          textFlushTimer = window.setTimeout(() => {
            lastTextFlush = Date.now();
            textFlushTimer = 0;
            flushStreamedText();
          }, TEXT_FLUSH_MS);
        }
      },
      step(next) {
        if (!isLast && next.index < 9000) return;
        state.accumulatedSteps = upsertStep(state.accumulatedSteps, next);
        patchAgent(run, pendingId, (turn) => ({ ...turn, steps: [...state.accumulatedSteps] }));
      },
      file(file) {
        state.accumulatedFiles.push(file);
        patchAgent(run, pendingId, (turn) => ({ ...turn, files: [...state.accumulatedFiles] }));
      },
    },
    controller.signal,
  )
    .then((done) => {
      run.chain = { id: done.id, environmentId: done.environment_id };

      if (!isLast) {
        state.accumulatedText = "";
        state.accumulatedA2ui = [];
        state.accumulatedSteps = state.accumulatedSteps.filter((step) => step.index >= 9000);
        patchAgent(run, pendingId, (turn) => ({
          ...turn,
          text: "",
          steps: state.accumulatedSteps,
        }));
        streamIngestTurns({ ...state, batchIndex: batchIndex + 1 });
        return;
      }

      state.accumulatedText = done.text.length > 0 ? done.text : state.accumulatedText;
      state.accumulatedA2ui = done.a2ui;

      run.phase = "done";
      run.updatedAt = Date.now();
      patchAgent(run, pendingId, (turn) => ({
        ...turn,
        text: done.text.length > 0 ? done.text : state.accumulatedText,
        a2ui: done.a2ui,
        files: done.files.length > 0 ? done.files : state.accumulatedFiles,
        followups: done.followups?.length
          ? done.followups
          : fallbackFollowups(
              done.text || state.accumulatedText,
              turn.steps.map((step) => ({ label: step.title })),
            ),
        pending: false,
        ingest: undefined,
      }));
      controllers.delete(input.threadId);
      publish();
      settle(run);
    })
    .catch((error: unknown) => {
      const stopped = controller.signal.aborted;
      run.phase = stopped ? "stopped" : "error";
      run.notice = stopped ? "" : failureMessage(error);
      if (!stopped) {
        run.turns = run.turns.filter((turn) => turn.id !== state.userTurnId && turn.id !== pendingId);
      }
      run.updatedAt = Date.now();
      controllers.delete(input.threadId);
      publish();
      settle(run);
    });
}

export function stopLiveRun(threadId: string) {
  const run = runs.get(threadId);
  void agentFetch("/agent/stop", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ thread_id: threadId }),
  }).catch(() => {
    // The local stream still stops. The server drops the run on the next check.
  });
  if (run?.source === "browser") {
    const controller = controllers.get(threadId);
    controller?.abort();
  } else if (run) {
    run.phase = "stopped";
    run.turns = savedTurns.get(threadId) ?? run.turns.filter((turn) => !turn.pending);
    run.notice = "";
    publish();
  }
}

const controllers = new Map<string, AbortController>();

export function markPersisted(threadId: string) {
  const run = runs.get(threadId);
  if (!run || run.persisted) return;
  run.persisted = true;
  publish();
}

export function consumeRun(threadId: string) {
  runs.delete(threadId);
  controllers.delete(threadId);
  savedTurns.delete(threadId);
  publish();
}

export function watchServerRuns() {
  if (!pollStarted) {
    pollStarted = true;
    void pull();
  }
  return () => {
    // The page can leave and come back. Polling stays on so a background run is current.
  };
}

export function transcriptFor(
  saved: LiveTurn[],
  remote: { id: string; userText: string; text: string; steps: RunStep[]; a2ui: unknown[]; followups: string[]; phase: string },
) {
  const user: LiveTurn = {
    id: `run-user-${remote.id}`,
    role: "user",
    text: remote.userText,
    images: [],
    a2ui: [],
    files: [],
    steps: [],
    followups: [],
  };
  const agent: LiveTurn = {
    id: `run-agent-${remote.id}`,
    role: "agent",
    text: remote.text,
    images: [],
    a2ui: remote.a2ui,
    files: [],
    steps: remote.steps,
    followups: remote.followups,
    pending: remote.phase === "running",
  };
  if (remote.phase === "error") return saved;
  const last = saved.at(-1);
  const previous = saved.at(-2);
  if (
    remote.phase === "done" &&
    last?.role === "agent" &&
    previous?.role === "user" &&
    previous.text === remote.userText
  ) {
    return saved;
  }
  return [...saved, user, agent];
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return snapshot;
}

function publish() {
  snapshot = [...runs.values()];
  for (const listener of listeners) listener();
}

function settle(run: LiveRun) {
  if (run.phase === "running" || run.phase === "done") return;
  for (const listener of settleListeners) listener(run);
}

function patchAgent(run: LiveRun, pendingId: string, update: (turn: LiveTurn) => LiveTurn) {
  run.turns = run.turns.map((turn) => (turn.id === pendingId ? update(turn) : turn));
  run.updatedAt = Date.now();
  publish();
}

function upsertStep(steps: RunStep[], next: RunStep) {
  const index = steps.findIndex((step) => step.index === next.index);
  if (index === -1) return [...steps, next].toSorted((a, b) => a.index - b.index);
  return steps.map((step) => (step.index === next.index ? next : step));
}

async function pull() {
  try {
    const response = await agentFetch("/agent/runs");
    const payload = response.ok ? ((await response.json()) as { runs?: RemoteRun[] }) : null;
    const incoming = payload?.runs ?? [];
    const seen = new Set(incoming.map((run) => run.id));
    await Promise.all(
      incoming.filter((remote) => runs.get(remote.id)?.source !== "browser").map((remote) => applyRemote(remote)),
    );
    for (const [id, run] of runs) {
      if (run.source === "remote" && run.phase === "running" && !seen.has(id)) {
        run.phase = "stopped";
        run.turns = savedTurns.get(id) ?? [];
        run.notice = "";
        publish();
        settle(run);
      }
    }
    if (incoming.some((run) => run.phase === "running") || [...runs.values()].some((run) => run.phase === "running")) {
      window.clearTimeout(pollTimer);
      pollTimer = window.setTimeout(() => void pull(), 1000);
      return;
    }
  } catch {
    window.clearTimeout(pollTimer);
    pollTimer = window.setTimeout(() => void pull(), 2000);
    return;
  }
  pollTimer = 0;
  pollStarted = false;
}

async function applyRemote(remote: RemoteRun) {
  if (!savedTurns.has(remote.id)) {
    savedTurns.set(remote.id, await loadSavedTurns(remote.id, remote.kind));
  }
  const saved = savedTurns.get(remote.id) ?? [];
  const current = runs.get(remote.id);
  runs.set(remote.id, {
    threadId: remote.id,
    kind: remote.kind,
    title: remote.title,
    phase: remote.phase,
    source: "remote",
    turns: remote.phase === "error" ? saved : transcriptFor(saved, remote),
    chain: { id: remote.chainId || "", environmentId: "" },
    notice: remote.error || "",
    restoreText: remote.userText,
    restoreImages: current?.restoreImages ?? [],
    restoreFiles: current?.restoreFiles ?? [],
    created: false,
    persisted: remote.kind !== "local" && remote.phase === "done",
    consumed: false,
    updatedAt: remote.updatedAt || Date.now(),
  });
  publish();
  const stored = runs.get(remote.id);
  if (stored && remote.phase === "error") settle(stored);
}

async function loadSavedTurns(threadId: string, kind: LiveKind): Promise<LiveTurn[]> {
  try {
    const response = await agentFetch(
      `/agent/history?id=${encodeURIComponent(threadId)}&kind=${encodeURIComponent(kind)}`,
    );
    const payload = response.ok
      ? ((await response.json()) as { turns?: Array<Omit<LiveTurn, "images" | "pending"> & { files?: LiveTurn["files"] }> })
      : null;
    return (payload?.turns ?? []).map((turn) => ({
      id: turn.id,
      role: turn.role,
      text: turn.text,
      images: [],
      a2ui: turn.a2ui,
      files: turn.files ?? [],
      steps: turn.steps,
      followups: turn.followups,
      pending: false,
    }));
  } catch {
    return [];
  }
}
