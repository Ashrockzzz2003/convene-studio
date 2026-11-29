import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { cn } from "cn";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { TicketNotesPreview } from "@/components/agent/approval-ticket-preview";
import { ActionFacts } from "@/components/ai-actions/action-facts";
import { AgentWindow } from "@/components/agent/agent-window";
import { StatusRail, StickyActions, type Tone, toneSurface, toneText } from "@/components/desk/kit";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { canSeeAiActions, canSeeAllAiActions, canUseAgent } from "@/lib/access";
import {
  useAiAction,
  useApproveAiAction,
  useCancelAiAction,
  useRejectAiAction,
} from "@/lib/ai-actions/queries";
import {
  type AiActionStatus,
  aiActionStatusLabel,
  type ApproveAiActionResult,
  classifyContextLink,
  effectiveActionStatus,
  formatCountdown,
  formatJsonBlock,
  formatToolLabel,
  parseResponseBody,
} from "@/lib/ai-actions/types";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { useDocumentTitle } from "@/lib/use-document-title";

export const Route = createFileRoute("/_authenticated/ai-actions/$actionId")({
  beforeLoad: ({ context }) => {
    if (!canUseAgent(context.user) || !canSeeAiActions(context.user)) {
      throw redirect({ to: "/home", replace: true });
    }
  },
  component: AiActionDetailPage,
});

