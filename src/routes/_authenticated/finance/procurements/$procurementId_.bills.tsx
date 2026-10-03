import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, FileText, RotateCw, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { accentSurface, DeskAtmosphere } from "@/components/desk/atmosphere";
import { SectionLabel, ToneDot, toneText } from "@/components/desk/kit";
import { workflowTone } from "@/components/finance/bits";
import { UploadBillDialog } from "@/components/finance/action-dialogs";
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
import { canBillWrite, needsFinance } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { useProcurement } from "@/lib/finance/queries";
import { statusLabel } from "@/lib/finance/sections";
import { canAttachBill } from "@/lib/finance/types";
import { placeSearch } from "@/lib/hub-nav";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

const searchSchema = z.object({
  venueId: z.string().optional().catch(undefined),
  eventId: z.string().optional().catch(undefined),
  addBill: z
    .union([z.literal(true), z.literal("true")])
    .optional()
    .catch(undefined)
    .transform((v) => (v === true || v === "true" ? true : undefined)),
});

export const Route = createFileRoute(
  "/_authenticated/finance/procurements/$procurementId_/bills",
)({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsFinance(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: ProcurementBillsPage,
});

function ProcurementBillsPage() {
  const { procurementId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const user = useSession();
  const query = useProcurement(procurementId);
  const [uploadOpen, setUploadOpen] = useState(false);
  useDocumentTitle(query.data ? `${query.data.title} · Bills` : "Bills");

  const place = placeSearch({
    venueId: search.venueId,
    eventId: search.eventId,
  });

  useEffect(() => {
    if (!search.addBill || !query.data) return;
    const canUpload = !!user && canBillWrite(user) && canAttachBill(query.data.status);
    if (canUpload) setUploadOpen(true);
    void navigate({
      search: (prev) => ({ ...prev, addBill: undefined }),
      replace: true,
    });
  }, [search.addBill, query.data, user, navigate]);

  if (!user) return null;

  const canUpload = canBillWrite(user) && !!query.data && canAttachBill(query.data.status);
  const spendTone = query.data ? workflowTone(query.data.status) : "muted";

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="finance" />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
      <nav className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
        <Link
          to="/finance/procurements/$procurementId"
          params={{ procurementId }}
          search={place}
          className="inline-flex min-w-0 items-center gap-1.5 hover:text-foreground"
        >
          <ArrowLeft className="size-4 shrink-0" />
          <span className="truncate">{query.data?.title ?? "Spend"}</span>
        </Link>
      </nav>

      {query.isPending ? (
        <Skeleton className="h-48 rounded-3xl" />
      ) : query.error || !query.data ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlert />
            </EmptyMedia>
            <EmptyTitle>
              {query.error instanceof ApiError && query.error.failure === "not-found"
                ? "Spend not found"
                : "Couldn't load bills"}
            </EmptyTitle>
            <EmptyDescription>
              {query.error instanceof ApiError
                ? query.error.message
                : "Try again in a moment."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              variant="outline"
              className="rounded-full"
              render={<Link to="/finance" search={place} />}
            >
              Back
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <header
            className={cn(
              "flex items-start justify-between gap-3 rounded-3xl border px-5 py-4 sm:px-6",
              accentSurface("finance"),
            )}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ToneDot tone={spendTone} />
                <span className={toneText[spendTone]}>
                  {statusLabel(query.data.status)}
                </span>
                <span aria-hidden>·</span>
                <span>Bills on this spend</span>
              </div>
              <h1 className="mt-1 truncate font-heading text-2xl tracking-tight sm:text-3xl">
                {query.data.title}
              </h1>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 rounded-full"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
              aria-label="Refresh"
            >
              {query.isFetching ? <Spinner /> : <RotateCw />}
            </Button>
          </header>

          <section className="flex flex-col gap-3">
            <SectionLabel count={query.data.bills.length}>Receipts</SectionLabel>
            {query.data.bills.length === 0 ? (
              canUpload ? (
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-2xl border border-dashed px-4 py-8 text-center transition-colors hover:border-emerald-500/40",
                    accentSurface("finance"),
                  )}
                >
                  <span className="flex size-10 items-center justify-center rounded-xl bg-muted">
                    <FileText className="size-5 text-muted-foreground" />
                  </span>
                  <span className="text-sm font-medium">Upload a receipt</span>
                  <span className="max-w-xs text-xs text-pretty text-muted-foreground">
                    Starts as a draft, then desk → finance approvals.
                  </span>
                </button>
              ) : (
                <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
                  {query.data.status === "CANCELLED"
                    ? "No bills — this spend was cancelled."
                    : "No bills yet."}
                </p>
              )
            ) : (
              <>
                <SpendBillsCarousel bills={query.data.bills} place={place} from="spendBills" />
                {canUpload ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-fit rounded-full"
                    onClick={() => setUploadOpen(true)}
                  >
                    <FileText data-icon="inline-start" />
                    Add another bill
                  </Button>
                ) : null}
              </>
            )}
          </section>

          <UploadBillDialog
            open={uploadOpen}
            onOpenChange={setUploadOpen}
            procurementId={query.data.id}
            from="spendBills"
          />
        </>
      )}
      </div>
    </div>
  );
}
