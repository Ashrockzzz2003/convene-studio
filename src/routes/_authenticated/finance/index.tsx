import { useDebouncedCallback } from "@tanstack/react-pacer";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import {
  ChevronRight,
  FileText,
  Plus,
  Receipt,
  RotateCw,
  SearchX,
  ShieldAlert,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { HubBackLink } from "@/components/desk/hub-back-link";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import {
  SearchField,
  SectionLabel,
  type StatTile,
  StatTiles,
  StatusRail,
  type Tone,
  ToneDot,
  toneSurface,
  toneText,
} from "@/components/desk/kit";
import { Amount, settlementPresentation, workflowTone } from "@/components/finance/bits";
import { CreateProcurementDialog } from "@/components/finance/create-dialog";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  canActOnFinanceReview,
  canProcurementWrite,
  canReadFinancePool,
  needsFinance,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { getEvent } from "@/lib/events/api";
import { eventKeys } from "@/lib/events/queries";
import { useFinanceList, useProcurementSummary } from "@/lib/finance/queries";
import {
  BILL_FILTERS,
  type BillFilter,
  coveragePhrase,
  flattenBills,
  formatAmount,
  groupBillsByProcurement,
  listPoolTotals,
  matchesBill,
  matchesBillFilter,
  matchesProcurement,
  matchesSpendFilter,
  SPEND_FILTERS,
  type SpendFilter,
  statusLabel,
  verticalLabel,
} from "@/lib/finance/sections";
import { formatRupees } from "@/lib/users/money";
import type { Bill, Procurement } from "@/lib/finance/types";
import { placeSearch } from "@/lib/hub-nav";
import { useDocumentTitle } from "@/lib/use-document-title";
import { venueDetailQuery } from "@/lib/venues/queries";
import { cn } from "cn";

const ALL_STATUS_FILTERS = [...new Set([...SPEND_FILTERS, ...BILL_FILTERS])] as [
  string,
  ...string[],
];

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  tab: z
    .enum(["spends", "bills", "procurements", "approved", "progress"])
    .optional()
    .catch(undefined)
    .transform((value) => (value === "bills" ? ("bills" as const) : value ? ("spends" as const) : undefined)),
  status: z.enum(ALL_STATUS_FILTERS).optional().catch(undefined),
  venueId: z.string().optional().catch(undefined),
  eventId: z.string().optional().catch(undefined),
});

function parseSpendFilter(value: string | undefined): SpendFilter {
  return SPEND_FILTERS.includes(value as SpendFilter) ? (value as SpendFilter) : "all";
}

function parseBillFilter(value: string | undefined): BillFilter {
  return BILL_FILTERS.includes(value as BillFilter) ? (value as BillFilter) : "all";
}

export const Route = createFileRoute("/_authenticated/finance/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsFinance(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: FinanceQueuePage,
});

function FinanceQueuePage() {
  useDocumentTitle("Finance");
  const user = useSession();
  return user ? <FinanceQueue user={user} /> : null;
}

