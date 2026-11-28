import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { cn } from "cn";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { AgentWindow } from "@/components/agent/agent-window";
import { DeskEyebrow } from "@/components/desk/atmosphere";
import {
  SearchField,
  SectionLabel,
  StatusRail,
  type Tone,
  toneSurface,
  toneText,
} from "@/components/desk/kit";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { canSeeAiActions, canSeeAllAiActions, canUseAgent } from "@/lib/access";
import { useAiActions } from "@/lib/ai-actions/queries";
import {
  type AiAction,
  type AiActionStatus,
  aiActionStatusLabel,
  classifyContextLink,
  effectiveActionStatus,
  formatCountdown,
  formatToolLabel,
} from "@/lib/ai-actions/types";
import { useSession } from "@/lib/auth/session";
import { formatDateTime, formatRelative } from "@/lib/format";
import { useDocumentTitle } from "@/lib/use-document-title";

const searchSchema = z.object({
  tab: z.enum(["pending", "audit"]).optional().catch(undefined),
  status: z
    .enum(["all", "PENDING", "EXECUTED", "FAILED", "REJECTED", "EXPIRED", "CANCELLED"])
    .optional()
    .catch(undefined),
  scope: z.enum(["all", "mine"]).optional().catch(undefined),
  q: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/ai-actions/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!canUseAgent(context.user) || !canSeeAiActions(context.user)) {
      throw redirect({ to: "/home", replace: true });
    }
  },
  component: AiActionsPage,
});

type AuditStatusFilter = "all" | "PENDING" | "EXECUTED" | "FAILED" | "REJECTED" | "closed";

