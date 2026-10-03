import { useDebouncedCallback } from "@tanstack/react-pacer";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronRight, FileText, Plus, Receipt, RotateCw, SearchX, ShieldAlert, X } from "lucide-react";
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
import { Amount, workflowTone } from "@/components/finance/bits";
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
  needsFinance,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { getEvent } from "@/lib/events/api";
import { eventKeys } from "@/lib/events/queries";
import { useFinanceList } from "@/lib/finance/queries";
import {
  flattenBills,
  formatAmountCompact,
  groupBillsByProcurement,
  groupByStatus,
  matchesBill,
  matchesProcurement,
  statusLabel,
  sumCents,
  verticalLabel,
} from "@/lib/finance/sections";
import type { Bill, Procurement } from "@/lib/finance/types";
import { placeSearch } from "@/lib/hub-nav";
import { useDocumentTitle } from "@/lib/use-document-title";
import { venueDetailQuery } from "@/lib/venues/queries";
import { cn } from "cn";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  tab: z.enum(["procurements", "bills"]).optional().catch(undefined),
  venueId: z.string().optional().catch(undefined),
  eventId: z.string().optional().catch(undefined),
});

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
  const { data: procurements = [], isPending, isFetching, error, refetch } = useFinanceList(true);

  const tab = search.tab ?? "procurements";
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

  const canAct = (reviewers: Procurement["reviewers"]) =>
    canActOnFinanceReview(user, reviewers);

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

  const needsYou = (item: { status: Procurement["status"]; reviewers: Procurement["reviewers"] }) =>
    item.status === "IN_REVIEW" && canAct(item.reviewers);
  const yourReview = filteredProcurements.filter(needsYou);
  const procurementGroups = groupByStatus(filteredProcurements.filter((p) => !needsYou(p)));
  const billsYours = filteredBills.filter(needsYou);
  const billSpendGroups = groupBillsByProcurement(filteredBills.filter((b) => !needsYou(b)));

  const inReview = placeFiltered.filter((p) => p.status === "IN_REVIEW");
  const approved = placeFiltered.filter((p) => p.status === "APPROVED");
  const tiles: StatTile[] = [
    {
      id: "yours",
      label: "Your turn",
      value: yourReview.length,
      tone: "attention",
      sub: yourReview.length ? formatAmountCompact(sumCents(yourReview)) : "Nothing waiting",
      href: yourReview.length ? "#yours" : undefined,
    },
    {
      id: "review",
      label: "In review",
      value: inReview.length,
      tone: "info",
      sub: formatAmountCompact(sumCents(inReview)),
      href: "#IN_REVIEW",
    },
    {
      id: "approved",
      label: "Approved",
      value: approved.length,
      tone: "success",
      sub: formatAmountCompact(sumCents(approved)),
      href: "#APPROVED",
    },
  ];

  const forbidden = error instanceof ApiError && error.failure === "forbidden";
  const place = {
    venueId: search.venueId ?? eventQuery.data?.venue_id,
    eventId: search.eventId,
  };

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="finance" />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 sm:px-6 lg:py-10">
      <div className="flex flex-col gap-3">
        <HubBackLink
          venueId={search.venueId ?? eventQuery.data?.venue_id}
          eventId={search.eventId}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <DeskEyebrow accent="finance" earlyAccess>
              Finance
            </DeskEyebrow>
            <h1 className="font-heading text-3xl tracking-tight">Spend</h1>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="rounded-full"
              onClick={() => refetch()}
              disabled={isFetching}
              aria-label="Refresh"
            >
              {isFetching ? <Spinner /> : <RotateCw />}
            </Button>
            {canWrite ? (
              <Button
                type="button"
                className="hidden rounded-full lg:inline-flex"
                onClick={() => setCreating(true)}
              >
                <Plus data-icon="inline-start" />
                New
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {filterLabel ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card/80 px-3 py-1 text-xs">
            Showing spend for <span className="font-medium">{filterLabel}</span>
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
        <div className="grid grid-cols-3 gap-2">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : !error || procurements.length > 0 ? (
        <StatTiles tiles={tiles} />
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Tabs
          value={tab}
          onValueChange={(value) =>
            navigate({
              search: (s) => ({ ...s, tab: value as "procurements" | "bills" }),
              replace: true,
            })
          }
        >
          <TabsList>
            <TabsTrigger value="procurements">
              Spend
              {!isPending ? (
                <span className="ml-1.5 tabular-nums text-muted-foreground">
                  {filteredProcurements.length}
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
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <SearchField
          value={query}
          onChange={(value) => {
            setQuery(value);
            writeQuery(value);
          }}
          placeholder="Title, desk, requester…"
          label="Search finance"
          className="min-w-0 flex-1"
        />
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
            <EmptyMedia variant="icon">
              {forbidden ? <ShieldAlert /> : <Receipt />}
            </EmptyMedia>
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
      ) : tab === "procurements" ? (
        filteredProcurements.length === 0 ? (
          <EmptyQueue
            searching={!!search.q}
            canWrite={canWrite}
            onCreate={() => setCreating(true)}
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
            {procurementGroups.map((group) => (
              <QueueSection
                key={group.status}
                id={group.status}
                title={statusLabel(group.status)}
                tone={workflowTone(group.status)}
                count={group.items.length}
              >
                {group.items.map((item) => (
                  <ProcurementCard key={item.id} item={item} needsReview={false} place={place} />
                ))}
              </QueueSection>
            ))}
          </div>
        )
      ) : filteredBills.length === 0 ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">{search.q ? <SearchX /> : <FileText />}</EmptyMedia>
            <EmptyTitle>{search.q ? "No matches" : "No bills"}</EmptyTitle>
            <EmptyDescription>
              {search.q
                ? "Try another search."
                : "Open a spend request and upload a receipt — bills follow the same desk → finance approvals."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-5">
          {billsYours.length > 0 ? (
            <QueueSection id="bills-yours" title="Your turn" tone="attention" count={billsYours.length}>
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
            const spendTone = workflowTone(parent.status);
            return (
            <section
              key={parent.id}
              id={`spend-${parent.id}`}
              className="flex scroll-mt-24 flex-col gap-2"
            >
              <Link
                to="/finance/procurements/$procurementId/bills"
                params={{ procurementId: parent.id }}
                search={placeSearch(place)}
                className="flex min-w-0 items-center gap-2 px-1 transition-colors hover:text-foreground"
              >
                <ToneDot tone={spendTone} />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-sm font-medium tracking-tight">{parent.title}</h2>
                  <p className="truncate text-xs text-muted-foreground">
                    <span className={toneText[spendTone]}>{statusLabel(parent.status)}</span>
                    {` · ${verticalLabel(parent.vertical_org_id)}`}
                    {` · ${groupBills.length} bill${groupBills.length === 1 ? "" : "s"}`}
                  </p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {groupBills.map((item) => (
                  <BillCard
                    key={item.id}
                    bill={item}
                    parent={item.parent}
                    needsReview={false}
                    place={place}
                  />
                ))}
              </div>
            </section>
            );
          })}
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
              "fixed right-4 bottom-[calc(var(--desk-nav-h,env(safe-area-inset-bottom))+1.25rem)] z-20 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg lg:hidden",
            )}
            aria-label="New"
          >
            <Plus className="size-6" />
          </button>
        </>
      ) : null}
      </div>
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
  searching,
  canWrite,
  onCreate,
  placeLabel,
}: {
  searching: boolean;
  canWrite: boolean;
  onCreate: () => void;
  placeLabel?: string | null;
}) {
  const qOnly = searching && !placeLabel;
  return (
    <Empty className="rounded-3xl border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">{qOnly ? <SearchX /> : <Receipt />}</EmptyMedia>
        <EmptyTitle>
          {placeLabel ? "No spend here yet" : qOnly ? "No matches" : "No spend yet"}
        </EmptyTitle>
        {qOnly || canWrite || placeLabel ? (
          <EmptyDescription>
            {placeLabel
              ? `Nothing linked to ${placeLabel} yet.`
              : qOnly
                ? "Try another search."
                : "Any desk member can propose spend for approval."}
          </EmptyDescription>
        ) : null}
      </EmptyHeader>
      {canWrite && !qOnly ? (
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
  const tone = workflowTone(item.status, needsReview);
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
            {statusLabel(item.status)}
          </span>
          <Amount
            cents={item.amount_cents}
            className="shrink-0 font-heading text-xl tracking-tight"
          />
        </div>
        <p className="line-clamp-2 font-medium text-balance">{item.title}</p>
        <p className="mt-auto truncate text-xs text-muted-foreground">
          {verticalLabel(item.vertical_org_id)}
          {item.requested_by_name ? ` · ${item.requested_by_name}` : ""}
          {item.bills.length
            ? ` · ${item.bills.length} bill${item.bills.length === 1 ? "" : "s"}`
            : ""}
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