function FinanceQueue({ user }: { user: User }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const canWrite = canProcurementWrite(user);
  const canPool = canReadFinancePool(user);
  const { data: procurements = [], isPending, isFetching, error, refetch } = useFinanceList(true);
  const summary = useProcurementSummary(canPool);

  const tab = search.tab ?? "spends";
  const spendFilter = tab === "spends" ? parseSpendFilter(search.status) : "all";
  const billFilter = tab === "bills" ? parseBillFilter(search.status) : "all";
  const [query, setQuery] = useState(search.q ?? "");
  const [creating, setCreating] = useState(false);

  const venueQuery = useQuery({
    ...venueDetailQuery(search.venueId ?? ""),
    enabled: !!search.venueId && !search.eventId,
  });
  const eventQuery = useQuery({
    queryKey: eventKeys.detail(search.eventId ?? ""),
    queryFn: ({ signal }) => getEvent(search.eventId!, signal),
    enabled: !!search.eventId,
  });
  const filterLabel = search.eventId
    ? eventQuery.data?.name || "this event"
    : search.venueId
      ? venueQuery.data?.name || "this venue"
      : null;

  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/finance")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );

  const canAct = (reviewers: Procurement["reviewers"]) => canActOnFinanceReview(user, reviewers);
  const needsYou = (item: { status: Procurement["status"]; reviewers: Procurement["reviewers"] }) =>
    item.status === "IN_REVIEW" && canAct(item.reviewers);

  const placeFiltered = useMemo(() => {
    if (search.eventId) {
      return procurements.filter((p) => p.event_id === search.eventId);
    }
    if (search.venueId) {
      return procurements.filter((p) => p.venue_id === search.venueId);
    }
    return procurements;
  }, [procurements, search.venueId, search.eventId]);

  const filteredProcurements = useMemo(
    () => placeFiltered.filter((p) => matchesProcurement(p, search.q ?? "")),
    [placeFiltered, search.q],
  );
  const bills = useMemo(() => flattenBills(placeFiltered), [placeFiltered]);
  const filteredBills = useMemo(
    () => bills.filter((b) => matchesBill(b, search.q ?? "", b.parent)),
    [bills, search.q],
  );

  // Spend filter counts (across current search + place filter)
  const spendReviewCount = filteredProcurements.filter(needsYou).length;
  const spendToDispatchCount = filteredProcurements.filter((p) =>
    matchesSpendFilter(p, "to-dispatch", needsYou(p)),
  ).length;
  const spendInProgressCount = filteredProcurements.filter((p) =>
    matchesSpendFilter(p, "in-progress", needsYou(p)),
  ).length;
  const spendDispatchedCount = filteredProcurements.filter((p) =>
    matchesSpendFilter(p, "dispatched", needsYou(p)),
  ).length;
  const spendClosedCount = filteredProcurements.filter((p) =>
    matchesSpendFilter(p, "closed", needsYou(p)),
  ).length;

  const visibleSpends = filteredProcurements.filter((p) =>
    matchesSpendFilter(p, spendFilter, needsYou(p)),
  );
  const yourReview = visibleSpends.filter(needsYou);
  const toDispatch = visibleSpends.filter(
    (p) =>
      p.status === "APPROVED" &&
      (p.settlement === "pending_dispatch" || (p.settlement ?? "none") === "none"),
  );
  const partialSpends = visibleSpends.filter(
    (p) => p.status === "APPROVED" && p.settlement === "partially_dispatched",
  );
  const inReviewOthers = visibleSpends.filter((p) => p.status === "IN_REVIEW" && !needsYou(p));
  const draftSpends = visibleSpends.filter((p) => p.status === "DRAFT");
  const dispatchedSpends = visibleSpends.filter(
    (p) => p.status === "APPROVED" && p.settlement === "dispatched",
  );
  const rejectedSpends = visibleSpends.filter((p) => p.status === "REJECTED");
  const cancelledSpends = visibleSpends.filter((p) => p.status === "CANCELLED");

  // Bill filter counts (across current search + place filter)
  const billReviewCount = filteredBills.filter(needsYou).length;
  const billInReviewCount = filteredBills.filter((b) => b.status === "IN_REVIEW").length;
  const billDraftCount = filteredBills.filter((b) => b.status === "DRAFT").length;
  const billApprovedCount = filteredBills.filter((b) => b.status === "APPROVED").length;
  const billClosedCount = filteredBills.filter(
    (b) => b.status === "REJECTED" || b.status === "CANCELLED",
  ).length;

  const visibleBills = filteredBills.filter((b) => matchesBillFilter(b, billFilter, needsYou(b)));
  const billsYours = visibleBills.filter(needsYou);
  const billSpendGroups = groupBillsByProcurement(
    billFilter === "all" ? visibleBills.filter((b) => !needsYou(b)) : visibleBills,
  );

  const pool = canPool ? summary.data : undefined;
  const listedPool = useMemo(() => listPoolTotals(procurements), [procurements]);
  const incomeDown = canPool && summary.isError;
  const incomeUnconfigured =
    canPool && summary.error instanceof ApiError && summary.error.failure === "unavailable";
  const poolLoading = canPool && summary.isPending;
  const spendCents = (cents: number) => (!error && !isPending ? formatAmount(cents) : "—");
  const poolFigure = (rupees: number | undefined, fallback?: string) => {
    if (poolLoading) {
      return (
        <span className="inline-flex h-8 items-center" role="status">
          <span className="sr-only">Loading</span>
          <Skeleton className="h-6 w-24" />
        </span>
      );
    }
    if (pool && rupees != null) return formatRupees(rupees);
    return fallback ?? "—";
  };

  const setSpendFilter = (next: SpendFilter) => {
    void navigate({
      search: (s) => ({
        ...s,
        tab: undefined,
        status: next === "all" ? undefined : next,
      }),
      replace: true,
    });
  };

  const setBillFilter = (next: BillFilter) => {
    void navigate({
      search: (s) => ({
        ...s,
        tab: "bills" as const,
        status: next === "all" ? undefined : next,
      }),
      replace: true,
    });
  };

  const toggleSpendTile = (target: "to-dispatch" | "dispatched") => {
    const active = tab === "spends" && spendFilter === target;
    setSpendFilter(active ? "all" : target);
  };

  const poolTiles: StatTile[] = [
    ...(canPool
      ? ([
          {
            id: "income",
            label: "Income",
            value: poolFigure(pool?.income_rupees),
            tone: "success",
            sub: incomeDown
              ? incomeUnconfigured
                ? "Sync Registrations first"
                : "Couldn't load the pool"
              : "Registrations, with GST",
          },
          {
            id: "available",
            label: "Available",
            value: poolFigure(pool?.available_rupees),
            tone: "success",
            sub: incomeDown
              ? incomeUnconfigured
                ? "Needs a registration snapshot"
                : "Needs registration income"
              : "After dispatched",
          },
        ] satisfies StatTile[])
      : []),
    {
      id: "to-dispatch",
      label: "To dispatch",
      value: poolFigure(pool?.pending_dispatch_rupees, spendCents(listedPool.pendingCents)),
      tone: "attention",
      sub: "Approved, not yet out",
      active: tab === "spends" && spendFilter === "to-dispatch",
      onClick: spendToDispatchCount > 0 ? () => toggleSpendTile("to-dispatch") : undefined,
    },
    {
      id: "dispatched",
      label: "Dispatched",
      value: poolFigure(pool?.dispatched_rupees, spendCents(listedPool.dispatchedCents)),
      tone: "danger",
      sub: "Already out",
      active: tab === "spends" && spendFilter === "dispatched",
      onClick: spendDispatchedCount > 0 ? () => toggleSpendTile("dispatched") : undefined,
    },
  ];

  const spendFilterOptions: FilterPillOption<SpendFilter>[] = [
    { id: "all", label: "All", count: filteredProcurements.length },
    ...(spendReviewCount > 0 || spendFilter === "needs-review"
      ? [
          {
            id: "needs-review" as const,
            label: "Your turn",
            count: spendReviewCount,
            tone: "attention" as const,
          },
        ]
      : []),
    { id: "to-dispatch", label: "To dispatch", count: spendToDispatchCount },
    { id: "in-progress", label: "In review & drafts", count: spendInProgressCount },
    { id: "dispatched", label: "Dispatched", count: spendDispatchedCount },
    ...(spendClosedCount > 0 || spendFilter === "closed"
      ? [{ id: "closed" as const, label: "Closed", count: spendClosedCount }]
      : []),
  ];

  const billFilterOptions: FilterPillOption<BillFilter>[] = [
    { id: "all", label: "All", count: filteredBills.length },
    ...(billReviewCount > 0 || billFilter === "needs-review"
      ? [
          {
            id: "needs-review" as const,
            label: "Your turn",
            count: billReviewCount,
            tone: "attention" as const,
          },
        ]
      : []),
    { id: "in-review", label: "In review", count: billInReviewCount },
    { id: "draft", label: "Draft", count: billDraftCount },
    { id: "approved", label: "Approved", count: billApprovedCount },
    ...(billClosedCount > 0 || billFilter === "closed"
      ? [{ id: "closed" as const, label: "Closed", count: billClosedCount }]
      : []),
  ];

  const forbidden = error instanceof ApiError && error.failure === "forbidden";
  const place = {
    venueId: search.venueId ?? eventQuery.data?.venue_id,
    eventId: search.eventId,
  };

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="finance" />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
        <div className="flex flex-col gap-3">
          <HubBackLink
            venueId={search.venueId ?? eventQuery.data?.venue_id}
            eventId={search.eventId}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <DeskEyebrow accent="finance" earlyAccess>
                Desk
              </DeskEyebrow>
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Finance</h1>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-full"
                onClick={() => {
                  void refetch();
                  if (canPool) void summary.refetch();
                }}
                disabled={isFetching || (canPool && summary.isFetching)}
                aria-label="Refresh"
              >
                {isFetching || (canPool && summary.isFetching) ? <Spinner /> : <RotateCw />}
              </Button>
              {canWrite ? (
                <Button
                  type="button"
                  className="hidden rounded-full lg:inline-flex"
                  onClick={() => setCreating(true)}
                >
                  <Plus data-icon="inline-start" />
                  New spend
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        {filterLabel ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-card/80 px-3 py-1 text-xs">
              Showing finance for <span className="font-medium">{filterLabel}</span>
              <button
                type="button"
                className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Clear place filter"
                onClick={() =>
                  navigate({
                    search: (s) => ({ ...s, venueId: undefined, eventId: undefined }),
                    replace: true,
                  })
                }
              >
                <X className="size-3.5" />
              </button>
            </span>
          </div>
        ) : null}

        {isPending ? (
          <div
            className={
              canPool ? "grid grid-cols-2 gap-2 lg:grid-cols-4" : "grid grid-cols-2 gap-2"
            }
          >
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
            {canPool ? (
              <>
                <Skeleton className="h-20 rounded-2xl" />
                <Skeleton className="h-20 rounded-2xl" />
              </>
            ) : null}
          </div>
        ) : !error || procurements.length > 0 ? (
          <StatTiles tiles={poolTiles} columns={canPool ? 4 : 2} />
        ) : null}

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Tabs
              value={tab}
              onValueChange={(value) =>
                navigate({
                  search: (s) => ({
                    ...s,
                    tab: value === "bills" ? ("bills" as const) : undefined,
                    status: undefined,
                  }),
                  replace: true,
                })
              }
            >
              <TabsList>
                <TabsTrigger value="spends">
                  Spends
                  {!isPending ? (
                    <span className="ml-1.5 tabular-nums text-muted-foreground">
                      {filteredProcurements.length}
                    </span>
                  ) : null}
                  {!isPending && spendReviewCount > 0 ? (
                    <span
                      className="ml-1.5 inline-flex items-center rounded-full bg-amber-500/15 px-1.5 py-0.25 text-[0.65rem] font-medium tabular-nums text-amber-700 dark:text-amber-300"
                      title={`${spendReviewCount} waiting on your review`}
                    >
                      {spendReviewCount}
                    </span>
                  ) : null}
                </TabsTrigger>
                <TabsTrigger value="bills">
                  Bills
                  {!isPending ? (
                    <span className="ml-1.5 tabular-nums text-muted-foreground">
                      {filteredBills.length}
                    </span>
                  ) : null}
                  {!isPending && billReviewCount > 0 ? (
                    <span
                      className="ml-1.5 inline-flex items-center rounded-full bg-amber-500/15 px-1.5 py-0.25 text-[0.65rem] font-medium tabular-nums text-amber-700 dark:text-amber-300"
                      title={`${billReviewCount} waiting on your review`}
                    >
                      {billReviewCount}
                    </span>
                  ) : null}
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <SearchField
              value={query}
              onChange={(value) => {
                setQuery(value);
                writeQuery(value);
              }}
              placeholder={
                tab === "bills"
                  ? "Search bills by filename, spend, or desk…"
                  : "Search spends by title, desk, or requester…"
              }
              label={tab === "bills" ? "Search bills" : "Search spends"}
              className="min-w-0 flex-1"
            />
          </div>

          {!isPending && (!error || procurements.length > 0) ? (
            tab === "bills" ? (
              <FilterPills
                label="Filter bills by status"
                value={billFilter}
                options={billFilterOptions}
                onChange={setBillFilter}
              />
            ) : (
              <FilterPills
                label="Filter spends by status"
                value={spendFilter}
                options={spendFilterOptions}
                onChange={setSpendFilter}
              />
            )
          ) : null}
        </div>

        {isPending ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        ) : error && procurements.length === 0 ? (
          <Empty className="rounded-3xl border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">{forbidden ? <ShieldAlert /> : <Receipt />}</EmptyMedia>
              <EmptyTitle>{forbidden ? "No access" : "Couldn't load finance"}</EmptyTitle>
              <EmptyDescription>
                {forbidden
                  ? "You need a desk membership to open Finance and propose spend."
                  : error instanceof ApiError
                    ? error.message
                    : "Try again in a moment."}
              </EmptyDescription>
            </EmptyHeader>
            {!forbidden ? (
              <EmptyContent>
                <Button type="button" className="rounded-full" onClick={() => refetch()}>
                  Try again
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : tab === "bills" ? (
          visibleBills.length === 0 ? (
            <Empty className="rounded-3xl border bg-card">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  {search.q || billFilter !== "all" ? <SearchX /> : <FileText />}
                </EmptyMedia>
                <EmptyTitle>
                  {search.q || billFilter !== "all" ? "No matching bills" : "No bills yet"}
                </EmptyTitle>
                <EmptyDescription>
                  {search.q || billFilter !== "all"
                    ? "Try another search or clear the status filter."
                    : "Open a spend and upload a receipt — bills follow the same desk → finance approvals."}
                </EmptyDescription>
              </EmptyHeader>
              {billFilter !== "all" ? (
                <EmptyContent>
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setBillFilter("all")}
                  >
                    Show all bills
                  </Button>
                </EmptyContent>
              ) : null}
            </Empty>
          ) : billFilter === "needs-review" ? (
            <QueueSection
              id="bills-yours"
              title="Your turn"
              tone="attention"
              count={billsYours.length}
            >
              {billsYours.map((item) => (
                <BillCard
                  key={item.id}
                  bill={item}
                  parent={item.parent}
                  needsReview
                  place={place}
                  showParent
                />
              ))}
            </QueueSection>
          ) : (
            <div className="flex flex-col gap-5">
              {billFilter === "all" && billsYours.length > 0 ? (
                <QueueSection
                  id="bills-yours"
                  title="Your turn"
                  tone="attention"
                  count={billsYours.length}
                >
                  {billsYours.map((item) => (
                    <BillCard
                      key={item.id}
                      bill={item}
                      parent={item.parent}
                      needsReview
                      place={place}
                      showParent
                    />
                  ))}
                </QueueSection>
              ) : null}
              {billSpendGroups.map(({ parent, bills: groupBills }) => {
                const poolState = settlementPresentation(parent);
                const spendTone = poolState?.tone ?? workflowTone(parent.status);
                const spendLabel = poolState?.label ?? statusLabel(parent.status);
                return (
                  <section
                    key={parent.id}
                    id={`spend-${parent.id}`}
                    className="flex scroll-mt-24 flex-col gap-2"
                  >
                    <Link
                      to="/finance/procurements/$procurementId"
                      params={{ procurementId: parent.id }}
                      search={placeSearch(place)}
                      className="flex min-w-0 items-center gap-2 px-1 transition-colors hover:text-foreground"
                    >
                      <ToneDot tone={spendTone} />
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-sm font-medium tracking-tight">
                          {parent.title}
                        </h2>
                        <p className="truncate text-xs text-muted-foreground">
                          <span className={toneText[spendTone]}>{spendLabel}</span>
                          {coveragePhrase(parent) ? ` · ${coveragePhrase(parent)}` : ""}
                          {` · ${verticalLabel(parent.vertical_org_id)}`}
                          {` · ${groupBills.length} bill${groupBills.length === 1 ? "" : "s"}`}
                        </p>
                      </div>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                    </Link>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {groupBills.map((item) => (
                        <BillCard
                          key={item.id}
                          bill={item}
                          parent={item.parent}
                          needsReview={needsYou(item)}
                          place={place}
                        />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )
        ) : visibleSpends.length === 0 ? (
          <EmptyQueue
            filter={spendFilter}
            searching={!!search.q}
            canWrite={canWrite}
            onCreate={() => setCreating(true)}
            onClearFilter={() => setSpendFilter("all")}
            placeLabel={filterLabel}
          />
        ) : (
          <div className="flex flex-col gap-5">
            {yourReview.length > 0 ? (
              <QueueSection id="yours" title="Your turn" tone="attention" count={yourReview.length}>
                {yourReview.map((item) => (
                  <ProcurementCard key={item.id} item={item} needsReview place={place} />
                ))}
              </QueueSection>
            ) : null}
            {toDispatch.length > 0 ? (
              <QueueSection
                id="to-dispatch"
                title="To dispatch"
                tone="attention"
                count={toDispatch.length}
              >
                {toDispatch.map((item) => (
                  <ProcurementCard key={item.id} item={item} needsReview={false} place={place} />
                ))}
              </QueueSection>
            ) : null}
            {partialSpends.length > 0 ? (
              <QueueSection
                id="partial"
                title="Partly dispatched"
                tone="attention"
                count={partialSpends.length}
              >
                {partialSpends.map((item) => (
                  <ProcurementCard key={item.id} item={item} needsReview={false} place={place} />
                ))}
              </QueueSection>
            ) : null}
            {inReviewOthers.length > 0 ? (
              <QueueSection
                id="in-review"
                title="In review"
                tone="info"
                count={inReviewOthers.length}
              >
                {inReviewOthers.map((item) => (
                  <ProcurementCard key={item.id} item={item} needsReview={false} place={place} />
                ))}
              </QueueSection>
            ) : null}
            {draftSpends.length > 0 ? (
              <QueueSection id="draft" title="Draft" tone="muted" count={draftSpends.length}>
                {draftSpends.map((item) => (
                  <ProcurementCard key={item.id} item={item} needsReview={false} place={place} />
                ))}
              </QueueSection>
            ) : null}
            {dispatchedSpends.length > 0 ? (
              <QueueSection
                id="dispatched"
                title="Dispatched"
                tone="danger"
                count={dispatchedSpends.length}
              >
                {dispatchedSpends.map((item) => (
                  <ProcurementCard key={item.id} item={item} needsReview={false} place={place} />
                ))}
              </QueueSection>
            ) : null}
            {rejectedSpends.length > 0 ? (
              <QueueSection
                id="rejected"
                title="Rejected"
                tone="danger"
                count={rejectedSpends.length}
              >
                {rejectedSpends.map((item) => (
                  <ProcurementCard key={item.id} item={item} needsReview={false} place={place} />
                ))}
              </QueueSection>
            ) : null}
            {cancelledSpends.length > 0 ? (
              <QueueSection
                id="cancelled"
                title="Cancelled"
                tone="muted"
                count={cancelledSpends.length}
              >
                {cancelledSpends.map((item) => (
                  <ProcurementCard key={item.id} item={item} needsReview={false} place={place} />
                ))}
              </QueueSection>
            ) : null}
          </div>
        )}

        {canWrite ? (
          <>
            <CreateProcurementDialog
              open={creating}
              onOpenChange={setCreating}
              venueId={search.venueId ?? eventQuery.data?.venue_id}
              eventId={search.eventId}
            />
            <button
              type="button"
              onClick={() => setCreating(true)}
              className={cn(
                "fixed right-4 bottom-[calc(var(--desk-nav-h,env(safe-area-inset-bottom))+var(--agent-dock-h,0px)+1.25rem)] z-20 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg lg:hidden",
              )}
              aria-label="New spend"
            >
              <Plus className="size-6" />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

type FilterPillOption<T extends string> = {
  id: T;
  label: string;
  count: number;
  tone?: "attention";
};

function FilterPills<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: FilterPillOption<T>[];
  onChange: (next: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {options.map((opt) => {
        const active = value === opt.id;
        const attention = opt.tone === "attention";
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
              active
                ? attention
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                  : "border-foreground/20 bg-foreground text-background"
                : attention
                  ? "border-amber-500/35 bg-amber-500/[0.08] text-amber-800 hover:bg-amber-500/15 dark:text-amber-300"
                  : "border-border/80 bg-card/80 text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <span>{opt.label}</span>
            <span
              className={cn(
                "tabular-nums",
                active
                  ? attention
                    ? "text-amber-700 dark:text-amber-200"
                    : "opacity-75"
                  : "opacity-70",
              )}
            >
              {opt.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function QueueSection({
  id,
  title,
  tone,
  count,
  children,
}: {
  id: string;
  title: string;
  tone: Tone;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-2">
      <SectionLabel tone={tone} count={count}>
        {title}
      </SectionLabel>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}

function EmptyQueue({
  filter,
  searching,
  canWrite,
  onCreate,
  onClearFilter,
  placeLabel,
}: {
  filter: SpendFilter;
  searching: boolean;
  canWrite: boolean;
  onCreate: () => void;
  onClearFilter: () => void;
  placeLabel?: string | null;
}) {
  const filtered = filter !== "all";
  const qOnly = (searching || filtered) && !placeLabel;
  return (
    <Empty className="rounded-3xl border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">{qOnly ? <SearchX /> : <Receipt />}</EmptyMedia>
        <EmptyTitle>
          {placeLabel
            ? "No spends here yet"
            : qOnly
              ? "No matching spends"
              : "No spends yet"}
        </EmptyTitle>
        {qOnly || canWrite || placeLabel ? (
          <EmptyDescription>
            {placeLabel
              ? `Nothing linked to ${placeLabel} yet.`
              : qOnly
                ? "Try another search or clear the status filter."
                : "Create a spend request to start desk → finance approval."}
          </EmptyDescription>
        ) : null}
      </EmptyHeader>
      {filtered ? (
        <EmptyContent>
          <Button type="button" variant="outline" className="rounded-full" onClick={onClearFilter}>
            Show all spends
          </Button>
        </EmptyContent>
      ) : canWrite && !searching ? (
        <EmptyContent>
          <Button type="button" className="rounded-full" onClick={onCreate}>
            New spend
          </Button>
        </EmptyContent>
      ) : null}
    </Empty>
  );
}

function ProcurementCard({
  item,
  needsReview,
  place,
}: {
  item: Procurement;
  needsReview: boolean;
  place: { venueId?: string; eventId?: string };
}) {
  const poolState = settlementPresentation(item);
  const tone =
    poolState?.tone ??
    (item.status === "APPROVED" ? "attention" : workflowTone(item.status, needsReview));
  const label =
    poolState?.label ?? (item.status === "APPROVED" ? "To dispatch" : statusLabel(item.status));
  const coverage = coveragePhrase(item);
  const billSummary =
    item.bills.length > 0
      ? `${item.bills.length} bill${item.bills.length === 1 ? "" : "s"}${coverage ? ` · ${coverage}` : ""}`
      : coverage;

  return (
    <Link
      to="/finance/procurements/$procurementId"
      params={{ procurementId: item.id }}
      search={placeSearch(place)}
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border transition-colors hover:brightness-[0.98]",
        toneSurface[tone],
        item.status === "CANCELLED" && "opacity-65",
      )}
    >
      <StatusRail tone={tone} className="inset-y-auto top-3 left-0 h-10" />
      <div className="flex flex-1 flex-col gap-3 px-4 py-4 pl-5">
        <div className="flex items-start justify-between gap-2">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[0.65rem] font-medium",
              toneText[tone],
              "bg-background/70 ring-1 ring-border/60",
            )}
          >
            {label}
          </span>
          <Amount
            cents={item.amount_cents}
            className="shrink-0 font-heading text-xl tracking-tight"
          />
        </div>
        <p className="line-clamp-2 font-medium text-balance">{item.title}</p>
        {item.settlement === "partially_dispatched" && poolState ? (
          <p className="text-xs text-muted-foreground">{poolState.detail}</p>
        ) : null}
        <p className="mt-auto truncate text-xs text-muted-foreground">
          {verticalLabel(item.vertical_org_id)}
          {item.requested_by_name ? ` · ${item.requested_by_name}` : ""}
          {billSummary ? ` · ${billSummary}` : ""}
        </p>
      </div>
    </Link>
  );
}

function isImageBill(bill: Bill) {
  return (
    !!bill.file_type?.startsWith("image/") ||
    !!bill.download_url?.match(/\.(png|jpe?g|gif|webp)(\?|$)/i)
  );
}

function BillCard({
  bill,
  parent,
  needsReview,
  place,
  showParent = false,
}: {
  bill: Bill;
  parent: Procurement;
  needsReview: boolean;
  place: { venueId?: string; eventId?: string };
  /** When true (Your turn), show spend title; otherwise show bill status. */
  showParent?: boolean;
}) {
  const tone = workflowTone(bill.status, needsReview);
  const image = isImageBill(bill);

  return (
    <Link
      to="/finance/bills/$billId"
      params={{ billId: bill.id }}
      search={{ tab: "bills", ...placeSearch(place) }}
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border transition-colors hover:brightness-[0.98]",
        toneSurface[tone],
        bill.status === "CANCELLED" && "opacity-65",
      )}
    >
      <StatusRail tone={tone} className="inset-y-auto top-3 left-0 h-10" />
      <div className="relative aspect-[4/3] bg-background/50">
        {image && bill.download_url ? (
          <img
            src={bill.download_url}
            alt=""
            className="size-full object-contain group-hover:brightness-[0.98]"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-background/70 ring-1 ring-border/60">
              <FileText className="size-5" aria-hidden />
            </span>
          </div>
        )}
        {bill.version > 1 ? (
          <span className="absolute top-2.5 right-2.5 rounded-full bg-background/90 px-2 py-0.5 text-[0.65rem] font-medium shadow-sm ring-1 ring-border backdrop-blur-sm">
            v{bill.version}
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-3.5 py-3 pl-5">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate font-medium">{bill.file_name}</p>
          <Amount
            cents={bill.amount_cents ?? parent.amount_cents}
            className="shrink-0 font-heading text-base tracking-tight"
          />
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {showParent ? (
            parent.title
          ) : (
            <span className={toneText[tone]}>{statusLabel(bill.status)}</span>
          )}
        </p>
      </div>
    </Link>
  );
}