function AiActionsPage() {
  useDocumentTitle("AI actions");
  const user = useSession();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const canSeeAll = user ? canSeeAllAiActions(user) : false;
  const tab = search.tab ?? "pending";
  const scope = canSeeAll ? (search.scope ?? "all") : "mine";
  const queryText = search.q ?? "";
  const statusFilter: AuditStatusFilter =
    search.status === "EXPIRED" || search.status === "CANCELLED"
      ? "closed"
      : (search.status ?? "all");

  // Pending queue for the current user (strict HITL: only proposer can approve).
  const pendingQuery = useAiActions({ status: "PENDING", mine: true, limit: 100 }, Boolean(user));
  // Audit log (all staff for platform/general admins unless "mine" scope is selected).
  const auditQuery = useAiActions(
    { mine: scope === "mine", limit: 200 },
    Boolean(user) && tab === "audit",
  );

  // Live 1s ticker while there are pending actions visible so countdowns stay accurate.
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hasVisiblePending = useMemo(() => {
    const rows = tab === "pending" ? (pendingQuery.data ?? []) : (auditQuery.data ?? []);
    return rows.some((row) => row.status === "PENDING");
  }, [auditQuery.data, pendingQuery.data, tab]);

  useEffect(() => {
    if (!hasVisiblePending) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasVisiblePending]);

  const activePending = useMemo(() => {
    return (pendingQuery.data ?? []).filter((row) => effectiveActionStatus(row, nowMs) === "PENDING");
  }, [nowMs, pendingQuery.data]);

  const auditRows = useMemo(() => auditQuery.data ?? [], [auditQuery.data]);

  const filteredPending = useMemo(
    () => activePending.filter((row) => matchesSearch(row, queryText)),
    [activePending, queryText],
  );

  const auditCounts = useMemo(() => {
    const counts = { all: 0, PENDING: 0, EXECUTED: 0, FAILED: 0, REJECTED: 0, closed: 0 };
    for (const row of auditRows) {
      counts.all += 1;
      const st = effectiveActionStatus(row, nowMs);
      if (st === "PENDING" || st === "EXECUTING") counts.PENDING += 1;
      else if (st === "EXECUTED") counts.EXECUTED += 1;
      else if (st === "FAILED") counts.FAILED += 1;
      else if (st === "REJECTED") counts.REJECTED += 1;
      else counts.closed += 1;
    }
    return counts;
  }, [auditRows, nowMs]);

  const filteredAudit = useMemo(() => {
    return auditRows.filter((row) => {
      if (!matchesSearch(row, queryText)) return false;
      if (statusFilter === "all") return true;
      const st = effectiveActionStatus(row, nowMs);
      if (statusFilter === "PENDING") return st === "PENDING" || st === "EXECUTING";
      if (statusFilter === "closed") return st === "EXPIRED" || st === "CANCELLED";
      return st === statusFilter;
    });
  }, [auditRows, nowMs, queryText, statusFilter]);

  if (!user) return null;

  const isFetching = tab === "pending" ? pendingQuery.isFetching : auditQuery.isFetching;
  const isLoading = tab === "pending" ? pendingQuery.isPending : auditQuery.isPending;
  const error = tab === "pending" ? pendingQuery.error : auditQuery.error;

  function setSearch(patch: Partial<z.infer<typeof searchSchema>>) {
    void navigate({
      search: (prev) => ({ ...prev, ...patch }),
      replace: true,
    });
  }

  return (
    <AgentWindow>
    <div className="relative min-h-full">
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-6 pb-12 sm:px-6 lg:pt-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <DeskEyebrow accent="users">AI Governance</DeskEyebrow>
            <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">AI actions</h1>
            <p className="text-sm text-muted-foreground">
              Review and approve AI-proposed writes before they execute, or inspect the permanent audit log.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => {
              void pendingQuery.refetch();
              if (tab === "audit") void auditQuery.refetch();
            }}
            aria-label="Refresh AI actions"
            className="rounded-full"
          >
            <RefreshCw className={cn("size-4", isFetching && "animate-spin")} />
          </Button>
        </header>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Tabs
              value={tab}
              onValueChange={(next) => {
                if (next === "pending" || next === "audit") {
                  setSearch({ tab: next === "pending" ? undefined : next, status: undefined });
                }
              }}
            >
              <TabsList className="h-10 rounded-2xl p-1">
                <TabsTrigger value="pending" className="gap-2 rounded-xl px-3.5 text-sm">
                  Pending approvals
                  {activePending.length > 0 ? (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 tabular-nums dark:text-amber-300">
                      {activePending.length}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground tabular-nums">0</span>
                  )}
                </TabsTrigger>
                <TabsTrigger value="audit" className="gap-2 rounded-xl px-3.5 text-sm">
                  Audit log
                  {tab === "audit" && auditQuery.data ? (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {auditQuery.data.length}
                    </span>
                  ) : null}
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <SearchField
              value={queryText}
              onChange={(value) => setSearch({ q: value || undefined })}
              label="Search AI actions"
              placeholder={
                tab === "pending"
                  ? "Search pending actions by summary or tool…"
                  : "Search audit log by summary, tool, path, or staff…"
              }
              className="flex-1"
            />
          </div>

          {tab === "audit" ? (
            <div className="flex flex-wrap items-center gap-2">
              {canSeeAll ? (
                <div className="mr-1 inline-flex rounded-full border border-border/80 bg-muted/40 p-0.5 text-xs">
                  <button
                    type="button"
                    aria-pressed={scope === "all"}
                    onClick={() => setSearch({ scope: undefined })}
                    className={cn(
                      "rounded-full px-2.5 py-1 font-medium transition-colors",
                      scope === "all"
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    All staff
                  </button>
                  <button
                    type="button"
                    aria-pressed={scope === "mine"}
                    onClick={() => setSearch({ scope: "mine" })}
                    className={cn(
                      "rounded-full px-2.5 py-1 font-medium transition-colors",
                      scope === "mine"
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Mine
                  </button>
                </div>
              ) : null}

              {(
                [
                  { id: "all", label: "All", count: auditCounts.all },
                  { id: "PENDING", label: "Pending", count: auditCounts.PENDING, attention: true },
                  { id: "EXECUTED", label: "Executed", count: auditCounts.EXECUTED },
                  { id: "FAILED", label: "Failed", count: auditCounts.FAILED },
                  { id: "REJECTED", label: "Rejected", count: auditCounts.REJECTED },
                  { id: "closed", label: "Expired & cancelled", count: auditCounts.closed },
                ] as const
              )
                .filter((pill) => pill.id === "all" || pill.count > 0 || statusFilter === pill.id)
                .map((pill) => {
                  const active = statusFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setSearch({
                          status:
                            pill.id === "all"
                              ? undefined
                              : pill.id === "closed"
                                ? "EXPIRED"
                                : pill.id,
                        })
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                        active
                          ? "border-foreground bg-foreground text-background"
                          : "attention" in pill && pill.attention && pill.count > 0
                            ? "border-amber-500/35 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
                            : "border-border/80 bg-card/60 text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <span>{pill.label}</span>
                      <span className={cn("tabular-nums", active ? "opacity-75" : "opacity-65")}>
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error instanceof Error ? error.message : "Could not load AI actions."}
          </div>
        ) : isLoading ? (
          <div className="grid gap-3">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
          </div>
        ) : tab === "pending" ? (
          filteredPending.length === 0 ? (
            <Empty className="rounded-3xl border bg-card/70 py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ShieldCheck />
                </EmptyMedia>
                <EmptyTitle>
                  {queryText ? "No matching pending approvals" : "No pending AI approvals"}
                </EmptyTitle>
                <EmptyDescription>
                  {queryText
                    ? "Try a different search term or check the Audit log tab."
                    : "When an AI agent proposes a write (creating or updating venues, events, spends, posters, staff, or transport), it shows up here for your one-click approval."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <section className="flex flex-col gap-3">
              <SectionLabel tone="attention" count={filteredPending.length}>
                Waiting for your approval
              </SectionLabel>
              <div className="grid gap-3">
                {filteredPending.map((action) => (
                  <AiActionCard key={action.id} action={action} nowMs={nowMs} showProposer={false} />
                ))}
              </div>
            </section>
          )
        ) : filteredAudit.length === 0 ? (
          <Empty className="rounded-3xl border bg-card/70 py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldCheck />
              </EmptyMedia>
              <EmptyTitle>No AI actions recorded</EmptyTitle>
              <EmptyDescription>
                {queryText || statusFilter !== "all"
                  ? "No actions match the current filters."
                  : "Every AI-proposed write and its outcome is permanently logged here."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <section className="flex flex-col gap-3">
            <SectionLabel count={filteredAudit.length}>
              {scope === "all" && canSeeAll ? "All staff AI writes" : "Your AI writes"}
            </SectionLabel>
            <div className="grid gap-3">
              {filteredAudit.map((action) => (
                <AiActionCard
                  key={action.id}
                  action={action}
                  nowMs={nowMs}
                  showProposer={canSeeAll && scope === "all"}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
    </AgentWindow>
  );
}

function AiActionCard({
  action,
  nowMs,
  showProposer,
}: {
  action: AiAction;
  nowMs: number;
  showProposer: boolean;
}) {
  const status = effectiveActionStatus(action, nowMs);
  const tone = statusTone(status);
  const contextLink = classifyContextLink(action.context_link);
  const countdown = status === "PENDING" ? formatCountdown(action.expires_at, nowMs) : null;
  const proposer = action.proposer_name || action.proposer_email || "Staff";

  return (
    <Link
      to="/ai-actions/$actionId"
      params={{ actionId: action.id }}
      className={cn(
        "group relative flex flex-col gap-2.5 overflow-hidden rounded-2xl border p-4 pl-5 transition-[border-color,background-color,transform] hover:brightness-[0.98]",
        toneSurface[tone],
      )}
    >
      <StatusRail tone={tone} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border border-current/20 bg-background/60 px-2.5 py-0.5 text-xs font-medium",
              toneText[tone],
            )}
          >
            {aiActionStatusLabel(status)}
          </span>
          {action.destructive ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/12 px-2 py-0.5 text-xs font-medium text-destructive">
              <ShieldAlert className="size-3" />
              Destructive
            </span>
          ) : null}
          {action.executed_status_code != null ? (
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums",
                action.executed_status_code >= 200 && action.executed_status_code < 300
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-destructive/30 bg-destructive/10 text-destructive",
              )}
            >
              HTTP {action.executed_status_code}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
          {countdown ? (
            <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
              <Clock className="size-3.5" />
              {countdown === "Expired" ? "Expired" : `Expires in ${countdown}`}
            </span>
          ) : (
            <span title={formatDateTime(action.executed_at || action.decided_at || action.created_at)}>
              {formatRelative(action.executed_at || action.decided_at || action.created_at, nowMs)}
            </span>
          )}
        </div>
      </div>

      <p className="text-base font-medium leading-snug text-foreground group-hover:underline group-hover:decoration-muted-foreground/40 group-hover:underline-offset-4">
        {action.summary}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-foreground/80">{formatToolLabel(action.tool_name)}</span>
          <span aria-hidden>·</span>
          <code className="rounded bg-foreground/6 px-1.5 py-0.5 font-mono text-[11px]">
            {action.http_method} {action.request_path}
          </code>
          {showProposer ? (
            <>
              <span aria-hidden>·</span>
              <span>{proposer}</span>
            </>
          ) : null}
        </div>

        {contextLink ? (
          <span className="inline-flex items-center gap-1 text-primary">
            Conversation context
            <ArrowUpRight className="size-3" />
          </span>
        ) : action.destructive && status === "PENDING" ? (
          <span className="inline-flex items-center gap-1 text-destructive">
            <AlertTriangle className="size-3" />
            Review carefully
          </span>
        ) : null}
      </div>
    </Link>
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

function matchesSearch(action: AiAction, raw: string): boolean {
  const q = raw.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    action.summary,
    action.tool_name,
    formatToolLabel(action.tool_name),
    action.http_method,
    action.request_path,
    action.proposer_name,
    action.proposer_email,
    action.status,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}
