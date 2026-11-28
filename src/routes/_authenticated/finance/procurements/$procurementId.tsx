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
import { useEffect, useState } from "react";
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
  ClearAmountDialog,
  DispatchAmountDialog,
  RejectDialog,
  UploadBillDialog,
} from "@/components/finance/action-dialogs";
import {
  Amount,
  ReviewPipeline,
  settlementPresentation,
  workflowTone,
} from "@/components/finance/bits";
import { EditProcurementDialog } from "@/components/finance/edit-procurement-dialog";
import { SpendBillsCarousel } from "@/components/finance/spend-bills-carousel";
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
import { Textarea } from "@/components/ui/textarea";
import {
  canActOnFinanceReview,
  canBillWrite,
  canDispatchProcurement,
  canEditProcurement,
  canProcurementComment,
  canProcurementWrite,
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
  useAddComment,
  useApproveProcurement,
  useCancelProcurement,
  useProcurement,
  useSubmitProcurement,
} from "@/lib/finance/queries";
import {
  approvalSteps,
  buildActivityFeed,
  currentStep,
  financeFailureMessage,
  statusLabel,
  verticalLabel,
} from "@/lib/finance/sections";
import type { Procurement } from "@/lib/finance/types";
import { canAttachBill, canCancelProcurement } from "@/lib/finance/types";
import { placeSearch } from "@/lib/hub-nav";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

const searchSchema = z.object({
  venueId: z.string().optional().catch(undefined),
  eventId: z.string().optional().catch(undefined),
  /** Open the upload-bill dialog once (from bill detail “Add another”). */
  addBill: z
    .union([z.literal(true), z.literal("true")])
    .optional()
    .catch(undefined)
    .transform((v) => (v === true || v === "true" ? true : undefined)),
});

export const Route = createFileRoute("/_authenticated/finance/procurements/$procurementId")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsFinance(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: ProcurementDetailPage,
});

function ProcurementDetailPage() {
  const { procurementId } = Route.useParams();
  const search = Route.useSearch();
  const user = useSession();
  const query = useProcurement(procurementId);
  useDocumentTitle(query.data?.title ?? "Spend");

  if (!user) return null;

  // Only preserve Hub place filters from the URL — never invent them from the
  // spend's own venue/event (that would trap Back into a scoped list).
  const place = placeSearch({
    venueId: search.venueId,
    eventId: search.eventId,
  });

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="finance" />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
        <nav className="flex items-center gap-1 text-sm text-muted-foreground">
          <Link
            to="/finance"
            search={place}
            className="inline-flex items-center gap-1.5 hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Finance
          </Link>
        </nav>

        {query.isPending ? (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-40 rounded-3xl" />
            <Skeleton className="h-24 rounded-3xl" />
          </div>
        ) : query.error || !query.data ? (
          <DetailError error={query.error} onRetry={() => query.refetch()} place={place} />
        ) : (
          <DetailView
            user={user}
            item={query.data}
            refreshing={query.isFetching}
            onRefresh={() => query.refetch()}
            place={place}
            openAddBill={search.addBill === true}
          />
        )}
      </div>
    </div>
  );
}

