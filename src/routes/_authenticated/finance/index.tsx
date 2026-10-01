import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { FileText, Plus, Receipt, RotateCw, SearchX, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import {
  SearchField,
  SectionLabel,
  type StatTile,
  StatTiles,
  StatusRail,
  type Tone,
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
import { useFinanceList } from "@/lib/finance/queries";
import {
  flattenBills,
  formatAmountCompact,
  groupByStatus,
  matchesBill,
  matchesProcurement,
  statusLabel,
  sumCents,
  verticalLabel,
} from "@/lib/finance/sections";
import type { Bill, Procurement } from "@/lib/finance/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  tab: z.enum(["procurements", "bills"]).optional().catch(undefined),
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

  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/finance")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );

  const canAct = (reviewers: Procurement["reviewers"]) =>
    canActOnFinanceReview(user, reviewers);

  const filteredProcurements = useMemo(
    () => procurements.filter((p) => matchesProcurement(p, search.q ?? "")),
    [procurements, search.q],
  );
  const bills = useMemo(() => flattenBills(procurements), [procurements]);
  const filteredBills = useMemo(
    () => bills.filter((b) => matchesBill(b, search.q ?? "", b.parent)),
    [bills, search.q],
  );

  const needsYou = (item: { status: Procurement["status"]; reviewers: Procurement["reviewers"] }) =>
    item.status === "IN_REVIEW" && canAct(item.reviewers);
  const yourReview = filteredProcurements.filter(needsYou);
  const procurementGroups = groupByStatus(filteredProcurements.filter((p) => !needsYou(p)));
  const billsYours = filteredBills.filter(needsYou);
  const billGroups = groupByStatus(filteredBills.filter((b) => !needsYou(b)));

  const inReview = procurements.filter((p) => p.status === "IN_REVIEW");
  const approved = procurements.filter((p) => p.status === "APPROVED");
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

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 sm:px-6 lg:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl tracking-tight">Finance</h1>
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
        <div className="flex flex-col gap-2">
          <Skeleton className="h-16 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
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
                ? "You need a finance desk membership to open this."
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
          />
        ) : (
          <div className="flex flex-col gap-5">
            {yourReview.length > 0 ? (
              <QueueSection id="yours" title="Your turn" tone="attention" count={yourReview.length}>
                {yourReview.map((item) => (
                  <ProcurementCard key={item.id} item={item} needsReview />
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
                  <ProcurementCard key={item.id} item={item} needsReview={false} />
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
                <BillCard key={item.id} bill={item} parent={item.parent} needsReview />
              ))}
            </QueueSection>
          ) : null}
          {billGroups.map((group) => (
            <QueueSection
              key={group.status}
              id={`bills-${group.status}`}
              title={statusLabel(group.status)}
              tone={workflowTone(group.status)}
              count={group.items.length}
            >
              {group.items.map((item) => (
                <BillCard key={item.id} bill={item} parent={item.parent} needsReview={false} />
              ))}
            </QueueSection>
          ))}
        </div>
      )}

      {canWrite ? (
        <>
          <CreateProcurementDialog open={creating} onOpenChange={setCreating} />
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
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

function EmptyQueue({
  searching,
  canWrite,
  onCreate,
}: {
  searching: boolean;
  canWrite: boolean;
  onCreate: () => void;
}) {
  return (
    <Empty className="rounded-3xl border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">{searching ? <SearchX /> : <Receipt />}</EmptyMedia>
        <EmptyTitle>{searching ? "No matches" : "No spend yet"}</EmptyTitle>
        {searching || canWrite ? (
          <EmptyDescription>
            {searching ? "Try another search." : "Start a draft when a desk needs approval."}
          </EmptyDescription>
        ) : null}
      </EmptyHeader>
      {!searching && canWrite ? (
        <EmptyContent>
          <Button type="button" className="rounded-full" onClick={onCreate}>
            New
          </Button>
        </EmptyContent>
      ) : null}
    </Empty>
  );
}

function ProcurementCard({
  item,
  needsReview,
}: {
  item: Procurement;
  needsReview: boolean;
}) {
  return (
    <Link
      to="/finance/procurements/$procurementId"
      params={{ procurementId: item.id }}
      className={cn(
        "relative flex items-center gap-3 overflow-hidden rounded-2xl border bg-card py-3.5 pr-4 pl-5 transition-colors hover:bg-muted/40",
        needsReview && "border-amber-500/40 bg-amber-500/[0.04]",
      )}
    >
      <StatusRail tone={workflowTone(item.status, needsReview)} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-balance">{item.title}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {verticalLabel(item.vertical_org_id)}
          {item.requested_by_name ? ` · ${item.requested_by_name}` : ""}
          {item.bills.length ? ` · ${item.bills.length} bill${item.bills.length === 1 ? "" : "s"}` : ""}
        </p>
      </div>
      <Amount
        cents={item.amount_cents}
        className="shrink-0 font-heading text-lg tracking-tight"
      />
    </Link>
  );
}

function BillCard({
  bill,
  parent,
  needsReview,
}: {
  bill: Bill;
  parent: Procurement;
  needsReview: boolean;
}) {
  return (
    <Link
      to="/finance/bills/$billId"
      params={{ billId: bill.id }}
      className={cn(
        "relative flex items-center gap-3 overflow-hidden rounded-2xl border bg-card py-3.5 pr-4 pl-5 transition-colors hover:bg-muted/40",
        needsReview && "border-amber-500/40 bg-amber-500/[0.04]",
      )}
    >
      <StatusRail tone={workflowTone(bill.status, needsReview)} />
      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted">
        <FileText className="size-4 text-muted-foreground" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{bill.file_name}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{parent.title}</p>
      </div>
      <Amount
        cents={bill.amount_cents ?? parent.amount_cents}
        className="shrink-0 font-heading text-lg tracking-tight"
      />
    </Link>
  );
}
