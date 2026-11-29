import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Loader2, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActionFacts } from "@/components/ai-actions/action-facts";
import { Button } from "@/components/ui/button";
import { sequenceDecision, type ApprovalDecision } from "@/lib/agent/approval-continue";
import { approvalActionIds } from "@/lib/agent/answer";
import { useAiAction, useApproveAiAction, useRejectAiAction } from "@/lib/ai-actions/queries";
import {
  type AiActionStatus,
  aiActionStatusLabel,
  effectiveActionStatus,
  formatCountdown,
  formatToolLabel,
} from "@/lib/ai-actions/types";
import { ApiError } from "@/lib/api/client";
import { canSeeAllAiActions } from "@/lib/access";
import { useSession } from "@/lib/auth/session";
import { TicketNotesPreview } from "@/components/agent/approval-ticket-preview";
import type { AgentImage } from "@/lib/agent/images";
import {
  indexTicketImagesFromTurns,
  resolveTicketImage,
  ticketIdFromTransportBody,
  ticketImageNameFromTransportBody,
} from "@/lib/agent/ticket-preview";
import type { LiveTurn } from "@/lib/agent/live-runs";
import { cn } from "cn";

type CardReport = {
  pending: boolean;
  destructive?: boolean;
  action: {
    id: string;
    summary: string;
    status: AiActionStatus;
    executed_status_code?: number | null;
    executed_response_body?: string | null;
  } | null;
};

const seenPending = new Set<string>();
const continuedBatches = new Set<string>();

function batchKey(ids: string[]) {
  return ids.toSorted().join("\n");
}

/** A failure from the last few minutes still belongs to this chat, even if the card remounted. */
function recentFailure(action: { status: AiActionStatus; executed_at?: string | null; decided_at?: string | null }) {
  if (action.status !== "FAILED") return false;
  const when = Date.parse(action.executed_at || action.decided_at || "");
  return Number.isFinite(when) && Date.now() - when < 3 * 60 * 1000;
}

export function ApprovalWait() {
  return (
    <p className="flex items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-200" aria-live="polite">
      <span className="relative flex size-2 shrink-0" aria-hidden>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-70" />
        <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
      </span>
      Waiting for your approval
    </p>
  );
}

/** Approve / reject cards for every AI action linked in an agent reply. */
export function ChatApprovals({
  text,
  turns,
  onAwaitingChange,
  onContinue,
}: {
  text: string;
  turns?: LiveTurn[];
  onAwaitingChange?: (awaiting: boolean) => void;
  onContinue?: (decision: ApprovalDecision) => void;
}) {
  const ticketIndex = useMemo(() => indexTicketImagesFromTurns(turns ?? []), [turns]);
  const ids = useMemo(() => approvalActionIds(text), [text]);
  const [reports, setReports] = useState<Record<string, CardReport>>({});
  const awaiting = ids.some((id) => reports[id]?.pending !== false);
  const report = useCallback((id: string, next: CardReport) => {
    if (next.pending) seenPending.add(id);
    setReports((current) => {
      const prev = current[id];
      if (
        prev &&
        prev.pending === next.pending &&
        prev.destructive === next.destructive &&
        prev.action?.status === next.action?.status &&
        prev.action?.executed_status_code === next.action?.executed_status_code &&
        prev.action?.executed_response_body === next.action?.executed_response_body
      ) {
        return current;
      }
      return { ...current, [id]: next };
    });
  }, []);

  useEffect(() => {
    onAwaitingChange?.(awaiting);
  }, [awaiting, onAwaitingChange]);

  useEffect(() => {
    const key = batchKey(ids);
    if (!onContinue || ids.length === 0 || continuedBatches.has(key)) return;
    if (ids.some((id) => reports[id] == null || reports[id]?.pending)) return;
    if (!ids.some((id) => seenPending.has(id))) return;
    const actions = ids.flatMap((id) => {
      const action = reports[id]?.action;
      return action ? [action] : [];
    });
    const decision = sequenceDecision(actions);
    if (!decision) return;
    continuedBatches.add(key);
    onContinue(decision);
  }, [ids, onContinue, reports]);

  if (ids.length === 0) return null;
  if (ids.length === 1) {
    return (
      <ChatApprovalCard actionId={ids[0]!} ticketIndex={ticketIndex} onReport={report} />
    );
  }
  return (
    <ChatApprovalStack ids={ids} reports={reports} ticketIndex={ticketIndex} report={report} />
  );
}

