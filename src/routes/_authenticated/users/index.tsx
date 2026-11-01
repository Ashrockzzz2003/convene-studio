import { useQuery } from "@tanstack/react-query";
import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import {
  BadgeCheck,
  ChevronDown,
  ChevronUp,
  Download,
  LayoutGrid,
  Mail,
  Phone,
  RotateCw,
  SearchX,
  ShieldAlert,
  Table2,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { ConfirmDialog, SearchField, SectionLabel } from "@/components/desk/kit";
import { EarningsPanel, RosterCountsPanel } from "@/components/users/earnings-panel";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  canRegistrationDetail,
  canRegistrationSync,
  needsStay,
  needsUsers,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { stayPoolsQuery } from "@/lib/stay/queries";
import { allotmentStatusLabel, flattenPoolRooms, stayWindowLabel } from "@/lib/stay/sections";
import { downloadEarningsCsv, formatRupees, paidForEmail, receiptsForEmail } from "@/lib/users/money";
import { useSyncRegistrations, useUsersRegistrations, useUsersRevenue } from "@/lib/users/queries";
import type { Registration, RegistrationStatus, RevenueReceipt } from "@/lib/users/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

type RoomRef = { poolId: string; poolName: string; number: string };

const EMPTY_PEOPLE: Registration[] = [];
const EMPTY_RECEIPTS: RevenueReceipt[] = [];

const SORTS = ["name", "status", "category", "paid", "stay"] as const;
type SortKey = (typeof SORTS)[number];

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z.enum(["pending", "done"]).optional().catch(undefined),
  stay: z.enum(["with", "without"]).optional().catch(undefined),
  view: z.enum(["grid", "table"]).optional().catch(undefined),
  purpose: z.string().optional().catch(undefined),
  category: z.string().optional().catch(undefined),
  sort: z.enum(SORTS).optional().catch(undefined),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/users/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsUsers(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: UsersPage,
});

function UsersPage() {
  useDocumentTitle("Registrations");
  const user = useSession();
  return user ? <RegistrationsList /> : null;
}

