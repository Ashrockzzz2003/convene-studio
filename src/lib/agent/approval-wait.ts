import { useQueries } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { approvalActionIds } from "@/lib/agent/answer";
import {
  peekHeldApprovalDecision,
  subscribeHeldApproval,
  takeHeldApprovalDecision,
  type ApprovalDecision,
} from "@/lib/agent/approval-continue";
import { getAiAction } from "@/lib/ai-actions/api";
import { aiActionsKeys } from "@/lib/ai-actions/queries";
import { effectiveActionStatus } from "@/lib/ai-actions/types";

let waiting = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setApprovalWaiting(next: boolean) {
  if (waiting === next) return;
  waiting = next;
  emit();
}

/** Keeps the chat chrome in the waiting state for any still-pending approval in this reply. */
export function useTrackApprovalWait(text: string) {
  const ids = useMemo(() => approvalActionIds(text), [text]);
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: aiActionsKeys.detail(id),
      queryFn: ({ signal }: { signal: AbortSignal }) => getAiAction(id, signal),
    })),
  });
  const awaiting = results.some((result) => {
    if (!result.data) return result.isPending;
    return effectiveActionStatus(result.data) === "PENDING";
  });

  useEffect(() => {
    setApprovalWaiting(awaiting);
  }, [awaiting]);
}

/** Sends a held approval outcome once the current reply is no longer running. */
export function useFlushHeldApproval(busy: boolean, send: (decision: ApprovalDecision) => void) {
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);
  const held = useSyncExternalStore(subscribeHeldApproval, peekHeldApprovalDecision, () => null);
  useEffect(() => {
    if (busy || !held) return;
    const decision = takeHeldApprovalDecision();
    if (!decision) return;
    sendRef.current(decision);
  }, [busy, held]);
}

export function useApprovalWaiting() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => waiting,
    () => false,
  );
}