function DetailError({
  error,
  onRetry,
  place,
}: {
  error: unknown;
  onRetry: () => void;
  place: { venueId?: string; eventId?: string };
}) {
  const forbidden = error instanceof ApiError && error.failure === "forbidden";
  const missing = error instanceof ApiError && error.failure === "not-found";
  return (
    <Empty className="rounded-3xl border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ShieldAlert />
        </EmptyMedia>
        <EmptyTitle>{forbidden ? "No access" : missing ? "Not found" : "Couldn't load"}</EmptyTitle>
        <EmptyDescription>
          {error instanceof ApiError ? error.message : "Try again in a moment."}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex gap-2">
        <Button
          variant="outline"
          className="rounded-full"
          render={<Link to="/finance" search={place} />}
        >
          Back
        </Button>
        {!forbidden && !missing ? (
          <Button type="button" className="rounded-full" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </EmptyContent>
    </Empty>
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

function DetailView({
  user,
  item,
  refreshing,
  onRefresh,
  place,
  openAddBill = false,
}: {
  user: User;
  item: Procurement;
  refreshing: boolean;
  onRefresh: () => void;
  place: { venueId?: string; eventId?: string };
  openAddBill?: boolean;
}) {
  const navigate = useNavigate({ from: Route.fullPath });
  const canWrite = canProcurementWrite(user);
  const canComment = canProcurementComment(user);
  const canUpload = canBillWrite(user);
  const canApprove = item.status === "IN_REVIEW" && canActOnFinanceReview(user, item.reviewers);
  const canReject = canRejectFinance(user, item);
  const approveGlobally = canApprove && (isSuper(user) || isGeneral(user));
  const canEdit = canEditProcurement(user, item);
  const [editOpen, setEditOpen] = useState(false);
  const submit = useSubmitProcurement(item.id);
  const approve = useApproveProcurement(item.id);
  const cancel = useCancelProcurement(item.id);
  const addComment = useAddComment(item.id);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [comment, setComment] = useState("");

  const [cancelOpen, setCancelOpen] = useState(false);

  useEffect(() => {
    if (!openAddBill) return;
    if (canUpload && canAttachBill(item.status)) {
      setUploadOpen(true);
    }
    void navigate({
      search: (prev) => ({ ...prev, addBill: undefined }),
      replace: true,
    });
  }, [openAddBill, canUpload, item.status, navigate]);

  const hasPrimary =
    ((item.status === "DRAFT" || item.status === "REJECTED") && canWrite) || canApprove;
  const preview = { verticalAdmin: skipsVerticalReview(user, item.vertical_org_id) };
  const waitingOn = currentStep(approvalSteps(item))?.label;
  const feed = buildActivityFeed(item);
  const poolState = settlementPresentation(item);
  const tone = poolState?.tone ?? workflowTone(item.status, canApprove);
  const label = poolState?.label ?? statusLabel(item.status);
  const amount = item.amount_cents ?? 0;
  const marked = item.dispatched_cents ?? 0;
  const canMoveMoney = item.status === "APPROVED" && amount > 0 && canDispatchProcurement(user);
  const left = Math.max(0, amount - marked);
  const canMark = canMoveMoney && item.settlement !== "dispatched" && left > 0;
  const canClear = canMoveMoney && marked > 0;

  return (
    <>
      <header
        className={cn(
          "relative overflow-hidden rounded-3xl border",
          toneSurface[tone],
          item.status === "CANCELLED" && "opacity-80",
        )}
      >
        <StatusRail tone={tone} className="inset-y-0 w-1.5 rounded-none" />
        <div className="flex flex-col gap-5 p-5 pl-6 sm:p-6 sm:pl-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex flex-col gap-1">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ToneDot tone={tone} />
                <span className={toneText[tone]}>{label}</span>
                <span aria-hidden>·</span>
                <span>{verticalLabel(item.vertical_org_id)}</span>
              </div>
              <h1 className="font-heading text-2xl tracking-tight text-balance sm:text-3xl">
                {item.title}
              </h1>
              {item.requested_by_name ? (
                <p className="text-xs text-muted-foreground">{item.requested_by_name}</p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {canEdit ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => setEditOpen(true)}
                >
                  <Pencil data-icon="inline-start" />
                  Edit
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-full"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh"
              >
                {refreshing ? <Spinner /> : <RotateCw />}
              </Button>
            </div>
          </div>

          <Amount
            cents={item.amount_cents}
            className="font-heading text-4xl tracking-tight sm:text-5xl"
          />
          {poolState ? (
            <div className="flex flex-col gap-1 text-sm text-muted-foreground">
              <p>{poolState.detail}</p>
              {poolState.coverage ? <p>{poolState.coverage}</p> : null}
            </div>
          ) : null}

          <ReviewPipeline
            item={item}
            preview={item.status === "DRAFT" && canWrite ? preview : undefined}
          />

          {item.description ? (
            <p className="text-sm text-pretty text-muted-foreground">{item.description}</p>
          ) : null}

          {item.rejection_reason ? (
            <p className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              {item.rejection_reason}
            </p>
          ) : null}
        </div>
      </header>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <SectionLabel count={item.bills.length}>Bills</SectionLabel>
          {item.bills.length > 0 && canUpload && canAttachBill(item.status) ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => setUploadOpen(true)}
            >
              <FileText data-icon="inline-start" />
              Add bill
            </Button>
          ) : null}
        </div>
        {item.bills.length === 0 ? (
          canUpload && canAttachBill(item.status) ? (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-dashed px-4 py-6 text-center transition-colors hover:border-foreground/25 hover:bg-muted/30"
            >
              <span className="flex size-10 items-center justify-center rounded-xl bg-muted">
                <FileText className="size-5 text-muted-foreground" />
              </span>
              <span className="text-sm font-medium text-foreground">Upload a bill</span>
              <span className="max-w-xs text-xs text-pretty text-muted-foreground">
                Starts as a draft, then the same desk → finance approvals as this spend.
              </span>
            </button>
          ) : (
            <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
              {item.status === "CANCELLED"
                ? "No bills — this spend was cancelled."
                : "No bills yet."}
            </p>
          )
        ) : (
          <SpendBillsCarousel bills={item.bills} place={place} from="spend" />
        )}
      </section>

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
                <li
                  key={entry.id}
                  className="relative flex items-baseline justify-between gap-3 text-sm"
                >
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
        ) : null}
        {canComment ? (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const body = comment.trim();
              if (!body) return;
              addComment.mutate(body, {
                onSuccess: () => {
                  setComment("");
                  toast.success("Posted");
                },
                onError: (error) => toast.error(financeFailureMessage(error, "Couldn't post")),
              });
            }}
          >
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={1}
              placeholder="Note…"
              className="min-h-10 flex-1 resize-none"
            />
            <Button
              type="submit"
              size="sm"
              className="shrink-0 self-end rounded-full"
              disabled={addComment.isPending || !comment.trim()}
            >
              Post
            </Button>
          </form>
        ) : null}
      </section>

      <StickyActions>
        {(item.status === "DRAFT" || item.status === "REJECTED") && canWrite ? (
          <Button
            type="button"
            className="rounded-full"
            disabled={submit.isPending}
            onClick={() =>
              submit.mutate(
                {},
                {
                  onSuccess: () => toast.success("Submitted"),
                  onError: (error) => toast.error(financeFailureMessage(error, "Couldn't submit")),
                },
              )
            }
          >
            <Send data-icon="inline-start" />
            Send to {preview.verticalAdmin ? "Finance" : verticalLabel(item.vertical_org_id)}
          </Button>
        ) : null}

        {canApprove ? (
          <Button
            type="button"
            className="rounded-full"
            disabled={approve.isPending}
            onClick={() =>
              approve.mutate(undefined, {
                onSuccess: () => toast.success(approveGlobally ? "Approved globally" : "Approved"),
                onError: (error) => toast.error(financeFailureMessage(error, "Couldn't approve")),
              })
            }
          >
            <Check data-icon="inline-start" />
            {approveGlobally ? "Approve globally" : "Approve"}
          </Button>
        ) : null}

        {canMark ? (
          <Button type="button" className="rounded-full" onClick={() => setDispatchOpen(true)}>
            <Check data-icon="inline-start" />
            Dispatch
          </Button>
        ) : null}

        {canClear ? (
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={() => setClearOpen(true)}
          >
            Clear dispatch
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

        {canWrite && canCancelProcurement(item.status) ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            disabled={cancel.isPending}
            aria-label="Cancel spend"
            onClick={() => setCancelOpen(true)}
          >
            <Trash2 />
          </Button>
        ) : null}

        {!hasPrimary && item.status === "IN_REVIEW" ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ToneDot tone="attention" pulse />
            Waiting on {waitingOn ? `${waitingOn} approval` : "review"}
          </p>
        ) : null}
      </StickyActions>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this spend?"
        description="It leaves the approval queue. This can't be undone."
        confirmLabel="Cancel spend"
        pending={cancel.isPending}
        onConfirm={() =>
          cancel.mutate(undefined, {
            onSuccess: () => {
              setCancelOpen(false);
              toast.success("Cancelled");
            },
            onError: (error) => toast.error(financeFailureMessage(error, "Couldn't cancel")),
          })
        }
      />

      <DispatchAmountDialog open={dispatchOpen} onOpenChange={setDispatchOpen} item={item} />
      <ClearAmountDialog open={clearOpen} onOpenChange={setClearOpen} item={item} />

      <RejectDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        kind="procurement"
        id={item.id}
      />
      <UploadBillDialog open={uploadOpen} onOpenChange={setUploadOpen} procurementId={item.id} />
      <EditProcurementDialog open={editOpen} onOpenChange={setEditOpen} item={item} />
    </>
  );
}