function RegistrationsList() {
  const user = useSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const canSync = user ? canRegistrationSync(user) : false;
  const showDetail = user ? canRegistrationDetail(user) : false;
  const showStayLinks = showDetail && user ? needsStay(user) : false;
  const [syncOpen, setSyncOpen] = useState(false);
  const [withGst, setWithGst] = useState(true);
  const [query, setQuery] = useState(search.q ?? "");
  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/users")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );
  const regsQuery = useUsersRegistrations(search.q, search.status);
  const earningsQuery = useUsersRevenue(showDetail);
  const poolsQuery = useQuery({ ...stayPoolsQuery(), enabled: showStayLinks });
  const sync = useSyncRegistrations();
  const roomsById = useMemo(() => {
    const map = new Map<string, RoomRef>();
    for (const item of flattenPoolRooms(poolsQuery.data ?? [])) {
      map.set(item.room.id, {
        poolId: item.pool.id,
        poolName: item.pool.name,
        number: item.room.number,
      });
    }
    return map;
  }, [poolsQuery.data]);

  const people = regsQuery.data ?? EMPTY_PEOPLE;
  const receipts = showDetail ? (earningsQuery.data?.receipts ?? EMPTY_RECEIPTS) : EMPTY_RECEIPTS;
  const roster = useMemo(() => {
    const byCategory = new Map<string, number>();
    const listed: Registration[] = [];
    for (const person of people) {
      if (showDetail && search.stay === "with" && !person.stay) continue;
      if (showDetail && search.stay === "without" && person.stay) continue;
      if (
        showDetail &&
        search.purpose &&
        earningsQuery.data &&
        receiptsForEmail(receipts, person.email, search.purpose).length === 0
      ) {
        continue;
      }
      const key = person.category || "Unknown";
      byCategory.set(key, (byCategory.get(key) ?? 0) + 1);
      if (!search.category || key === search.category) listed.push(person);
    }
    let total = 0;
    for (const count of byCategory.values()) total += count;
    return { counts: { total, byCategory }, visible: listed };
  }, [
    people,
    receipts,
    earningsQuery.data,
    showDetail,
    search.stay,
    search.purpose,
    search.category,
  ]);
  const { counts: categoryCounts, visible } = roster;
  const categoryOptions = useMemo(() => {
    const names = new Set(categoryCounts.byCategory.keys());
    if (showDetail) {
      for (const item of earningsQuery.data?.registration_by_category ?? []) {
        names.add(item.category || "Unknown");
      }
    }
    if (search.category) names.add(search.category);
    return [...names].toSorted(
      (a, b) =>
        (categoryCounts.byCategory.get(b) ?? 0) - (categoryCounts.byCategory.get(a) ?? 0) ||
        a.localeCompare(b),
    );
  }, [categoryCounts, earningsQuery.data?.registration_by_category, search.category, showDetail]);
  const view = search.view === "table" ? "table" : "grid";
  const sort = search.sort ?? "name";
  const dir = search.dir ?? "asc";
  const tablePeople = useMemo(() => {
    if (view !== "table") return visible;
    const factor = dir === "asc" ? 1 : -1;
    const paidFor = (email: string) =>
      showDetail ? paidForEmail(receipts, email, withGst, search.purpose) : null;
    const effectiveSort =
      !showDetail && (sort === "paid" || sort === "stay") ? "name" : sort;
    return visible.toSorted((a, b) =>
      comparePeople(a, b, effectiveSort, factor, roomsById, paidFor),
    );
  }, [view, visible, sort, dir, roomsById, receipts, withGst, search.purpose, showDetail]);
  const pending = people.filter((p) => p.status === "pending").length;
  const done = people.filter((p) => p.status === "done").length;
  const forbidden = regsQuery.error instanceof ApiError && regsQuery.error.failure === "forbidden";
  const snapshotMissing =
    regsQuery.error instanceof ApiError && regsQuery.error.failure === "unavailable";

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="users" />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
        <header className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <DeskEyebrow accent="users">Desk</DeskEyebrow>
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Registrations</h1>
              {!regsQuery.isPending ? (
                <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                  {people.length} registration{people.length === 1 ? "" : "s"} · {done} done ·{" "}
                  {pending} pending
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {regsQuery.dataUpdatedAt ? <UpdatedAgo at={regsQuery.dataUpdatedAt} /> : null}
              {canSync ? (
                <Button
                  type="button"
                  className="rounded-full"
                  disabled={sync.isPending}
                  onClick={() => setSyncOpen(true)}
                >
                  {sync.isPending ? <Spinner data-icon="inline-start" /> : <RotateCw data-icon="inline-start" />}
                  Sync
                </Button>
              ) : null}
            </div>
          </div>
        </header>

        {showDetail ? (
          <EarningsPanel
            revenue={earningsQuery.data}
            loading={earningsQuery.isPending}
            error={earningsQuery.error}
            withGst={withGst}
            onWithGst={setWithGst}
            purpose={search.purpose}
            category={search.category}
            onPurpose={(purpose) =>
              navigate({ search: (s) => ({ ...s, purpose }), replace: true })
            }
            onCategory={(category) =>
              navigate({ search: (s) => ({ ...s, category }), replace: true })
            }
            counts={categoryCounts}
          />
        ) : (
          <RosterCountsPanel
            loading={regsQuery.isPending}
            error={regsQuery.error}
            counts={categoryCounts}
            done={done}
            pending={pending}
            category={search.category}
            onCategory={(category) =>
              navigate({ search: (s) => ({ ...s, category }), replace: true })
            }
          />
        )}

        <section className="flex flex-col gap-3">
          <SectionLabel count={regsQuery.isPending ? undefined : visible.length}>People</SectionLabel>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <SearchField
              label="Search registrations"
              value={query}
              onChange={(value) => {
                setQuery(value);
                writeQuery(value);
              }}
              placeholder={
                showDetail
                  ? "Search by name, email, or transaction id…"
                  : "Search by name, email, or category…"
              }
              className="min-w-0 lg:flex-1"
            />
            <div className="flex flex-wrap items-center gap-2">
              <FilterMenu
                label="Status"
                value={search.status === "done" ? "Done" : search.status === "pending" ? "Pending" : "All"}
                current={search.status ?? ""}
                options={[
                  { id: "", label: "All" },
                  { id: "done", label: "Done" },
                  { id: "pending", label: "Pending" },
                ]}
                onChange={(value) =>
                  navigate({
                    search: (s) => ({
                      ...s,
                      status: value === "done" || value === "pending" ? value : undefined,
                    }),
                    replace: true,
                  })
                }
              />
              {showDetail ? (
                <FilterMenu
                  label="Stay"
                  value={
                    search.stay === "with" ? "With stay" : search.stay === "without" ? "No stay" : "Any"
                  }
                  current={search.stay ?? ""}
                  options={[
                    { id: "", label: "Any" },
                    { id: "with", label: "With stay" },
                    { id: "without", label: "No stay" },
                  ]}
                  onChange={(value) =>
                    navigate({
                      search: (s) => ({
                        ...s,
                        stay: value === "with" || value === "without" ? value : undefined,
                      }),
                      replace: true,
                    })
                  }
                />
              ) : null}
              <FilterMenu
                label="User type"
                value={search.category ?? "All"}
                current={search.category ?? ""}
                options={[
                  { id: "", label: "All" },
                  ...categoryOptions.map((name) => ({ id: name, label: name })),
                ]}
                onChange={(value) =>
                  navigate({
                    search: (s) => ({ ...s, category: value || undefined }),
                    replace: true,
                  })
                }
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-h-7 flex-wrap items-center gap-1.5">
              {search.status ? (
                <FilterChip
                  label={search.status === "done" ? "Done" : "Pending"}
                  onClear={() => navigate({ search: (s) => ({ ...s, status: undefined }), replace: true })}
                />
              ) : null}
              {showDetail && search.stay ? (
                <FilterChip
                  label={search.stay === "with" ? "With stay" : "No stay"}
                  onClear={() => navigate({ search: (s) => ({ ...s, stay: undefined }), replace: true })}
                />
              ) : null}
              {showDetail && search.purpose ? (
                <FilterChip
                  label={paymentLabel(search.purpose)}
                  onClear={() => navigate({ search: (s) => ({ ...s, purpose: undefined }), replace: true })}
                />
              ) : null}
              {search.category ? (
                <FilterChip
                  label={search.category}
                  onClear={() => navigate({ search: (s) => ({ ...s, category: undefined }), replace: true })}
                />
              ) : null}
            </div>
            <div className="ml-auto flex items-center gap-2">
              {showDetail ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-lg"
                  disabled={!earningsQuery.data}
                  onClick={() =>
                    downloadEarningsCsv(
                      (earningsQuery.data?.receipts ?? []).filter((receipt) => {
                        if (search.purpose && receipt.purpose !== search.purpose) return false;
                        if (search.category && (receipt.category || "Unknown") !== search.category)
                          return false;
                        return visible.some(
                          (person) =>
                            person.email.trim().toLowerCase() === receipt.email.trim().toLowerCase(),
                        );
                      }),
                    )
                  }
                >
                  <Download />
                  Export CSV
                </Button>
              ) : null}
              <div aria-label="View" className="inline-flex rounded-lg bg-muted p-0.5">
                {(
                  [
                    { id: "grid" as const, label: "Grid", icon: LayoutGrid },
                    { id: "table" as const, label: "Table", icon: Table2 },
                  ] as const
                ).map((opt) => {
                  const selected = view === opt.id;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium",
                        selected
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      onClick={() =>
                        navigate({
                          search: (s) => ({
                            ...s,
                            view: opt.id === "grid" ? undefined : opt.id,
                          }),
                          replace: true,
                        })
                      }
                    >
                      <Icon className="size-3.5" />
                      <span className="hidden sm:inline">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

        {regsQuery.isPending ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        ) : regsQuery.error ? (
          <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {forbidden ? <ShieldAlert /> : <Users />}
              </EmptyMedia>
              <EmptyTitle>
                {forbidden
                  ? "No access"
                  : snapshotMissing
                    ? "Snapshot not ready"
                    : "Couldn't load registrations"}
              </EmptyTitle>
              <EmptyDescription>
                {regsQuery.error instanceof ApiError
                  ? regsQuery.error.message
                  : "Try again in a moment."}
              </EmptyDescription>
            </EmptyHeader>
            {!forbidden ? (
              <EmptyContent>
                {snapshotMissing && canSync ? (
                  <Button type="button" className="rounded-full" onClick={() => setSyncOpen(true)}>
                    Sync now
                  </Button>
                ) : (
                  <Button type="button" className="rounded-full" onClick={() => regsQuery.refetch()}>
                    Try again
                  </Button>
                )}
              </EmptyContent>
            ) : null}
          </Empty>
        ) : visible.length === 0 ? (
          <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {search.q ||
                search.status ||
                (showDetail && search.stay) ||
                (showDetail && search.purpose) ||
                search.category ? (
                  <SearchX />
                ) : (
                  <BadgeCheck />
                )}
              </EmptyMedia>
              <EmptyTitle>
                {search.q ||
                search.status ||
                (showDetail && search.stay) ||
                (showDetail && search.purpose) ||
                search.category
                  ? "No matches"
                  : "No registrations"}
              </EmptyTitle>
              <EmptyDescription>
                {search.q ||
                search.status ||
                (showDetail && search.stay) ||
                (showDetail && search.purpose) ||
                search.category
                  ? "Try another search or clear the filters."
                  : canSync
                    ? "Run Sync to refresh the conference snapshot from ACM."
                    : "A Registrations admin syncs the roster."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : view === "table" ? (
              <RegistrationsTable
                people={tablePeople}
                roomsById={roomsById}
                showDetail={showDetail}
                showStayLink={showStayLinks}
                paidFor={(email) =>
                  showDetail ? paidForEmail(receipts, email, withGst, search.purpose) : null
                }
                sort={sort}
                dir={dir}
                onSort={(column) => {
                  if (!showDetail && (column === "paid" || column === "stay")) return;
                  const nextDir = sort === column && dir === "asc" ? "desc" : "asc";
                  navigate({
                    search: (s) => ({
                      ...s,
                      sort: column === "name" && nextDir === "asc" ? undefined : column,
                      dir: nextDir === "asc" ? undefined : nextDir,
                    }),
                    replace: true,
                  });
                }}
              />
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visible.map((person) => (
                  <RegistrationCard
                    key={person.email}
                    person={person}
                    room={showDetail && person.stay ? roomsById.get(person.stay.room_id) : undefined}
                    showDetail={showDetail}
                    showStayLink={showStayLinks}
                    paid={
                      showDetail
                        ? paidForEmail(receipts, person.email, withGst, search.purpose)
                        : null
                    }
                  />
                ))}
              </div>
        )}
        </section>
      </div>

      <ConfirmDialog
        open={syncOpen}
        onOpenChange={setSyncOpen}
        title="Refresh the registrations snapshot?"
        description="Pulls the latest ACM Compute roster and revenue into Convene. List and earnings keep showing the previous snapshot if this fails."
        confirmLabel="Sync now"
        cancelLabel="Cancel"
        destructive={false}
        pending={sync.isPending}
        onConfirm={() => {
          void sync
            .mutateAsync()
            .then((report) => {
              setSyncOpen(false);
              toast.success(
                `Synced ${report.total} registration${report.total === 1 ? "" : "s"} · ${report.done} done · ${report.pending} pending`,
              );
            })
            .catch((err: unknown) => {
              toast.error(err instanceof ApiError ? err.message : "Sync failed");
            });
        }}
      />
    </div>
  );
}

function statusLabel(status: RegistrationStatus) {
  return status === "done" ? "Done" : "Pending";
}

function StatusBadge({ status }: { status: RegistrationStatus }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase",
        status === "done"
          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
          : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
      )}
    >
      {statusLabel(status)}
    </span>
  );
}

