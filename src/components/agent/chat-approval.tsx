import { Link } from "@tanstack/react-router";
import { Loader2, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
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
import { cn } from "cn";

type CardReport = {
  pending: boolean;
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
  onAwaitingChange,
  onContinue,
}: {
  text: string;
  onAwaitingChange?: (awaiting: boolean) => void;
  onContinue?: (decision: ApprovalDecision) => void;
}) {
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
  return (
    <div className="flex flex-col gap-2">
      {ids.map((id, index) => (
        <ChatApprovalCard
          key={id}
          actionId={id}
          step={ids.length > 1 ? index + 1 : undefined}
          steps={ids.length > 1 ? ids.length : undefined}
          onReport={report}
        />
      ))}
    </div>
  );
}

function ChatApprovalCard({
  actionId,
  step,
  steps,
  onReport,
}: {
  actionId: string;
  step?: number;
  steps?: number;
  onReport: (id: string, report: CardReport) => void;
}) {
  const user = useSession();
  const query = useAiAction(actionId);
  const approve = useApproveAiAction();
  const reject = useRejectAiAction();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [error, setError] = useState("");

  const action = query.data;
  const currentStatus = action ? effectiveActionStatus(action, nowMs) : null;
  const pending = currentStatus === "PENDING" || currentStatus === "EXECUTING";

  useEffect(() => {
    if (query.isPending) return;
    if (action && (pending || recentFailure(action))) seenPending.add(action.id);
    onReport(actionId, {
      pending,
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
  }, [action, actionId, currentStatus, onReport, pending, query.isPending]);
  useEffect(() => {
    if (!pending) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pending]);

  if (query.isPending) {
    return (
      <div
        className="h-28 animate-pulse rounded-2xl border border-foreground/10 bg-foreground/5"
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

  async function handleApprove() {
    setError("");
    try {
      await approve.mutateAsync({ id: actionId });
    } catch (err) {
      setError(mutationMessage(err));
      if (err instanceof ApiError && err.status === 409) void query.refetch();
    }
  }

  async function handleReject() {
    setError("");
    try {
      await reject.mutateAsync({ id: actionId });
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
        "flex flex-col gap-3 rounded-2xl border px-3.5 py-3",
        action.destructive && status === "PENDING"
          ? "border-destructive/40 bg-destructive/8"
          : decided
            ? "border-foreground/10 bg-foreground/4"
            : "border-amber-500/35 bg-amber-500/8",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {step && steps ? (
            <p className="mb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              Step {step} of {steps}
            </p>
          ) : null}
          <p className="text-sm font-semibold text-foreground">{action.summary}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatToolLabel(action.tool_name)}
            <span className="mx-1.5 text-foreground/20">·</span>
            <span className="font-mono">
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
        <ActionFacts toolName={action.tool_name} body={action.request_body} query={action.request_query} />
      ) : null}

      {status === "PENDING" ? (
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
          <Link
            to="/ai-actions/$actionId"
            params={{ actionId: action.id }}
            className="ml-auto text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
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
