import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  FileText,
  History,
  MessageSquare,
  Pencil,
  RefreshCw,
  RotateCw,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { DeskAtmosphere } from "@/components/desk/atmosphere";
import {
  ConfirmDialog,
  SectionLabel,
  StatusRail,
  StickyActions,
  ToneDot,
  toneSurface,
  toneText,
} from "@/components/desk/kit";
import {
  EditBillAmountDialog,
  RejectDialog,
  ReplaceBillFileDialog,
} from "@/components/finance/action-dialogs";
import { Amount, ReviewPipeline, workflowTone } from "@/components/finance/bits";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  canActOnFinanceReview,
  canBillWrite,
  canRejectFinance,
  isGeneral,
  isSuper,
  needsFinance,
  skipsVerticalReview,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { formatRelative } from "@/lib/format";
import {
  useApproveBill,
  useBill,
  useBillVersions,
  useDeleteBill,
  useProcurement,
  useSubmitBill,
} from "@/lib/finance/queries";
import {
  approvalSteps,
  buildActivityFeed,
  currentStep,
  formatAmountCompact,
  statusLabel,
  verticalLabel,
} from "@/lib/finance/sections";
import {
  billVersionKey,
  canEditBillAmount,
  canReplaceBillFile,
  type Bill,
} from "@/lib/finance/types";
import { placeSearch } from "@/lib/hub-nav";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

const searchSchema = z.object({
  tab: z.enum(["spends", "procurements", "bills"]).optional().catch(undefined),
  /** Set when opening a bill from spend / spend bills page so Back returns there. */
  from: z.enum(["spend", "spendBills"]).optional().catch(undefined),
  /** Peek this version on open (from list version chips). */
  version: z.coerce.number().int().positive().optional().catch(undefined),
  venueId: z.string().optional().catch(undefined),
  eventId: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/finance/bills/$billId")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsFinance(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: BillDetailPage,
});

function BillDetailPage() {
  const { billId } = Route.useParams();
  const search = Route.useSearch();
  const user = useSession();
  const billQuery = useBill(billId);
  const parentQuery = useProcurement(billQuery.data?.procurement_id ?? "", !!billQuery.data);
  useDocumentTitle(billQuery.data?.file_name ?? "Bill");

  if (!user) return null;

  // Only preserve Hub place filters from the URL — never invent them from the
  // parent spend's venue/event (that would trap Back into a scoped list).
  const place = placeSearch({
    venueId: search.venueId,
    eventId: search.eventId,
  });

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="finance" />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
      <nav className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
        {search.from === "spendBills" && billQuery.data ? (
          <Link
            to="/finance/procurements/$procurementId/bills"
            params={{ procurementId: billQuery.data.procurement_id }}
            search={place}
            className="inline-flex min-w-0 items-center gap-1.5 hover:text-foreground"
          >
            <ArrowLeft className="size-4 shrink-0" />
            <span className="truncate">Bills</span>
          </Link>
        ) : search.from === "spend" && billQuery.data ? (
          <Link
            to="/finance/procurements/$procurementId"
            params={{ procurementId: billQuery.data.procurement_id }}
            search={place}
            className="inline-flex min-w-0 items-center gap-1.5 hover:text-foreground"
          >
            <ArrowLeft className="size-4 shrink-0" />
            <span className="truncate">{parentQuery.data?.title ?? "Spend"}</span>
          </Link>
        ) : (
          <Link
            to="/finance"
            search={{ tab: "bills", ...place }}
            className="inline-flex items-center gap-1.5 hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Bills
          </Link>
        )}
      </nav>

      {billQuery.isPending ? (
        <Skeleton className="h-48 rounded-3xl" />
      ) : billQuery.error || !billQuery.data ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlert />
            </EmptyMedia>
            <EmptyTitle>
              {billQuery.error instanceof ApiError && billQuery.error.failure === "not-found"
                ? "Bill not found"
                : "Couldn't load bill"}
            </EmptyTitle>
            <EmptyDescription>
              {billQuery.error instanceof ApiError
                ? billQuery.error.message
                : "Try again in a moment."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              variant="outline"
              className="rounded-full"
              render={<Link to="/finance" search={{ tab: "bills", ...place }} />}
            >
              Back
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <BillView
          user={user}
          bill={billQuery.data}
          parentTitle={parentQuery.data?.title}
          parentAmount={parentQuery.data?.amount_cents}
          refreshing={billQuery.isFetching}
          onRefresh={() => billQuery.refetch()}
          place={place}
          peekVersion={search.version}
        />
      )}
      </div>
    </div>
  );
}