function TableStayAction({
  person,
  room,
  showStayLink,
}: {
  person: Registration;
  room?: RoomRef;
  showStayLink: boolean;
}) {
  if (!person.stay) {
    return <span className="text-muted-foreground">—</span>;
  }
  if (showStayLink && room) {
    return (
      <Button
        size="sm"
        variant="outline"
        className="rounded-full"
        render={
          <Link
            to="/stay/pools/$poolId/rooms/$roomId"
            params={{ poolId: room.poolId, roomId: person.stay.room_id }}
          />
        }
      >
        View stay
      </Button>
    );
  }
  return (
    <span className="text-muted-foreground">{allotmentStatusLabel(person.stay.status)}</span>
  );
}

function StayCell({
  person,
  room,
  showStayLink,
  className,
}: {
  person: Registration;
  room?: RoomRef;
  showStayLink: boolean;
  className?: string;
}) {
  if (!person.stay) {
    return <span className={cn("text-muted-foreground", className)}>No stay</span>;
  }
  const windowLabel = stayWindowLabel(person.stay.check_in_at, person.stay.check_out_at);
  if (showStayLink && room) {
    return (
      <Link
        to="/stay/pools/$poolId/rooms/$roomId"
        params={{ poolId: room.poolId, roomId: person.stay.room_id }}
        className={cn("text-indigo-700 underline-offset-2 hover:underline dark:text-indigo-300", className)}
      >
        {room.poolName} · {room.number}
        {windowLabel ? ` · ${windowLabel}` : ""}
        {` · ${allotmentStatusLabel(person.stay.status)}`}
      </Link>
    );
  }
  return (
    <span className={cn("text-muted-foreground", className)}>
      Stay {allotmentStatusLabel(person.stay.status)}
      {windowLabel ? ` · ${windowLabel}` : ""}
    </span>
  );
}

