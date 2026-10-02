import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  FileText,
  MessageSquare,
  Pencil,
  RotateCw,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { ConfirmDialog, SectionLabel, StatusRail, StickyActions, ToneDot } from "@/components/desk/kit";
import { EditBillAmountDialog, RejectDialog } from "@/components/finance/action-dialogs";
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
import {
  useApproveBill,
  useBill,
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
import { canEditBillAmount, type Bill } from "@/lib/finance/types";
import { placeSearch } from "@/lib/hub-nav";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

const searchSchema = z.object({
  tab: z.enum(["procurements", "bills"]).optional().catch(undefined),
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
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
      <nav className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
        {billQuery.data ? (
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
            search={{ tab: search.tab ?? "bills", ...place }}
            className="inline-flex items-center gap-1.5 hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Finance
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
          parentAmount={parentQuery.data?.amount_cents}
          refreshing={billQuery.isFetching}
          onRefresh={() => billQuery.refetch()}
          place={place}
        />
      )}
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
      <p
        className={cn(
          "text-xs",
          over ? "text-destructive" : "text-muted-foreground",
        )}
      >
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

function BillView({
  user,
  bill,
  parentAmount,
  refreshing,
  onRefresh,
  place,
}: {
  user: User;
  bill: Bill;
  parentAmount?: number | null;
  refreshing: boolean;
  onRefresh: () => void;
  place: { venueId?: string; eventId?: string };
}) {
  const navigate = useNavigate();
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
  const previewable =
    bill.file_type?.startsWith("image/") || !!bill.download_url?.match(/\.(png|jpe?g|gif|webp)$/i);
  const hasPrimary =
    ((bill.status === "DRAFT" || bill.status === "REJECTED") && canWrite) || canApprove;
  const canEditAmount = canWrite && canEditBillAmount(bill.status);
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

  return (
    <>
      <header className="relative overflow-hidden rounded-3xl border bg-card">
        <StatusRail
          tone={workflowTone(bill.status, canApprove)}
          className="inset-y-0 w-1.5 rounded-none"
        />
        <div className="flex flex-col gap-5 p-5 pl-6 sm:p-6 sm:pl-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex flex-col gap-1">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ToneDot tone={workflowTone(bill.status)} />
                <span>{statusLabel(bill.status)}</span>
              </div>
              <h1 className="truncate font-heading text-2xl tracking-tight sm:text-3xl">
                {bill.file_name}
              </h1>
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

      {previewable && bill.download_url ? (
        <a
          href={bill.download_url}
          target="_blank"
          rel="noreferrer"
          className="overflow-hidden rounded-3xl border"
        >
          <img
            src={bill.download_url}
            alt={bill.file_name}
            className="max-h-96 w-full bg-muted object-contain"
          />
        </a>
      ) : bill.download_url ? (
        <a
          href={bill.download_url}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-3 rounded-2xl border px-4 py-4 hover:bg-muted/40"
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted">
            <FileText className="size-5 text-muted-foreground" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">Open file</p>
            <p className="truncate text-xs text-muted-foreground">{bill.file_name}</p>
          </div>
        </a>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed px-4 py-4 text-muted-foreground">
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted">
            <FileText className="size-5" />
          </span>
          <p className="text-sm">Preview isn&apos;t ready yet — try refresh in a moment.</p>
        </div>
      )}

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
              {bill.status === "DRAFT" ? (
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
                  search={place}
                />
              }
            >
              Upload another bill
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
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this bill?"
        description="Removes the draft receipt from this spend."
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
