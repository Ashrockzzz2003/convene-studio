import { useQuery } from "@tanstack/react-query";
import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import {
  BadgeCheck,
  Download,
  LayoutGrid,
  Mail,
  Phone,
  RotateCw,
  SearchX,
  ShieldAlert,
  Table2,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { ConfirmDialog, SearchField, SectionLabel } from "@/components/desk/kit";
import { EarningsPanel } from "@/components/users/earnings-panel";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { canStaffWriteAnywhere, needsStay, needsUsers } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { stayPoolsQuery } from "@/lib/stay/queries";
import { allotmentStatusLabel, flattenPoolRooms, stayWindowLabel } from "@/lib/stay/sections";
import { downloadEarningsCsv, formatRupees, paidForEmail, receiptsForEmail } from "@/lib/users/money";
import { useSyncRegistrations, useUsersRegistrations, useUsersRevenue } from "@/lib/users/queries";
import type { Registration, RegistrationStatus } from "@/lib/users/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

type RoomRef = { poolId: string; poolName: string; number: string };

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z.enum(["pending", "done"]).optional().catch(undefined),
  stay: z.enum(["with", "without"]).optional().catch(undefined),
  view: z.enum(["grid", "table"]).optional().catch(undefined),
  purpose: z.string().optional().catch(undefined),
  category: z.string().optional().catch(undefined),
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
  const canSync = user ? canStaffWriteAnywhere(user) : false;
  const showStayLinks = user ? needsStay(user) : false;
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
  const earningsQuery = useUsersRevenue(true);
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

  const people = regsQuery.data ?? [];
  const receipts = earningsQuery.data?.receipts ?? [];
  const visible = useMemo(() => {
    return people.filter((person) => {
      if (search.stay === "with" && !person.stay) return false;
      if (search.stay === "without" && person.stay) return false;
      if (search.category && (person.category || "Unknown") !== search.category) return false;
      if (
        search.purpose &&
        earningsQuery.data &&
        receiptsForEmail(receipts, person.email, search.purpose).length === 0
      ) {
        return false;
      }
      return true;
    });
  }, [people, receipts, earningsQuery.data, search.stay, search.category, search.purpose]);
  const view = search.view === "table" ? "table" : "grid";
  const pending = people.filter((p) => p.status === "pending").length;
  const done = people.filter((p) => p.status === "done").length;
  const forbidden = regsQuery.error instanceof ApiError && regsQuery.error.failure === "forbidden";

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="users" />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
        <header className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <DeskEyebrow accent="users" earlyAccess>
                Desk
              </DeskEyebrow>
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Registrations</h1>
              {!regsQuery.isPending ? (
                <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                  {people.length} registration{people.length === 1 ? "" : "s"} · {done} done ·{" "}
                  {pending} pending
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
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
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-full"
                onClick={() => {
                  void regsQuery.refetch();
                  void earningsQuery.refetch();
                  if (showStayLinks) void poolsQuery.refetch();
                }}
                disabled={regsQuery.isFetching}
                aria-label="Refresh list"
              >
                {regsQuery.isFetching ? <Spinner /> : <RotateCw />}
              </Button>
            </div>
          </div>
          <SearchField
            label="Search registrations"
            value={query}
            onChange={(value) => {
              setQuery(value);
              writeQuery(value);
            }}
            placeholder="Search by name, email, or transaction id…"
          />
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: undefined, label: "All" },
                { id: "done" as const, label: "Done" },
                { id: "pending" as const, label: "Pending" },
              ] as const
            ).map((opt) => {
              const selected = search.status === opt.id || (!search.status && opt.id === undefined);
              return (
                <Button
                  key={opt.label}
                  type="button"
                  size="sm"
                  variant={selected ? "default" : "outline"}
                  className="rounded-full"
                  onClick={() =>
                    navigate({
                      search: (s) => ({ ...s, status: opt.id }),
                      replace: true,
                    })
                  }
                >
                  {opt.label}
                </Button>
              );
            })}
            {(
              [
                { id: undefined, label: "Any stay" },
                { id: "with" as const, label: "With stay" },
                { id: "without" as const, label: "No stay" },
              ] as const
            ).map((opt) => {
              const selected = search.stay === opt.id || (!search.stay && opt.id === undefined);
              return (
                <Button
                  key={opt.label}
                  type="button"
                  size="sm"
                  variant={selected ? "default" : "outline"}
                  className="rounded-full"
                  onClick={() =>
                    navigate({
                      search: (s) => ({ ...s, stay: opt.id }),
                      replace: true,
                    })
                  }
                >
                  {opt.label}
                </Button>
              );
            })}
          </div>
        </header>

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
        />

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
              <EmptyTitle>{forbidden ? "No access" : "Couldn't load registrations"}</EmptyTitle>
              <EmptyDescription>
                {regsQuery.error instanceof ApiError
                  ? regsQuery.error.message
                  : "Try again in a moment."}
              </EmptyDescription>
            </EmptyHeader>
            {!forbidden ? (
              <EmptyContent>
                <Button type="button" className="rounded-full" onClick={() => regsQuery.refetch()}>
                  Try again
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : visible.length === 0 ? (
          <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {search.q || search.status || search.stay || search.purpose || search.category ? (
                  <SearchX />
                ) : (
                  <BadgeCheck />
                )}
              </EmptyMedia>
              <EmptyTitle>
                {search.q || search.status || search.stay || search.purpose || search.category
                  ? "No matches"
                  : "No registrations"}
              </EmptyTitle>
              <EmptyDescription>
                {search.q || search.status || search.stay || search.purpose || search.category
                  ? "Try another search or clear the filters."
                  : canSync
                    ? "Run Sync to pull conference registrations from ACM Compute."
                    : "Conference registrations from ACM Compute will show up here."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <SectionLabel count={visible.length}>People</SectionLabel>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  disabled={!earningsQuery.data}
                  onClick={() =>
                    downloadEarningsCsv(
                      (earningsQuery.data?.receipts ?? []).filter((receipt) => {
                        if (search.purpose && receipt.purpose !== search.purpose) return false;
                        if (search.category && (receipt.category || "Unknown") !== search.category) return false;
                        return visible.some(
                          (person) => person.email.trim().toLowerCase() === receipt.email.trim().toLowerCase(),
                        );
                      }),
                    )
                  }
                >
                  <Download />
                  CSV
                </Button>
              <div
                role="group"
                aria-label="View"
                className="flex shrink-0 rounded-full border bg-card/80 p-0.5"
              >
                {(
                  [
                    { id: "grid" as const, label: "Grid", icon: LayoutGrid },
                    { id: "table" as const, label: "Table", icon: Table2 },
                  ] as const
                ).map((opt) => {
                  const selected = view === opt.id;
                  const Icon = opt.icon;
                  return (
                    <Button
                      key={opt.id}
                      type="button"
                      size="sm"
                      variant={selected ? "default" : "ghost"}
                      className="h-8 gap-1.5 rounded-full px-2.5"
                      aria-pressed={selected}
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
                    </Button>
                  );
                })}
              </div>
              </div>
            </div>
            {view === "table" ? (
              <RegistrationsTable
                people={visible}
                roomsById={roomsById}
                showStayLink={showStayLinks}
                paidFor={(email) => paidForEmail(receipts, email, withGst, search.purpose)}
              />
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visible.map((person) => (
                  <RegistrationCard
                    key={person.email}
                    person={person}
                    room={person.stay ? roomsById.get(person.stay.room_id) : undefined}
                    showStayLink={showStayLinks}
                    paid={paidForEmail(receipts, person.email, withGst, search.purpose)}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      <ConfirmDialog
        open={syncOpen}
        onOpenChange={setSyncOpen}
        title="Sync with ACM Compute?"
        description="This syncs with ACM Compute 2026 registrations."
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

function RegistrationsTable({
  people,
  roomsById,
  showStayLink,
  paidFor,
}: {
  people: Registration[];
  roomsById: Map<string, RoomRef>;
  showStayLink: boolean;
  paidFor: (email: string) => number | null;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card/80 backdrop-blur">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Person</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Transaction</TableHead>
            <TableHead>Paid</TableHead>
            <TableHead>Stay</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {people.map((person) => (
            <TableRow key={person.email}>
              <TableCell className="whitespace-normal">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-medium">{person.name}</span>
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
              <TableCell className="max-w-[14rem] truncate tabular-nums text-muted-foreground">
                {person.registration_transaction_ids.length > 0
                  ? person.registration_transaction_ids.join(" · ")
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
  showStayLink,
  paid,
}: {
  person: Registration;
  room?: RoomRef;
  showStayLink: boolean;
  paid: number | null;
}) {
  return (
    <article className="flex flex-col gap-1.5 rounded-2xl border bg-card/80 px-3 py-2.5 shadow-sm backdrop-blur">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate font-medium leading-tight">{person.name}</h2>
          {person.category ? (
            <p className="truncate text-xs text-muted-foreground">{person.category}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusBadge status={person.status} />
          {paid != null ? (
            <p className="text-sm font-medium tabular-nums">{formatRupees(paid)}</p>
          ) : null}
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 text-xs text-muted-foreground">
        <a className="inline-flex min-w-0 items-center gap-1 hover:text-foreground hover:underline" href={`mailto:${person.email}`}>
          <Mail className="size-3 shrink-0" />
          <span className="truncate">{person.email}</span>
        </a>
        {person.phone ? (
          <a className="inline-flex min-w-0 items-center gap-1 hover:text-foreground hover:underline" href={`tel:${person.phone}`}>
            <Phone className="size-3 shrink-0" />
            <span className="truncate">{person.phone}</span>
          </a>
        ) : null}
      </div>
      <StayCell person={person} room={room} showStayLink={showStayLink} className="truncate text-xs" />
    </article>
  );
}