function comparePeople(
  a: Registration,
  b: Registration,
  sort: SortKey,
  factor: number,
  roomsById: Map<string, RoomRef>,
  paidFor: (email: string) => number | null,
) {
  let primary = 0;
  if (sort === "name") {
    primary = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  } else if (sort === "status") {
    primary = a.status.localeCompare(b.status);
  } else if (sort === "category") {
    primary = (a.category || "Unknown").localeCompare(b.category || "Unknown", undefined, {
      sensitivity: "base",
    });
  } else if (sort === "paid") {
    const ap = paidFor(a.email);
    const bp = paidFor(b.email);
    if (ap == null && bp == null) primary = 0;
    else if (ap == null) return 1;
    else if (bp == null) return -1;
    else primary = ap - bp;
  } else {
    const aStay = a.stay ? 0 : 1;
    const bStay = b.stay ? 0 : 1;
    primary = aStay - bStay;
    if (primary === 0) primary = staySortLabel(a, roomsById).localeCompare(staySortLabel(b, roomsById), undefined, {
      sensitivity: "base",
      numeric: true,
    });
  }
  if (primary !== 0) return primary * factor;
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    || a.email.localeCompare(b.email, undefined, { sensitivity: "base" });
}

function staySortLabel(person: Registration, roomsById: Map<string, RoomRef>) {
  if (!person.stay) return "";
  const room = roomsById.get(person.stay.room_id);
  if (room) return `${room.poolName} · ${room.number}`;
  return allotmentStatusLabel(person.stay.status);
}