function ChatApprovalStack({
  ids,
  reports,
  ticketIndex,
  report,
}: {
  ids: string[];
  reports: Record<string, CardReport>;
  ticketIndex: ReadonlyMap<string, AgentImage>;
  report: (id: string, report: CardReport) => void;
}) {
  const user = useSession();
  const approveAll = useApproveAiAction();
  const rejectAll = useRejectAiAction();
  const [index, setIndex] = useState(0);
  const [batchError, setBatchError] = useState("");
  const [batchBusy, setBatchBusy] = useState(false);

  const pendingCount = ids.filter((id) => reports[id]?.pending).length;
  const loadingCount = ids.filter((id) => reports[id] == null).length;
  const destructivePending = ids.some((id) => reports[id]?.pending && reports[id]?.destructive);

  const clampedIndex = Math.min(index, ids.length - 1);

  function advanceAfterDecide(from: number) {
    setIndex((current) => {
      const start = from >= current ? from + 1 : 0;
      for (let i = start; i < ids.length; i++) if (reports[ids[i]!]?.pending) return i;
      for (let i = 0; i < from; i++) if (reports[ids[i]!]?.pending) return i;
      return Math.min(from, ids.length - 1);
    });
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest("textarea, input"))) return;
      event.preventDefault();
      setIndex((current) => {
        if (event.key === "ArrowLeft") return Math.max(0, current - 1);
        return Math.min(ids.length - 1, current + 1);
      });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ids.length]);

  async function handleApproveAll() {
    setBatchError("");
    setBatchBusy(true);
    try {
      for (const id of ids) {
        if (!reports[id]?.pending) continue;
        // oxlint-disable-next-line no-await-in-loop
        await approveAll.mutateAsync({ id });
      }
    } catch (err) {
      setBatchError(mutationMessage(err));
    } finally {
      setBatchBusy(false);
    }
  }

  async function handleRejectAll() {
    setBatchError("");
    setBatchBusy(true);
    try {
      for (const id of ids) {
        if (!reports[id]?.pending) continue;
        // oxlint-disable-next-line no-await-in-loop
        await rejectAll.mutateAsync({ id });
      }
    } catch (err) {
      setBatchError(mutationMessage(err));
    } finally {
      setBatchBusy(false);
    }
  }

  const canBatchAct =
    Boolean(user) && pendingCount > 0 && loadingCount === 0 && !batchBusy;
  const batchSpinner = batchBusy || approveAll.isPending || rejectAll.isPending;

  const stackDepth = Math.min(ids.length - 1, 2);
  const progress = ((clampedIndex + 1) / ids.length) * 100;

  return (
    <div
      className="overflow-hidden rounded-2xl border border-foreground/12 bg-card shadow-lg"
      role="region"
      aria-label={`${ids.length} approvals to review`}
    >
      <header className="flex flex-col gap-2 border-b border-foreground/10 bg-amber-500/8 px-4 py-3 dark:bg-amber-500/10">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            <span className="relative flex size-2 shrink-0" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
            </span>
            Review approvals
          </p>
          <div className="flex items-center gap-1">
            <span className="tabular-nums text-xs text-muted-foreground">
              {clampedIndex + 1} / {ids.length}
              {pendingCount > 0 ? ` · ${pendingCount} pending` : ""}
            </span>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              className="rounded-full"
              aria-label="Previous approval"
              disabled={clampedIndex === 0 || batchBusy}
              onClick={() => setIndex((current) => Math.max(0, current - 1))}
            >
              <ChevronLeft />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              className="rounded-full"
              aria-label="Next approval"
              disabled={clampedIndex >= ids.length - 1 || batchBusy}
              onClick={() => setIndex((current) => Math.min(ids.length - 1, current + 1))}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
        <div
          className="h-1 overflow-hidden rounded-full bg-foreground/10"
          role="progressbar"
          aria-valuenow={clampedIndex + 1}
          aria-valuemin={1}
          aria-valuemax={ids.length}
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </header>

      <div className="relative px-4 pb-2 pt-4">
        {stackDepth > 0 ? (
          <>
            {stackDepth >= 2 ? (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-8 top-6 h-[calc(100%-2rem)] rounded-xl border border-foreground/10 bg-muted/50 shadow-sm"
              />
            ) : null}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-5 top-4 h-[calc(100%-1.5rem)] rounded-xl border border-foreground/12 bg-muted/70 shadow-md"
            />
          </>
        ) : null}

        <div className="relative z-10">
          {ids.map((id, cardIndex) =>
            cardIndex === clampedIndex ? (
              <ChatApprovalCard
                key={id}
                actionId={id}
                layout="stack"
                ticketIndex={ticketIndex}
                onReport={report}
                onDecided={() => advanceAfterDecide(cardIndex)}
              />
            ) : (
              <ChatApprovalPrefetch
                key={id}
                actionId={id}
                staggerIndex={cardIndex}
                focusIndex={clampedIndex}
                onReport={report}
              />
            ),
          )}
        </div>
      </div>

      <footer className="flex flex-col gap-2 border-t border-foreground/10 bg-muted/30 px-4 py-3">
        <div className="flex flex-wrap items-stretch gap-2 sm:flex-nowrap">
          <Button
            type="button"
            size="sm"
            variant={destructivePending ? "destructive" : "default"}
            className="min-h-9 flex-1 rounded-xl sm:flex-[1.2]"
            disabled={!canBatchAct}
            onClick={() => void handleApproveAll()}
          >
            {batchSpinner ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
            Approve all{pendingCount > 0 ? ` (${pendingCount})` : ""}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-9 flex-1 rounded-xl"
            disabled={!canBatchAct}
            onClick={() => void handleRejectAll()}
          >
            {batchSpinner ? <Loader2 className="animate-spin" /> : <XCircle />}
            Reject all{pendingCount > 0 ? ` (${pendingCount})` : ""}
          </Button>
        </div>
        <p className="text-center text-[11px] text-muted-foreground sm:text-left">
          Swipe through with arrows, or approve the whole batch in order.
        </p>
        {batchError ? <p className="text-center text-xs text-destructive sm:text-left">{batchError}</p> : null}
      </footer>
    </div>
  );
}