function AiActionDetailPage() {
  const { actionId } = Route.useParams();
  const user = useSession();
  const query = useAiAction(actionId);
  const approve = useApproveAiAction();
  const reject = useRejectAiAction();
  const cancel = useCancelAiAction();

  const [note, setNote] = useState("");
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [liveResult, setLiveResult] = useState<ApproveAiActionResult | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const action = liveResult?.action.id === actionId ? liveResult.action : query.data;
  useDocumentTitle(action ? action.summary.slice(0, 60) : "AI action");

  const isRawPending = action?.status === "PENDING";
  useEffect(() => {
    if (!isRawPending) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isRawPending]);

  if (!user) return null;

  if (query.isPending) {
    return (
      <AgentWindow>
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-6 pb-12 sm:px-6">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-44 rounded-3xl" />
          <Skeleton className="h-56 rounded-3xl" />
        </div>
      </AgentWindow>
    );
  }

  if (query.error || !action) {
    const notFound = query.error instanceof ApiError && query.error.failure === "not-found";
    return (
      <AgentWindow>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-6 pb-12 sm:px-6">
        <Link
          to="/ai-actions"
          className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          AI actions
        </Link>
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlert />
            </EmptyMedia>
            <EmptyTitle>{notFound ? "AI action not found" : "Could not load AI action"}</EmptyTitle>
            <EmptyDescription>
              {notFound
                ? "This approval link does not exist or belongs to another staff member."
                : query.error instanceof Error
                  ? query.error.message
                  : "Try refreshing in a moment."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
      </AgentWindow>
    );
  }

  const status = effectiveActionStatus(action, nowMs);
  const tone = statusTone(status);
  const isProposer = user.id === action.proposer_user_id;
  const canAdminReject = canSeeAllAiActions(user);
  const actionable = status === "PENDING";
  const canApprove = actionable && isProposer;
  const canReject = actionable && (isProposer || canAdminReject);
  const canCancel = actionable && isProposer;
  const busy = approve.isPending || reject.isPending || cancel.isPending;

  const countdown = actionable ? formatCountdown(action.expires_at, nowMs) : null;
  const contextLink = classifyContextLink(action.context_link);
  const hasQuery = Object.keys(action.request_query ?? {}).length > 0;
  const hasBody = action.request_body !== undefined && action.request_body !== null;
  const formattedBody = hasBody ? formatJsonBlock(action.request_body) : "";
  const formattedQuery = hasQuery ? formatJsonBlock(action.request_query) : "";

  const downstreamStatus = liveResult?.downstream_status ?? action.executed_status_code ?? null;
  const storedResponse = parseResponseBody(action.executed_response_body);
  const downstreamBody =
    liveResult?.downstream_body !== undefined
      ? liveResult.downstream_body
      : storedResponse?.parsed;

  const proposerLabel = action.proposer_name || action.proposer_email || "Unknown staff";
  const deciderLabel = action.decided_by_name || action.decided_by_email;

  async function handleApprove() {
    try {
      const result = await approve.mutateAsync({ id: actionId, note });
      setLiveResult(result);
      if (result.action.status === "EXECUTED") {
        toast.success("Action approved and executed.");
      } else {
        toast.error(
          `Action ran but returned HTTP ${result.downstream_status ?? result.action.executed_status_code ?? "error"}.`,
        );
      }
    } catch (err) {
      handleMutationError(err);
    }
  }

  async function handleReject() {
    try {
      const updated = await reject.mutateAsync({ id: actionId, note });
      setLiveResult({ action: updated });
      toast.success("Action rejected — nothing was executed.");
    } catch (err) {
      handleMutationError(err);
    }
  }

  async function handleCancel() {
    try {
      const updated = await cancel.mutateAsync(actionId);
      setLiveResult({ action: updated });
      toast.success("Action cancelled.");
    } catch (err) {
      handleMutationError(err);
    }
  }

  function handleMutationError(err: unknown) {
    if (err instanceof ApiError) {
      if (err.status === 409) {
        toast.error(err.serverMessage || "This action was already decided or has expired.");
        void query.refetch();
        return;
      }
      if (err.status === 403) {
        toast.error(err.serverMessage || "Only the staff member who proposed this action can approve it.");
        return;
      }
      toast.error(err.message);
      return;
    }
    toast.error("Something went wrong. Please try again.");
  }

  return (
    <AgentWindow>
    <div className="relative min-h-full">
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-5 pb-10 sm:px-6 lg:pt-7">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/ai-actions"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            AI actions
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => void query.refetch()}
            aria-label="Refresh"
          >
            <RefreshCw className={cn("size-4", query.isFetching && "animate-spin")} />
          </Button>
        </div>

        {action.destructive ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3.5 text-destructive"
          >
            <ShieldAlert className="mt-0.5 size-5 shrink-0" />
            <div className="flex flex-col gap-0.5 text-sm">
              <p className="font-semibold">Destructive action</p>
              <p className="text-destructive/90">
                This write modifies or reverses an operational state ({action.tool_name}). Review the target endpoint and payload carefully before approving.
              </p>
            </div>
          </div>
        ) : null}

        <section
          className={cn(
            "relative overflow-hidden rounded-3xl border p-5 pl-6 sm:p-6 sm:pl-7",
            toneSurface[tone],
          )}
        >
          <StatusRail tone={tone} className="inset-y-5" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border border-current/20 bg-background/70 px-3 py-1 text-xs font-semibold",
                toneText[tone],
              )}
            >
              {status === "EXECUTED" ? (
                <CheckCircle2 className="size-3.5" />
              ) : status === "FAILED" ? (
                <XCircle className="size-3.5" />
              ) : status === "PENDING" ? (
                <ShieldCheck className="size-3.5" />
              ) : null}
              {aiActionStatusLabel(status)}
            </span>

            {countdown ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700 tabular-nums dark:text-amber-300">
                <Clock className="size-3.5" />
                Expires in {countdown}
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">
                Proposed {formatDateTime(action.created_at)}
              </span>
            )}
          </div>

          <h1 className="mt-3 font-heading text-2xl leading-tight tracking-tight sm:text-3xl">
            {action.summary}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg border border-foreground/10 bg-background/60 px-2.5 py-1 font-medium">
              {formatToolLabel(action.tool_name)}
            </span>
          </div>

          <dl className="mt-4 grid gap-3 border-t border-foreground/10 pt-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Proposed by</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {proposerLabel}
                {isProposer ? (
                  <span className="ml-1.5 rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-semibold text-primary">
                    You
                  </span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                {actionable ? "Approval window ends" : "Proposed at"}
              </dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {formatDateTime(actionable ? action.expires_at : action.created_at)}
              </dd>
            </div>
          </dl>

          {contextLink ? (
            <div className="mt-4 border-t border-foreground/10 pt-4">
              {contextLink.kind === "internal" ? (
                <Link
                  to={contextLink.href as "/agent"}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "gap-2 rounded-full bg-background/70",
                  )}
                >
                  <MessageSquare className="size-3.5" />
                  Open conversation context
                </Link>
              ) : (
                <a
                  href={contextLink.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "gap-2 rounded-full bg-background/70",
                  )}
                >
                  <MessageSquare className="size-3.5" />
                  Conversation context
                  <ExternalLink className="size-3.5" />
                </a>
              )}
            </div>
          ) : null}
        </section>

        <section className="flex flex-col gap-3 rounded-3xl border bg-card p-5">
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            What will change
          </h2>
          {/transport/.test(action.tool_name) && hasBody && action.request_body && typeof action.request_body === "object" ? (
            <TicketNotesPreview notes={(action.request_body as { notes?: unknown }).notes} />
          ) : null}
          <ActionFacts toolName={action.tool_name} body={action.request_body} query={action.request_query} />
          {!hasBody && !hasQuery ? (
            <p className="text-sm text-muted-foreground">No details on this request.</p>
          ) : null}
          {hasBody || hasQuery ? (
            <details className="group border-t border-foreground/10 pt-3">
              <summary className="cursor-pointer text-xs text-muted-foreground">Technical details</summary>
              <div className="mt-3 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <code className="text-[11px] text-muted-foreground">
                    {action.http_method} {action.request_path}
                  </code>
                  {hasBody ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1.5 text-xs text-muted-foreground"
                      onClick={() => {
                        void navigator.clipboard?.writeText(formattedBody).then(() => {
                          setCopiedPayload(true);
                          window.setTimeout(() => setCopiedPayload(false), 1600);
                        });
                      }}
                    >
                      {copiedPayload ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                      {copiedPayload ? "Copied" : "Copy JSON"}
                    </Button>
                  ) : null}
                </div>
                {hasQuery ? (
                  <pre className="overflow-x-auto rounded-2xl border bg-muted/40 p-3.5 font-mono text-xs leading-relaxed">
                    {formattedQuery}
                  </pre>
                ) : null}
                {hasBody ? (
                  <pre className="overflow-x-auto rounded-2xl border bg-muted/40 p-3.5 font-mono text-xs leading-relaxed">
                    {formattedBody}
                  </pre>
                ) : null}
                {action.body_sha256 ? (
                  <p className="truncate font-mono text-[11px] text-muted-foreground/80">
                    SHA-256: {action.body_sha256}
                  </p>
                ) : null}
              </div>
            </details>
          ) : null}
        </section>

        {actionable ? (
          <section className="flex flex-col gap-2.5 rounded-3xl border bg-card p-5">
            <label htmlFor="decision-note" className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Decision note (optional)
            </label>
            <Textarea
              id="decision-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Add an optional audit note (e.g. verified hall name and timing, or reason for rejecting)…"
              rows={2}
              disabled={busy}
              className="resize-none rounded-2xl"
            />
            {!isProposer ? (
              <p className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle className="size-3.5 shrink-0" />
                Only {proposerLabel} can approve and execute this action under their own permissions.
                {canAdminReject ? " As an admin, you can still reject it." : ""}
              </p>
            ) : null}
          </section>
        ) : (
          <section
            className={cn(
              "flex flex-col gap-3 rounded-3xl border p-5",
              status === "EXECUTED"
                ? "border-emerald-500/30 bg-emerald-500/[0.06]"
                : status === "FAILED"
                  ? "border-destructive/35 bg-destructive/[0.06]"
                  : "bg-card",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {status === "EXECUTED" || status === "FAILED" ? "Execution outcome" : "Decision details"}
              </h2>
              {downstreamStatus != null ? (
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums",
                    downstreamStatus >= 200 && downstreamStatus < 300
                      ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "border-destructive/35 bg-destructive/12 text-destructive",
                  )}
                >
                  Downstream HTTP {downstreamStatus}
                </span>
              ) : null}
            </div>

            <dl className="grid gap-3 text-xs sm:grid-cols-2">
              {deciderLabel ? (
                <div>
                  <dt className="text-muted-foreground">Decided by</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{deciderLabel}</dd>
                </div>
              ) : null}
              {action.executed_at || action.decided_at ? (
                <div>
                  <dt className="text-muted-foreground">
                    {action.executed_at ? "Executed at" : "Decided at"}
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {formatDateTime((action.executed_at || action.decided_at)!)}
                  </dd>
                </div>
              ) : null}
            </dl>

            {action.decision_note ? (
              <div className="rounded-2xl border border-foreground/10 bg-background/60 px-3.5 py-2.5 text-sm">
                <span className="text-xs font-medium text-muted-foreground">Note: </span>
                {action.decision_note}
              </div>
            ) : null}

            {downstreamBody !== undefined ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-medium text-muted-foreground">Downstream response</p>
                <pre className="overflow-x-auto rounded-2xl border bg-background/70 p-3.5 font-mono text-xs leading-relaxed">
                  {formatJsonBlock(downstreamBody)}
                </pre>
              </div>
            ) : status === "EXPIRED" ? (
              <p className="text-sm text-muted-foreground">
                The 15-minute approval window passed before a decision was made. Nothing was executed — ask the AI to propose the action again if still needed.
              </p>
            ) : null}
          </section>
        )}

        {actionable ? (
          <StickyActions>
            <Button
              type="button"
              variant={action.destructive ? "destructive" : "default"}
              disabled={!canApprove || busy}
              onClick={() => void handleApprove()}
              className="gap-2 rounded-full"
            >
              {approve.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : action.destructive ? (
                <ShieldAlert className="size-4" />
              ) : (
                <ShieldCheck className="size-4" />
              )}
              Approve & Execute
            </Button>

            {canReject ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void handleReject()}
                className="gap-2 rounded-full"
              >
                {reject.isPending ? <Loader2 className="size-4 animate-spin" /> : <XCircle className="size-4" />}
                Reject
              </Button>
            ) : null}

            {canCancel ? (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => void handleCancel()}
                className="ml-auto rounded-full text-muted-foreground"
              >
                Cancel
              </Button>
            ) : null}
          </StickyActions>
        ) : null}
      </div>
    </div>
    </AgentWindow>
  );
}

function statusTone(status: AiActionStatus): Tone {
  switch (status) {
    case "PENDING":
      return "attention";
    case "EXECUTING":
      return "info";
    case "EXECUTED":
      return "success";
    case "FAILED":
      return "danger";
    case "REJECTED":
    case "EXPIRED":
    case "CANCELLED":
      return "muted";
  }
}
