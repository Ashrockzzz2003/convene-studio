import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { markPersisted, type LiveKind, type LiveRun, type LiveTurn } from "@/lib/agent/live-runs";
import { listLocalHistory, saveLocalHistory, type StoredTurn } from "@/lib/agent/thread-store";
import { agentFetch } from "@/lib/agent/transport";

export type HistoryKind = LiveKind;

export type HistoryEntry = {
  id: string;
  kind: HistoryKind;
  title: string;
  updatedAt?: string;
};

export type HistoryPayload = {
  configured?: boolean;
  source: "remote" | "local";
  threads: HistoryEntry[];
};

export type ThreadPayload = {
  configured?: boolean;
  chain?: { id?: string };
  turns?: StoredTurn[];
};

export function resolveKind(
  id: string,
  history: HistoryPayload | undefined,
  source: string,
  userId: string,
): HistoryKind {
  const found = history?.threads.find((item) => item.id === id);
  if (found) return found.kind;
  if (source === "local" || listLocalHistory(userId, localStorage).some((chat) => chat.id === id)) {
    return "local";
  }
  return "threads";
}

export async function loadHistory(userId: string): Promise<HistoryPayload> {
  try {
    const response = await agentFetch("/agent/history");
    const payload = response.ok ? ((await response.json()) as HistoryPayload) : null;
    if (payload?.configured && Array.isArray(payload.threads)) {
      return { source: "remote", threads: payload.threads };
    }
  } catch {
    // The browser copy is the fallback when Firestore is not configured.
  }
  return {
    source: "local",
    threads: listLocalHistory(userId, localStorage).map((chat) => ({
      id: chat.id,
      kind: "local" as const,
      title: chat.title,
      updatedAt: chat.updatedAt,
    })),
  };
}

export function mergeHistory(
  chats: HistoryEntry[],
  live: { threadId: string; kind: HistoryKind; title: string; phase: string; updatedAt: number }[],
) {
  const running = live.filter((run) => run.phase === "running");
  const extras: HistoryEntry[] = running
    .filter((run) => !chats.some((chat) => chat.id === run.threadId))
    .map((run) => ({
      id: run.threadId,
      kind: run.kind,
      title: run.title,
      updatedAt: new Date(run.updatedAt).toISOString(),
    }));
  return [...extras, ...chats];
}

export function historyGroups(chats: HistoryEntry[]) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  const yesterday = today - 86_400_000;
  const week = today - 7 * 86_400_000;
  const todayItems: HistoryEntry[] = [];
  const yesterdayItems: HistoryEntry[] = [];
  const weekItems: HistoryEntry[] = [];
  const olderItems: HistoryEntry[] = [];
  for (const chat of chats) {
    const time = Date.parse(chat.updatedAt || "");
    if (!Number.isFinite(time) || time >= today) todayItems.push(chat);
    else if (time >= yesterday) yesterdayItems.push(chat);
    else if (time >= week) weekItems.push(chat);
    else olderItems.push(chat);
  }
  return [
    { label: "Today", items: todayItems },
    { label: "Yesterday", items: yesterdayItems },
    { label: "Previous 7 days", items: weekItems },
    { label: "Older", items: olderItems },
  ].filter((group) => group.items.length > 0);
}

export function chatLabel(value: string) {
  const line = value.replace(/\s+/g, " ").trim();
  return (line || "New chat").slice(0, 72);
}

export function toTurn(turn: StoredTurn): LiveTurn {
  return { ...turn, images: [], files: turn.files ?? [], pending: false };
}

export function toStoredTurn(turn: LiveTurn): StoredTurn {
  return {
    id: turn.id,
    role: turn.role,
    text: turn.text,
    a2ui: turn.a2ui,
    steps: turn.steps.map((step) => ({ ...step, state: "done" as const })),
    followups: turn.followups,
    files: turn.files,
  };
}

export function fileKey(file: { data: string; mime_type: string }) {
  return `${file.mime_type}:${file.data.length}:${file.data.slice(0, 24)}:${file.data.slice(-12)}`;
}

/** Persists completed live runs to local storage (when local) and keeps the shared history cache fresh. */
export function usePersistLiveRuns(userId: string, live: LiveRun[]) {
  const queryClient = useQueryClient();
  useEffect(() => {
    for (const run of live) {
      if (run.phase !== "done" || run.persisted) continue;
      const title = run.title || chatLabel(run.turns.find((turn) => turn.role === "user")?.text || "");
      if (run.kind === "local") {
        saveLocalHistory(
          userId,
          {
            id: run.threadId,
            title,
            updatedAt: new Date().toISOString(),
            chain: run.chain,
            turns: run.turns.filter((turn) => !turn.pending).map(toStoredTurn),
          },
          localStorage,
        );
      }
      queryClient.setQueryData(["agent-history", userId], (current: HistoryPayload | undefined) => {
        if (!current) return current;
        const rest = current.threads.filter((item) => item.id !== run.threadId);
        return {
          ...current,
          threads: [
            { id: run.threadId, kind: run.kind, title, updatedAt: new Date().toISOString() },
            ...rest,
          ],
        };
      });
      if (run.kind !== "local") void queryClient.invalidateQueries({ queryKey: ["agent-history", userId] });
      markPersisted(run.threadId);
    }
  }, [live, queryClient, userId]);
}