/** Loads action metadata for batch controls without mounting the full approval card UI. */
function ChatApprovalPrefetch({
  actionId,
  staggerIndex,
  focusIndex,
  onReport,
}: {
  actionId: string;
  staggerIndex: number;
  focusIndex: number;
  onReport: (id: string, report: CardReport) => void;
}) {
  const distance = Math.abs(staggerIndex - focusIndex);
  const [enabled, setEnabled] = useState(distance <= 1);
  useEffect(() => {
    if (distance <= 1) {
      setEnabled(true);
      return;
    }
    if (enabled) return;
    const delay = Math.min(4_000, 80 + staggerIndex * 60);
    const timer = window.setTimeout(() => setEnabled(true), delay);
    return () => window.clearTimeout(timer);
  }, [distance, enabled, staggerIndex]);
  useChatApprovalReport(actionId, onReport, enabled);
  return null;
}

function useChatApprovalReport(
  actionId: string,
  onReport: (id: string, report: CardReport) => void,
  queryEnabled: boolean,
) {
  const query = useAiAction(actionId, { enabled: queryEnabled });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const action = query.data;
  const currentStatus = action ? effectiveActionStatus(action, nowMs) : null;
  const pending = currentStatus === "PENDING" || currentStatus === "EXECUTING";

  useEffect(() => {
    if (!queryEnabled || query.isPending) return;
    if (action && (pending || recentFailure(action))) seenPending.add(action.id);
    onReport(actionId, {
      pending,
      destructive: action?.destructive,
      action: action
        ? {
            id: action.id,
            summary: action.summary,
            status: currentStatus ?? action.status,
            executed_status_code: action.executed_status_code,
            executed_response_body: action.executed_response_body,
          }
        : null,
    });
  }, [action, actionId, currentStatus, onReport, pending, query.isPending, queryEnabled]);
  useEffect(() => {
    if (!pending) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pending]);

  return { query, action, nowMs, currentStatus, pending };
}

