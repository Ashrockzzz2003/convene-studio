import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { BedDouble, Pencil, Plus, RotateCw, SearchX, ShieldAlert, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { ConfirmDialog, SearchField, SectionLabel, StatusRail, ToneDot } from "@/components/desk/kit";
import { PoolOccupancyRow } from "@/components/stay/bits";
import {
  CreatePoolDialog,
  PoolFormDialog,
  RequestStayDialog,
} from "@/components/stay/dialogs";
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
  canStayPoolWrite,
  canStayRequest,
  needsStay,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { useDeletePool, useStayPools, useStaySelf } from "@/lib/stay/queries";
import {
  deskStats,
  groupPoolsByUrgency,
  matchesPool,
  selfStateLabel,
  stayWindowLabel,
} from "@/lib/stay/sections";
import type { Pool } from "@/lib/stay/types";
import { useDocumentTitle } from "@/lib/use-document-title";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/stay/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsStay(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: StayHomePage,
});

function StayHomePage() {
  useDocumentTitle("Stay");
  const user = useSession();
  return user ? <StayHome user={user} /> : null;
}

function StayHome({ user }: { user: User }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const canWrite = canStayPoolWrite(user);
  const canRequest = canStayRequest(user);
  const poolsQuery = useStayPools();
  const selfQuery = useStaySelf(true);
  const [query, setQuery] = useState(search.q ?? "");
  const [creating, setCreating] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [editing, setEditing] = useState<Pool | null>(null);
  const [deleting, setDeleting] = useState<Pool | null>(null);
  const removePool = useDeletePool();

  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/stay")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );

  const pools = poolsQuery.data ?? [];
  const filtered = useMemo(
    () => pools.filter((p) => matchesPool(p, search.q ?? "")),
    [pools, search.q],
  );
  const groups = useMemo(() => groupPoolsByUrgency(filtered), [filtered]);
  const stats = deskStats(pools);
  const self = selfQuery.data;
  const windowLabel = stayWindowLabel(self?.check_in_at, self?.check_out_at);

  return (
    <div className="stay-atmosphere relative min-h-[100dvh]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(15,118,110,0.12),_transparent_55%),linear-gradient(180deg,#0f172a08,_transparent_40%)]"
      />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 pb-28 sm:px-6 lg:py-10">
        <header className="flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[0.65rem] font-medium tracking-[0.18em] text-teal-800/80 uppercase dark:text-teal-300/80">
                Desk
                <span className="rounded-full bg-teal-900/10 px-1.5 py-0.5 tracking-wide text-teal-900/70 normal-case dark:bg-teal-300/15 dark:text-teal-200/80">
                  Early access
                </span>
              </p>
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Stay</h1>
              <p className="mt-1 max-w-md text-sm text-pretty text-muted-foreground">
                Beds, not bookings — still a work in progress, so expect rough edges.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 rounded-full"
              onClick={() => {
                void poolsQuery.refetch();
                void selfQuery.refetch();
              }}
              disabled={poolsQuery.isFetching || selfQuery.isFetching}
              aria-label="Refresh"
            >
              {poolsQuery.isFetching || selfQuery.isFetching ? <Spinner /> : <RotateCw />}
            </Button>
          </div>

          {self ? (
            <section className="overflow-hidden rounded-[1.75rem] border border-teal-900/10 bg-gradient-to-br from-slate-900 to-teal-950 text-slate-50 shadow-sm">
              <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
                <div className="min-w-0">
                  <p className="text-[0.65rem] font-medium tracking-[0.16em] text-teal-200/80 uppercase">
                    My stay
                  </p>
                  <p className="mt-1 font-heading text-2xl tracking-tight">
                    {selfStateLabel(self.state)}
                  </p>
                  {self.state === "ALLOTTED" ? (
                    <p className="mt-1 text-sm text-teal-100/80">
                      {[self.pool_name, self.room_number].filter(Boolean).join(" · ")}
                      {windowLabel ? ` · ${windowLabel}` : ""}
                    </p>
                  ) : self.state === "REQUESTED" ? (
                    <p className="mt-1 text-sm text-teal-100/80">
                      Waiting for a bed{windowLabel ? ` · ${windowLabel}` : ""}
                    </p>
                  ) : (
                    <p className="mt-1 text-sm text-teal-100/70">
                      Tell the desk when you need a room.
                    </p>
                  )}
                </div>
                {canRequest && self.state === "NOT_REQUESTED" ? (
                  <Button
                    type="button"
                    className="rounded-full bg-teal-50 text-slate-900 hover:bg-white"
                    onClick={() => setRequesting(true)}
                  >
                    Request stay
                  </Button>
                ) : null}
              </div>
            </section>
          ) : null}

          {!poolsQuery.isPending && pools.length > 0 ? (
            <p className="text-sm tabular-nums text-muted-foreground">
              {stats.openBeds} open bed{stats.openBeds === 1 ? "" : "s"} across {stats.pools} pool
              {stats.pools === 1 ? "" : "s"}
              {stats.filling ? ` · ${stats.filling} filling fast` : ""}
              {stats.full ? ` · ${stats.full} full` : ""}
            </p>
          ) : null}
        </header>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchField
            label="Search pools"
            value={query}
            onChange={(value) => {
              setQuery(value);
              writeQuery(value);
            }}
            placeholder="Search pools or rooms"
            className="flex-1"
          />
          {canWrite ? (
            <Button
              type="button"
              className="rounded-full"
              onClick={() => setCreating(true)}
            >
              <Plus data-icon="inline-start" />
              New pool
            </Button>
          ) : null}
        </div>

        {poolsQuery.isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-28 rounded-3xl" />
            <Skeleton className="h-28 rounded-3xl" />
          </div>
        ) : poolsQuery.error ? (
          <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>
                {poolsQuery.error instanceof ApiError && poolsQuery.error.failure === "forbidden"
                  ? "No access"
                  : "Couldn't load Stay"}
              </EmptyTitle>
              <EmptyDescription>
                {poolsQuery.error instanceof ApiError
                  ? poolsQuery.error.message
                  : "Try again in a moment."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button type="button" className="rounded-full" onClick={() => poolsQuery.refetch()}>
                Try again
              </Button>
            </EmptyContent>
          </Empty>
        ) : filtered.length === 0 ? (
          <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {search.q ? <SearchX /> : <BedDouble />}
              </EmptyMedia>
              <EmptyTitle>{search.q ? "No matches" : "No pools yet"}</EmptyTitle>
              <EmptyDescription>
                {search.q
                  ? "Try another search."
                  : canWrite
                    ? "Add a hostel or guest house to start filling beds."
                    : "Nothing to show yet."}
              </EmptyDescription>
            </EmptyHeader>
            {canWrite && !search.q ? (
              <EmptyContent>
                <Button type="button" className="rounded-full" onClick={() => setCreating(true)}>
                  New pool
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <div className="flex flex-col gap-6">
            {groups.map((group) => (
              <section key={group.status} className="flex flex-col gap-2">
                <SectionLabel>
                  <span className="inline-flex items-center gap-1.5">
                    <ToneDot tone={group.tone} />
                    {group.label}
                  </span>
                </SectionLabel>
                <div className="flex flex-col gap-2">
                  {group.items.map((pool) => (
                    <PoolRow
                      key={pool.id}
                      pool={pool}
                      canWrite={canWrite}
                      onEdit={() => setEditing(pool)}
                      onDelete={() => setDeleting(pool)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <CreatePoolDialog open={creating} onOpenChange={setCreating} />
      <PoolFormDialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        pool={editing}
      />
      <RequestStayDialog open={requesting} onOpenChange={setRequesting} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={deleting ? `Delete ${deleting.name}?` : "Delete pool?"}
        description="Removes the pool and its rooms. Guests must be unassigned first if the API rejects a full house."
        confirmLabel="Delete"
        pending={removePool.isPending}
        onConfirm={() => {
          if (!deleting) return;
          removePool.mutate(deleting.id, {
            onSuccess: () => {
              setDeleting(null);
              toast.success("Pool deleted");
            },
            onError: () => toast.error("Couldn't delete the pool"),
          });
        }}
      />
    </div>
  );
}

function PoolRow({
  pool,
  canWrite,
  onEdit,
  onDelete,
}: {
  pool: Pool;
  canWrite: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="relative flex overflow-hidden rounded-3xl border bg-card/90 backdrop-blur">
      <StatusRail
        tone={
          pool.status === "FULL"
            ? "danger"
            : pool.status === "FILLING_FAST"
              ? "attention"
              : "success"
        }
      />
      <Link
        to="/stay/pools/$poolId"
        params={{ poolId: pool.id }}
        className="min-w-0 flex-1 px-5 py-4 pl-6 transition-colors hover:bg-muted/40"
      >
        <PoolOccupancyRow pool={pool} />
      </Link>
      {canWrite ? (
        <div className="flex shrink-0 items-center gap-0.5 pr-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={`Edit ${pool.name}`}
            onClick={onEdit}
          >
            <Pencil />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={`Delete ${pool.name}`}
            onClick={onDelete}
          >
            <Trash2 />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