function SortHead({
  label,
  column,
  sort,
  dir,
  onSort,
}: {
  label: string;
  column: SortKey;
  sort: SortKey;
  dir: "asc" | "desc";
  onSort: (column: SortKey) => void;
}) {
  const active = sort === column;
  const Icon = dir === "asc" ? ChevronUp : ChevronDown;
  return (
    <TableHead aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" className="inline-flex items-center gap-0.5 text-left" onClick={() => onSort(column)}>
        {label}
        {active ? <Icon className="size-3.5 shrink-0 opacity-60" aria-hidden /> : null}
      </button>
    </TableHead>
  );
}

function RegistrationsTable({
  people,
  roomsById,
  showDetail,
  showStayLink,
  paidFor,
  sort,
  dir,
  onSort,
}: {
  people: Registration[];
  roomsById: Map<string, RoomRef>;
  showDetail: boolean;
  showStayLink: boolean;
  paidFor: (email: string) => number | null;
  sort: SortKey;
  dir: "asc" | "desc";
  onSort: (column: SortKey) => void;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card/80 backdrop-blur">
      <Table>
        <TableHeader>
          <TableRow>
            <SortHead label="Person" column="name" sort={sort} dir={dir} onSort={onSort} />
            <SortHead label="Status" column="status" sort={sort} dir={dir} onSort={onSort} />
            <SortHead label="Category" column="category" sort={sort} dir={dir} onSort={onSort} />
            {showDetail ? (
              <>
                <TableHead>Transaction</TableHead>
                <SortHead label="Paid" column="paid" sort={sort} dir={dir} onSort={onSort} />
                <SortHead label="Stay" column="stay" sort={sort} dir={dir} onSort={onSort} />
              </>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {people.map((person) => (
            <TableRow key={person.email}>
              <TableCell className="whitespace-normal">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-medium">{displayName(person.name)}</span>
                  <a
                    className="truncate text-muted-foreground hover:text-foreground hover:underline"
                    href={`mailto:${person.email}`}
                  >
                    {person.email}
                  </a>
                  {person.phone ? (
                    <a
                      className="truncate text-muted-foreground hover:text-foreground hover:underline"
                      href={`tel:${person.phone}`}
                    >
                      {person.phone}
                    </a>
                  ) : null}
                </div>
              </TableCell>
              <TableCell>
                <StatusBadge status={person.status} />
              </TableCell>
              <TableCell className="max-w-[12rem] truncate text-muted-foreground">
                {person.category || "—"}
              </TableCell>
              {showDetail ? (
                <>
                  <TableCell className="max-w-[14rem] truncate tabular-nums text-muted-foreground">
                    {(person.registration_transaction_ids?.length ?? 0) > 0
                      ? person.registration_transaction_ids!.join(" · ")
                      : "—"}
                  </TableCell>
                  <TableCell className="font-medium tabular-nums">
                    {paidFor(person.email) == null ? "—" : formatRupees(paidFor(person.email)!)}
                  </TableCell>
                  <TableCell>
                    <TableStayAction
                      person={person}
                      room={person.stay ? roomsById.get(person.stay.room_id) : undefined}
                      showStayLink={showStayLink}
                    />
                  </TableCell>
                </>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function RegistrationCard({
  person,
  room,
  showDetail,
  showStayLink,
  paid,
}: {
  person: Registration;
  room?: RoomRef;
  showDetail: boolean;
  showStayLink: boolean;
  paid: number | null;
}) {
  const amount = paid == null ? "₹—" : formatRupees(paid);
  return (
    <article className="flex flex-col rounded-2xl border bg-card/80 shadow-sm backdrop-blur">
      <div className="flex items-start justify-between gap-2 px-3 pt-2.5">
        <div className="min-w-0">
          <h2 className="truncate font-medium leading-tight">{displayName(person.name)}</h2>
          <p className="truncate text-xs text-muted-foreground">{person.category || "—"}</p>
        </div>
        <StatusBadge status={person.status} />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-3 py-2 text-xs text-muted-foreground">
        <a className="inline-flex min-w-0 items-center gap-1 hover:text-foreground hover:underline" href={`mailto:${person.email}`}>
          <Mail className="size-3 shrink-0" />
          <span className="truncate">{person.email}</span>
        </a>
        {person.phone ? (
          <a className="inline-flex min-w-0 items-center gap-1 hover:text-foreground hover:underline" href={`tel:${person.phone}`}>
            <Phone className="size-3 shrink-0" />
            <span className="truncate">{person.phone}</span>
          </a>
        ) : (
          <span className="invisible">—</span>
        )}
      </div>
      {showDetail ? (
        <div className="mt-auto flex items-center justify-between gap-2 border-t px-3 py-2 text-xs">
          <StayCell person={person} room={room} showStayLink={showStayLink} className="min-w-0 truncate" />
          <p className={cn("shrink-0 font-medium tabular-nums", paid == null && "text-muted-foreground")}>
            {amount}
          </p>
        </div>
      ) : null}
    </article>
  );
}

function displayName(name: string) {
  return name.toLocaleLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (_, boundary: string, letter: string) => {
    return boundary + letter.toLocaleUpperCase();
  });
}

function paymentLabel(purpose: string) {
  if (purpose === "registration") return "Registration";
  if (purpose === "accommodation") return "Accommodation";
  if (!purpose) return "Other";
  return purpose.charAt(0).toUpperCase() + purpose.slice(1);
}

function formatAgo(at: number) {
  const minutes = Math.max(0, Math.round((Date.now() - at) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

function UpdatedAgo({ at }: { at: number }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((tick) => tick + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return <span className="text-xs tabular-nums text-muted-foreground">Updated {formatAgo(at)}</span>;
}

function FilterMenu({
  label,
  value,
  current,
  options,
  onChange,
}: {
  label: string;
  value: string;
  current: string;
  options: { id: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card/80 px-2.5 text-sm shadow-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted">
        <span className="text-muted-foreground">{label}</span>
        <span className="max-w-36 truncate">{value}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 min-w-44">
        <DropdownMenuRadioGroup value={current} onValueChange={onChange}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.id || "all"} value={option.id}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs"
    >
      {label}
      <X className="size-3 text-muted-foreground" />
      <span className="sr-only">Remove {label}</span>
    </button>
  );
}