function ChatApprovalCard({
  actionId,
  step,
  steps,
  layout = "card",
  ticketIndex,
  onReport,
  onDecided,
}: {
  actionId: string;
  step?: number;
  steps?: number;
  layout?: "card" | "stack";
  ticketIndex?: ReadonlyMap<string, AgentImage>;
  onReport: (id: string, report: CardReport) => void;
  onDecided?: () => void;
}) {
  const stacked = layout === "stack";
  const user = useSession();
  const { query, action, nowMs } = useChatApprovalReport(actionId, onReport, true);
  const approve = useApproveAiAction();
  const reject = useRejectAiAction();
  const [error, setError] = useState("");

  if (query.isPending) {
    return (
      <div
        className={cn(
          "h-32 animate-pulse border border-foreground/10 bg-foreground/5",
          stacked ? "rounded-xl" : "rounded-2xl",
        )}
        aria-hidden
      />
    );
  }

  if (query.error || !action) {
    const missing = query.error instanceof ApiError && query.error.failure === "not-found";
    return (
      <p className="rounded-2xl border border-foreground/10 px-3.5 py-3 text-sm text-muted-foreground">
        {missing
          ? "This approval is no longer available."
          : "Could not load the approval. Open AI actions and try again."}
      </p>
    );
  }

  const status = effectiveActionStatus(action, nowMs);
  const isProposer = user?.id === action.proposer_user_id;
  const canApprove = status === "PENDING" && isProposer;
  const canReject = status === "PENDING" && !!user && (isProposer || canSeeAllAiActions(user));
  const busy = approve.isPending || reject.isPending;
  const countdown = status === "PENDING" ? formatCountdown(action.expires_at, nowMs) : "";
  const hasBody = action.request_body !== undefined && action.request_body !== null;
  const decided = status !== "PENDING";
  const isTransport = /transport/.test(action.tool_name);
  const ticketFilename =
    isTransport && hasBody ? ticketImageNameFromTransportBody(action.request_body) : null;
  const ticketId = isTransport && hasBody ? ticketIdFromTransportBody(action.request_body) : null;
  const ticketImage =
    ticketFilename && ticketIndex ? resolveTicketImage(ticketFilename, ticketIndex) : null;
  const showTicket = Boolean(ticketFilename || ticketId);
  const ticketNotes =
    hasBody && action.request_body && typeof action.request_body === "object"
      ? (action.request_body as { notes?: unknown }).notes
      : null;

  async function handleApprove() {
    setError("");
    try {
      await approve.mutateAsync({ id: actionId });
      onDecided?.();
    } catch (err) {
      setError(mutationMessage(err));
      if (err instanceof ApiError && err.status === 409) void query.refetch();
    }
  }

  async function handleReject() {
    setError("");
    try {
      await reject.mutateAsync({ id: actionId });
      onDecided?.();
    } catch (err) {
      setError(mutationMessage(err));
      if (err instanceof ApiError && err.status === 409) void query.refetch();
    }
  }

  return (
    <section
      id={`ai-action-${action.id}`}
      aria-label={action.summary}
      className={cn(
        "flex flex-col gap-3 border px-4 py-3.5 shadow-sm",
        stacked ? "rounded-xl bg-background" : "rounded-2xl",
        stacked
          ? action.destructive && status === "PENDING"
            ? "border-destructive/30"
            : "border-foreground/12"
          : action.destructive && status === "PENDING"
            ? "border-destructive/40 bg-destructive/8"
            : decided
              ? "border-foreground/10 bg-foreground/4"
              : "border-amber-500/35 bg-amber-500/8",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {step && steps && !stacked ? (
            <p className="mb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Step {step} of {steps}
            </p>
          ) : null}
          <p className={cn("font-semibold text-foreground", stacked ? "text-[15px] leading-snug" : "text-sm")}>
            {action.summary}
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {formatToolLabel(action.tool_name)}
            <span className="mx-1.5 text-foreground/20">·</span>
            <span className="font-mono text-[11px]">
              {action.http_method} {action.request_path}
            </span>
          </p>
        </div>
        <StatusPill status={status} countdown={countdown} />
      </div>

      {action.destructive && status === "PENDING" ? (
        <p className="flex items-start gap-2 text-xs text-destructive">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
          Destructive write. Approving runs it immediately under your account.
        </p>
      ) : null}

      {hasBody && status === "PENDING" ? (
        <div
          className={cn(
            stacked && showTicket ? "grid gap-3 sm:grid-cols-[minmax(0,9.5rem)_1fr] sm:items-start" : "",
          )}
        >
          {showTicket ? (
            <TicketNotesPreview notes={ticketNotes} image={ticketImage} compact={stacked} />
          ) : null}
          <div className={cn(stacked && "rounded-lg border border-foreground/8 bg-muted/25 px-3 py-2.5")}>
            <ActionFacts
              compact={stacked}
              toolName={action.tool_name}
              body={action.request_body}
              query={action.request_query}
            />
          </div>
        </div>
      ) : null}

      {status === "PENDING" ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={action.destructive ? "destructive" : "default"}
              className="rounded-full"
              disabled={!canApprove || busy}
              onClick={() => void handleApprove()}
            >
              {approve.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
              Approve & execute
            </Button>
            {canReject ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full"
                disabled={busy}
                onClick={() => void handleReject()}
              >
                {reject.isPending ? <Loader2 className="animate-spin" /> : <XCircle />}
                Reject
              </Button>
            ) : null}
          </div>
          <Link
            to="/ai-actions/$actionId"
            params={{ actionId: action.id }}
            className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:shrink-0"
          >
            Full review
          </Link>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {aiActionStatusLabel(status)}
          {action.executed_status_code ? ` · HTTP ${action.executed_status_code}` : ""}.{" "}
          {status === "EXECUTED"
            ? "The write has run."
            : status === "FAILED"
              ? "The desk did not accept the write."
              : "Nothing was executed."}
        </p>
      )}

      {status === "PENDING" && !isProposer ? (
        <p className="text-xs text-muted-foreground">Only the person who proposed this can approve it.</p>
      ) : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </section>
  );
}

function StatusPill({ status, countdown }: { status: AiActionStatus; countdown: string }) {
  const pending = status === "PENDING";
  return (
    <span
      className={cn(
        "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        pending
          ? "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-200"
          : status === "EXECUTED"
            ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
            : status === "FAILED"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-foreground/15 text-muted-foreground",
      )}
    >
      {pending && countdown && countdown !== "Expired" ? `Expires ${countdown}` : aiActionStatusLabel(status)}
    </span>
  );
}

function mutationMessage(err: unknown) {
  if (err instanceof ApiError) {
    if (err.status === 409) return err.serverMessage || "Already decided, or the 15-minute window expired.";
    if (err.status === 403) return err.serverMessage || "Only the person who proposed this can approve it.";
    return err.message;
  }
  return "Something went wrong. Try again.";
}