function BudgetBar({ spent, budget }: { spent: number; budget: number }) {
  const ratio = budget > 0 ? Math.min(spent / budget, 1.25) : 0;
  const over = spent > budget;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full", over ? "bg-destructive" : "bg-emerald-500")}
          style={{ width: `${Math.min(ratio, 1) * 100}%` }}
        />
      </div>
      <p className={cn("text-xs", over ? "text-destructive" : "text-muted-foreground")}>
        {Math.round(ratio * 100)}% of {formatAmountCompact(budget)}
      </p>
    </div>
  );
}

const shortWhenFormat = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
function shortWhen(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : shortWhenFormat.format(date);
}

function DocumentStage({
  bill,
  isLatest,
  onBackToLatest,
}: {
  bill: Bill;
  isLatest: boolean;
  onBackToLatest: () => void;
}) {
  const previewable =
    bill.file_type?.startsWith("image/") || !!bill.download_url?.match(/\.(png|jpe?g|gif|webp)$/i);
  const version = bill.version ?? 1;
  const chip = (
    <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
      <span className="rounded-full bg-background/90 px-2.5 py-1 text-xs font-medium shadow-sm ring-1 ring-border backdrop-blur-sm">
        v{version}
        {isLatest ? " · latest" : ""}
      </span>
      {!isLatest ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-7 rounded-full px-2.5 text-xs shadow-sm"
          onClick={onBackToLatest}
        >
          Back to latest
        </Button>
      ) : null}
    </div>
  );

  if (previewable && bill.download_url) {
    return (
      <div className="relative overflow-hidden rounded-3xl border bg-muted/30 transition-opacity">
        {chip}
        <a href={bill.download_url} target="_blank" rel="noreferrer" className="block">
          <img
            src={bill.download_url}
            alt={bill.file_name}
            className="max-h-96 w-full object-contain"
          />
        </a>
      </div>
    );
  }

  if (bill.download_url) {
    return (
      <div className="relative overflow-hidden rounded-3xl border">
        {chip}
        <a
          href={bill.download_url}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-3 px-4 py-5 hover:bg-muted/40"
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted">
            <FileText className="size-5 text-muted-foreground" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">Open file</p>
            <p className="truncate text-xs text-muted-foreground">{bill.file_name}</p>
          </div>
        </a>
      </div>
    );
  }

  return (
    <div className="relative flex items-center gap-3 rounded-3xl border border-dashed px-4 py-5 text-muted-foreground">
      {chip}
      <span className="flex size-10 items-center justify-center rounded-xl bg-muted">
        <FileText className="size-5" />
      </span>
      <p className="text-sm">Preview isn&apos;t ready yet — try refresh in a moment.</p>
    </div>
  );
}

function BillView({
  user,
  bill,
  parentTitle,
  parentAmount,
  refreshing,
  onRefresh,
  place,
  peekVersion,
}: {
  user: User;
  bill: Bill;
  parentTitle?: string | null;
  parentAmount?: number | null;
  refreshing: boolean;
  onRefresh: () => void;
  place: { venueId?: string; eventId?: string };
  peekVersion?: number;
}) {
  const navigate = useNavigate({ from: Route.fullPath });
  const canWrite = canBillWrite(user);
  const canApprove = bill.status === "IN_REVIEW" && canActOnFinanceReview(user, bill.reviewers);
  const canReject = canRejectFinance(user, bill);
  const approveGlobally = canApprove && (isSuper(user) || isGeneral(user));
  const submit = useSubmitBill(bill.id);
  const approve = useApproveBill(bill.id);
  const remove = useDeleteBill(bill.id, bill.procurement_id);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editAmountOpen, setEditAmountOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [showVersions, setShowVersions] = useState(
    () => peekVersion != null && peekVersion < (bill.version ?? 1),
  );
  const [previewVersion, setPreviewVersion] = useState<number | null>(() =>
    peekVersion != null && peekVersion < (bill.version ?? 1) ? peekVersion : null,
  );

  useEffect(() => {
    if (peekVersion != null && peekVersion >= 1 && peekVersion < bill.version) {
      setPreviewVersion(peekVersion);
      setShowVersions(true);
    } else {
      setPreviewVersion(null);
    }
  }, [bill.id, bill.version, peekVersion]);

  const setPeek = (version: number | null) => {
    setPreviewVersion(version);
    if (version != null) setShowVersions(true);
    void navigate({
      search: (s) => ({
        ...s,
        version: version != null && version < bill.version ? version : undefined,
      }),
      replace: true,
    });
  };

  const versionsQuery = useBillVersions(bill.id, showVersions || previewVersion != null);
  const sortedVersions = useMemo(() => {
    const rows = versionsQuery.data ?? [];
    return rows.slice().sort((a, b) => b.version - a.version);
  }, [versionsQuery.data]);

  const viewing =
    previewVersion != null
      ? (sortedVersions.find((v) => v.version === previewVersion) ?? bill)
      : bill;
  const isLatest = viewing.version === bill.version;
  const peeking = !isLatest;
  const hasVersionHistory = bill.version > 1 || showVersions;

  const hasPrimary =
    ((bill.status === "DRAFT" || bill.status === "REJECTED") && canWrite) || canApprove;
  const canEditAmount = canWrite && canEditBillAmount(bill.status) && isLatest;
  const canReplace =
    canWrite && canReplaceBillFile(bill.status) && isLatest;
  const verticalOrgId = bill.vertical_org_id ?? null;
  const preview = {
    verticalAdmin: !!verticalOrgId && skipsVerticalReview(user, verticalOrgId),
  };
  const sendTo =
    preview.verticalAdmin || !verticalOrgId ? "Finance" : verticalLabel(verticalOrgId);
  const waitingOn = currentStep(approvalSteps(bill))?.label;
  const feed = buildActivityFeed({
    reviewers: bill.reviewers,
    comments: [],
    timeline: bill.timeline,
  });

  const headerTone = workflowTone(bill.status, canApprove);

  return (
    <>
      <header
        className={cn(
          "relative overflow-hidden rounded-3xl border",
          toneSurface[headerTone],
        )}
      >
        <StatusRail tone={headerTone} className="inset-y-0 w-1.5 rounded-none" />
        <div className="flex flex-col gap-5 p-5 pl-6 sm:p-6 sm:pl-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <ToneDot tone={headerTone} />
                <span className={toneText[headerTone]}>{statusLabel(bill.status)}</span>
                {bill.version > 1 ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>v{bill.version}</span>
                  </>
                ) : null}
              </div>
              <h1 className="truncate font-heading text-2xl tracking-tight sm:text-3xl">
                {bill.file_name}
              </h1>
              <Link
                to="/finance/procurements/$procurementId"
                params={{ procurementId: bill.procurement_id }}
                search={place}
                className="mt-0.5 inline-flex max-w-full items-center gap-0.5 text-sm text-muted-foreground hover:text-foreground"
              >
                <span className="truncate">{parentTitle?.trim() || "Linked spend"}</span>
                <ChevronRight className="size-4 shrink-0 opacity-70" aria-hidden />
              </Link>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 rounded-full"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh"
            >
              {refreshing ? <Spinner /> : <RotateCw />}
            </Button>
          </div>

          {peeking ? (
            <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
              You&apos;re viewing an older file. Actions still use the latest (v{bill.version}).
            </p>
          ) : null}

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <Amount
                cents={bill.amount_cents}
                className="font-heading text-4xl tracking-tight sm:text-5xl"
              />
              {canEditAmount ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => setEditAmountOpen(true)}
                >
                  <Pencil data-icon="inline-start" />
                  Edit amount
                </Button>
              ) : null}
            </div>
            {bill.amount_cents != null && parentAmount ? (
              <BudgetBar spent={bill.amount_cents} budget={parentAmount} />
            ) : null}
          </div>

          <ReviewPipeline
            item={bill}
            preview={
              (bill.status === "DRAFT" || bill.status === "REJECTED") && canWrite
                ? preview
                : undefined
            }
          />

          {bill.status === "DRAFT" && canWrite ? (
            <p className="text-sm text-pretty text-muted-foreground">
              Draft receipt — check the file, then send to {sendTo} for approval.
            </p>
          ) : null}

          {bill.rejection_reason ? (
            <p className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              {bill.rejection_reason}
            </p>
          ) : null}
        </div>
      </header>

      <div className="flex flex-col gap-3">
        <DocumentStage
          bill={viewing}
          isLatest={isLatest}
          onBackToLatest={() => setPeek(null)}
        />
        <div className="flex flex-wrap items-center gap-2">
          {canReplace ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => setReplaceOpen(true)}
            >
              <RefreshCw data-icon="inline-start" />
              Replace file
            </Button>
          ) : null}
          {hasVersionHistory ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={() => setShowVersions((v) => !v)}
            >
              <History data-icon="inline-start" />
              {showVersions ? "Hide versions" : "Versions"}
            </Button>
          ) : null}
        </div>
      </div>

      {showVersions ? (
        <section className="flex flex-col gap-3">
          <SectionLabel count={sortedVersions.length || undefined}>Version history</SectionLabel>
          <p className="text-sm text-muted-foreground">
            Tap an older version to preview its file.
          </p>
          {versionsQuery.isPending ? (
            <Skeleton className="h-24 rounded-2xl" />
          ) : versionsQuery.error ? (
            <p className="text-sm text-muted-foreground">Couldn&apos;t load versions.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {sortedVersions.map((version) => {
                const selected =
                  (previewVersion == null && version.version === bill.version) ||
                  previewVersion === version.version;
                const latest = version.version === bill.version;
                return (
                  <li key={billVersionKey(version)}>
                    <button
                      type="button"
                      onClick={() => setPeek(latest ? null : version.version)}
                      className={cn(
                        "flex w-full items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors",
                        selected
                          ? "border-amber-500/40 bg-amber-500/10"
                          : "hover:bg-muted/40",
                      )}
                    >
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                          <span>v{version.version}</span>
                          {latest ? (
                            <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase">
                              Latest
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 truncate text-sm text-muted-foreground">
                          {version.file_name}
                        </p>
                      </div>
                      <time
                        dateTime={version.updated_at || version.created_at}
                        className="shrink-0 text-xs text-muted-foreground"
                      >
                        {formatRelative(version.updated_at || version.created_at)}
                      </time>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <SectionLabel>Activity</SectionLabel>
        {feed.length > 0 ? (
          <ol className="relative ml-3 flex flex-col gap-3 border-l border-border/70 pl-5">
            {feed.map((entry) =>
              entry.kind === "note" ? (
                <li key={entry.id} className="relative">
                  <span className="absolute top-2.5 -left-[1.9rem] flex size-5 items-center justify-center rounded-full bg-background ring-1 ring-border">
                    {entry.body === "Approved" ||
                    entry.body === "Global approval" ||
                    entry.body === "Rejected" ||
                    entry.body === "Skipped" ||
                    entry.body === "Stage skipped (global)" ? (
                      <Check className="size-2.5 text-muted-foreground" />
                    ) : (
                      <MessageSquare className="size-2.5 text-muted-foreground" />
                    )}
                  </span>
                  <div className="rounded-2xl rounded-tl-sm bg-muted/60 px-3.5 py-2.5">
                    <p className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                      <span className="truncate font-medium text-foreground/80">
                        {entry.author}
                      </span>
                      <time dateTime={entry.at} className="shrink-0">
                        {shortWhen(entry.at)}
                      </time>
                    </p>
                    <p className="mt-1 text-sm text-pretty">{entry.body}</p>
                    {entry.detail ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">{entry.detail}</p>
                    ) : null}
                  </div>
                </li>
              ) : (
                <li key={entry.id} className="relative flex items-baseline justify-between gap-3 text-sm">
                  <span className="absolute top-1.5 -left-[1.6rem] size-2 rounded-full bg-muted-foreground/40 ring-4 ring-background" />
                  <span className="min-w-0">
                    {entry.author ? (
                      <span className="mb-0.5 block truncate text-xs font-medium text-foreground/80">
                        {entry.author}
                      </span>
                    ) : null}
                    <span className="text-muted-foreground">{entry.body}</span>
                    {entry.detail ? (
                      <span className="block text-xs text-muted-foreground/80">{entry.detail}</span>
                    ) : null}
                  </span>
                  <time dateTime={entry.at} className="shrink-0 text-xs text-muted-foreground/70">
                    {shortWhen(entry.at)}
                  </time>
                </li>
              ),
            )}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        )}
      </section>

      <StickyActions>
        {(bill.status === "DRAFT" || bill.status === "REJECTED") && canWrite ? (
          <>
            <Button
              type="button"
              className="rounded-full"
              disabled={submit.isPending}
              onClick={() =>
                submit.mutate(
                  {},
                  {
                    onSuccess: () => toast.success(`Sent to ${sendTo}`),
                    onError: () => toast.error("Couldn't send for approval"),
                  },
                )
              }
            >
              <Send data-icon="inline-start" />
              Send to {sendTo}
            </Button>
            {bill.status === "DRAFT" && isLatest ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-full"
                disabled={remove.isPending}
                aria-label="Delete bill"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 />
              </Button>
            ) : null}
          </>
        ) : null}

        {canApprove ? (
          <Button
            type="button"
            className="rounded-full"
            disabled={approve.isPending}
            onClick={() =>
              approve.mutate(undefined, {
                onSuccess: () =>
                  toast.success(approveGlobally ? "Approved globally" : "Bill approved"),
                onError: () => toast.error("Couldn't approve"),
              })
            }
          >
            <Check data-icon="inline-start" />
            {approveGlobally ? "Approve globally" : "Approve bill"}
          </Button>
        ) : null}

        {canReject ? (
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={() => setRejectOpen(true)}
          >
            <X data-icon="inline-start" />
            Reject
          </Button>
        ) : null}

        {!hasPrimary && bill.status === "IN_REVIEW" ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ToneDot tone="attention" pulse />
            Waiting on {waitingOn ? `${waitingOn} approval` : "review"}
          </p>
        ) : null}

        {canWrite && (bill.status === "APPROVED" || bill.status === "REJECTED") ? (
          <Button
            variant="ghost"
            className="rounded-full"
            render={
              <Link
                to="/finance/procurements/$procurementId"
                params={{ procurementId: bill.procurement_id }}
                search={{ ...place, addBill: true }}
              />
            }
          >
            Add another bill on this spend
          </Button>
        ) : null}
      </StickyActions>

      <RejectDialog open={rejectOpen} onOpenChange={setRejectOpen} kind="bill" id={bill.id} />
      {canEditAmount ? (
        <EditBillAmountDialog
          open={editAmountOpen}
          onOpenChange={setEditAmountOpen}
          bill={bill}
        />
      ) : null}
      {canReplace ? (
        <ReplaceBillFileDialog
          open={replaceOpen}
          onOpenChange={setReplaceOpen}
          bill={bill}
          onReplaced={() => {
            setPeek(null);
            setShowVersions(true);
          }}
        />
      ) : null}
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this bill?"
        description="Deletes this receipt and every older file version. This can’t be undone."
        confirmLabel="Delete"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(undefined, {
            onSuccess: () => {
              setDeleteOpen(false);
              toast.success("Deleted");
              void navigate({
                to: "/finance/procurements/$procurementId",
                params: { procurementId: bill.procurement_id },
              });
            },
            onError: () => toast.error("Couldn't delete"),
          })
        }
      />
    </>
  );
}
