import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { BedDouble, Plus, RotateCw, SearchX, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { ConfirmDialog, SearchField, SectionLabel } from "@/components/desk/kit";
import { DeskEyebrow } from "@/components/desk/atmosphere";
import {
  RoomFiltersBar,
  StayOccupancyHelp,
  StayPoolHeader,
  StayRoomGrid,
  StayRoomRow,
} from "@/components/stay/bits";
import {
  AssignGuestDialog,
  CreatePoolDialog,
  MoveRoomDialog,
  PoolFormDialog,
  RequestStayDialog,
  RoomFormDialog,
} from "@/components/stay/dialogs";
import { ProvisionalPasswordDialog } from "@/components/transport/provisional-password-dialog";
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
  canStayAllot,
  canStayMoveRoom,
  canStayPoolWrite,
  canStayRequest,
  canStayRoomWrite,
  needsStay,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { useDeletePool, useDeleteRoom, useStayPools, useStaySelf } from "@/lib/stay/queries";
import {
  deskStats,
  emptyRoomListFilters,
  filterPoolRooms,
  flattenPoolRooms,
  groupPoolRooms,
  poolDisplayName,
  type RoomListFilters,
  roomListFiltersActive,
  selfStateLabel,
  sortPoolRooms,
  stayWindowLabel,
} from "@/lib/stay/sections";
import { availableBeds, type Pool, type Room } from "@/lib/stay/types";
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
  const canWritePool = canStayPoolWrite(user);
  const canWriteRoom = canStayRoomWrite(user);
  const canAllot = canStayAllot(user);
  const canMoveRoom = canStayMoveRoom(user);
  const canRequest = canStayRequest(user);
  const poolsQuery = useStayPools();
  const selfQuery = useStaySelf(canRequest);
  const [query, setQuery] = useState(search.q ?? "");
  const [filters, setFilters] = useState<RoomListFilters>(emptyRoomListFilters);
  const [creating, setCreating] = useState(false);
  const [addingRoom, setAddingRoom] = useState(false);
  const [addingForPoolId, setAddingForPoolId] = useState<string | undefined>();
  const [requesting, setRequesting] = useState(false);
  const [editingPool, setEditingPool] = useState<Pool | null>(null);
  const [deletingPool, setDeletingPool] = useState<Pool | null>(null);
  const [editingRoom, setEditingRoom] = useState<{ pool: Pool; room: Room } | null>(null);
  const [deletingRoom, setDeletingRoom] = useState<{ pool: Pool; room: Room } | null>(null);
  const [assigning, setAssigning] = useState<{ pool: Pool; room: Room } | null>(null);
  const [movingRoom, setMovingRoom] = useState<{ pool: Pool; room: Room } | null>(null);
  const [otp, setOtp] = useState<{ name: string; password: string } | null>(null);
  /** Pool ids the user has collapsed; missing = expanded. */
  const [collapsedPools, setCollapsedPools] = useState<Set<string>>(() => new Set());
  const removeRoom = useDeleteRoom(deletingRoom?.pool.id ?? "");
  const removePool = useDeletePool();

  function togglePoolCollapsed(poolId: string) {
    setCollapsedPools((prev) => {
      const next = new Set(prev);
      if (next.has(poolId)) next.delete(poolId);
      else next.add(poolId);
      return next;
    });
  }

  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/stay")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );

  const pools = poolsQuery.data ?? [];
  const allRooms = useMemo(() => flattenPoolRooms(pools), [pools]);
  const visibleRooms = useMemo(
    () => sortPoolRooms(filterPoolRooms(allRooms, filters, search.q ?? "")),
    [allRooms, filters, search.q],
  );
  const roomGroups = useMemo(() => groupPoolRooms(visibleRooms), [visibleRooms]);
  const filtering = roomListFiltersActive(filters) || !!(search.q ?? "").trim();
  const emptyPools = useMemo(() => pools.filter((p) => p.rooms.length === 0), [pools]);
  const stats = deskStats(pools);
  const self = selfQuery.data;
  const windowLabel = stayWindowLabel(self?.check_in_at, self?.check_out_at);

  return (
    <div className="stay-atmosphere relative min-h-[100dvh]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(15,118,110,0.12),_transparent_55%),linear-gradient(180deg,#0f172a08,_transparent_40%)]"
      />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
        <header className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <DeskEyebrow accent="stay" earlyAccess>
                Desk
              </DeskEyebrow>
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Stay</h1>
              {!poolsQuery.isPending && pools.length > 0 ? (
                <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                  {stats.openBeds} open spot{stats.openBeds === 1 ? "" : "s"} ·{" "}
                  {allRooms.length} room{allRooms.length === 1 ? "" : "s"} · {stats.pools}{" "}
                  pool{stats.pools === 1 ? "" : "s"}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              {canAllot || canWriteRoom ? <StayOccupancyHelp /> : null}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-full"
                onClick={() => {
                  void poolsQuery.refetch();
                  if (canRequest) void selfQuery.refetch();
                }}
                disabled={poolsQuery.isFetching || (canRequest && selfQuery.isFetching)}
                aria-label="Refresh"
              >
                {poolsQuery.isFetching || selfQuery.isFetching ? <Spinner /> : <RotateCw />}
              </Button>
            </div>
          </div>

          {canRequest && self ? (
            <section className="overflow-hidden rounded-[1.75rem] border border-teal-900/10 bg-gradient-to-br from-slate-900 to-teal-950 text-slate-50 shadow-sm">
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
                <div className="min-w-0">
                  <p className="text-[0.65rem] font-medium tracking-[0.16em] text-teal-200/80 uppercase">
                    My stay
                  </p>
                  <p className="mt-1 font-heading text-xl tracking-tight">
                    {selfStateLabel(self.state)}
                  </p>
                  {self.state === "ALLOTTED" ? (
                    <p className="mt-1 text-sm text-teal-100/80">
                      {[self.pool_name, self.room_number].filter(Boolean).join(" · ")}
                      {windowLabel ? ` · ${windowLabel}` : ""}
                    </p>
                  ) : self.state === "REQUESTED" ? (
                    <p className="mt-1 text-sm text-teal-100/80">
                      Waiting for a room{windowLabel ? ` · ${windowLabel}` : ""}
                    </p>
                  ) : (
                    <p className="mt-1 text-sm text-teal-100/70">
                      Tell the desk when you need a room.
                    </p>
                  )}
                </div>
                {self.state === "NOT_REQUESTED" ? (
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
        </header>

        {poolsQuery.isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-11 rounded-full" />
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
        ) : pools.length === 0 ? (
          <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BedDouble />
              </EmptyMedia>
              <EmptyTitle>No pools yet</EmptyTitle>
              <EmptyDescription>
                {canWritePool
                  ? "Add a hostel or guest house, then its rooms."
                  : "Nothing to show yet."}
              </EmptyDescription>
            </EmptyHeader>
            {canWritePool ? (
              <EmptyContent>
                <Button type="button" className="rounded-full" onClick={() => setCreating(true)}>
                  New pool
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <SearchField
                  label="Search rooms"
                  value={query}
                  onChange={(value) => {
                    setQuery(value);
                    writeQuery(value);
                  }}
                  placeholder="Search by room, guest, or pool…"
                  className="flex-1"
                />
                {canWriteRoom ? (
                  <Button
                    type="button"
                    className="rounded-full"
                    onClick={() => {
                      setAddingForPoolId(undefined);
                      setAddingRoom(true);
                    }}
                  >
                    <Plus data-icon="inline-start" />
                    Add room
                  </Button>
                ) : null}
                {canWritePool ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setCreating(true)}
                  >
                    New pool
                  </Button>
                ) : null}
              </div>

              {allRooms.length > 0 || pools.length > 1 ? (
                <RoomFiltersBar filters={filters} onChange={setFilters} pools={pools} />
              ) : null}
            </div>

            <SectionLabel count={filtering ? visibleRooms.length : allRooms.length}>
              Rooms
            </SectionLabel>

            {allRooms.length === 0 ? (
              <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <BedDouble />
                  </EmptyMedia>
                  <EmptyTitle>No rooms yet</EmptyTitle>
                  <EmptyDescription>
                    {canWriteRoom
                      ? "Add a room to one of your pools."
                      : "Nothing to show yet."}
                  </EmptyDescription>
                </EmptyHeader>
                {canWriteRoom ? (
                  <EmptyContent>
                    <Button
                      type="button"
                      className="rounded-full"
                      onClick={() => setAddingRoom(true)}
                    >
                      <Plus data-icon="inline-start" />
                      Add room
                    </Button>
                  </EmptyContent>
                ) : null}
              </Empty>
            ) : visibleRooms.length === 0 ? (
              <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SearchX />
                  </EmptyMedia>
                  <EmptyTitle>No matches</EmptyTitle>
                  <EmptyDescription>
                    Try another search or clear filters.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => {
                      setFilters(emptyRoomListFilters());
                      setQuery("");
                      writeQuery("");
                    }}
                  >
                    Clear
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <div className="flex flex-col gap-6">
                {roomGroups.map(({ pool, rooms }) => {
                  const openSpots = rooms.reduce((n, room) => n + availableBeds(room), 0);
                  const expanded = !collapsedPools.has(pool.id);
                  return (
                    <section key={pool.id} className="flex flex-col gap-2">
                      <StayPoolHeader
                        pool={pool}
                        roomCount={rooms.length}
                        openSpots={openSpots}
                        expanded={expanded}
                        onToggle={() => togglePoolCollapsed(pool.id)}
                        canWritePool={canWritePool}
                        canWriteRoom={canWriteRoom}
                        onEdit={() => setEditingPool(pool)}
                        onAddRoom={() => {
                          setAddingForPoolId(pool.id);
                          setAddingRoom(true);
                        }}
                        onDelete={() => setDeletingPool(pool)}
                      />
                      {expanded ? (
                        <StayRoomGrid>
                          {rooms.map((room) => (
                            <StayRoomRow
                              key={room.id}
                              pool={pool}
                              room={room}
                              canWrite={canWriteRoom}
                              canAllot={canAllot}
                              canMove={canMoveRoom && pools.length > 1}
                              onAssign={() => setAssigning({ pool, room })}
                              onEdit={() => setEditingRoom({ pool, room })}
                              onDelete={() => setDeletingRoom({ pool, room })}
                              onMove={() => setMovingRoom({ pool, room })}
                            />
                          ))}
                        </StayRoomGrid>
                      ) : null}
                    </section>
                  );
                })}
              </div>
            )}

            {allRooms.length > 0 && emptyPools.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                Empty pools:{" "}
                {emptyPools.map((pool, i) => (
                  <span key={pool.id}>
                    {i > 0 ? ", " : null}
                    <Link
                      to="/stay/pools/$poolId"
                      params={{ poolId: pool.id }}
                      className="underline-offset-2 hover:text-foreground hover:underline"
                    >
                      {poolDisplayName(pool.name)}
                    </Link>
                  </span>
                ))}
              </p>
            ) : null}
          </section>
        )}
      </div>

      <CreatePoolDialog open={creating} onOpenChange={setCreating} />
      <RequestStayDialog open={requesting} onOpenChange={setRequesting} />
      <PoolFormDialog
        open={!!editingPool}
        onOpenChange={(open) => {
          if (!open) setEditingPool(null);
        }}
        pool={editingPool}
      />
      <RoomFormDialog
        open={addingRoom}
        onOpenChange={(open) => {
          setAddingRoom(open);
          if (!open) setAddingForPoolId(undefined);
        }}
        poolId={
          addingForPoolId ??
          filters.poolId ??
          (pools.length === 1 ? pools[0]?.id : undefined)
        }
        pools={pools}
      />
      <RoomFormDialog
        open={!!editingRoom}
        onOpenChange={(open) => {
          if (!open) setEditingRoom(null);
        }}
        poolId={editingRoom?.pool.id}
        room={editingRoom?.room}
      />
      <AssignGuestDialog
        open={!!assigning}
        onOpenChange={(open) => {
          if (!open) setAssigning(null);
        }}
        poolId={assigning?.pool.id ?? ""}
        roomId={assigning?.room.id ?? ""}
        onProvisioned={(name, password) => setOtp({ name, password })}
      />
      <MoveRoomDialog
        open={!!movingRoom}
        onOpenChange={(open) => {
          if (!open) setMovingRoom(null);
        }}
        sourcePoolId={movingRoom?.pool.id ?? ""}
        room={movingRoom?.room ?? null}
        pools={pools}
      />
      <ProvisionalPasswordDialog
        open={!!otp}
        onOpenChange={(open) => {
          if (!open) setOtp(null);
        }}
        guestName={otp?.name ?? ""}
        password={otp?.password ?? ""}
      />
      <ConfirmDialog
        open={!!deletingRoom}
        onOpenChange={(open) => {
          if (!open) setDeletingRoom(null);
        }}
        title={deletingRoom ? `Delete room ${deletingRoom.room.number}?` : "Delete room?"}
        description="Only empty rooms can be removed."
        confirmLabel="Delete"
        pending={removeRoom.isPending}
        onConfirm={() => {
          if (!deletingRoom) return;
          removeRoom.mutate(deletingRoom.room.id, {
            onSuccess: () => {
              setDeletingRoom(null);
              toast.success("Room deleted");
            },
            onError: () => toast.error("Couldn't delete — unassign guests first"),
          });
        }}
      />
      <ConfirmDialog
        open={!!deletingPool}
        onOpenChange={(open) => {
          if (!open) setDeletingPool(null);
        }}
        title={
          deletingPool
            ? `Delete ${poolDisplayName(deletingPool.name)}?`
            : "Delete pool?"
        }
        description="Only empty pools can be removed. Unassign guests and delete rooms first."
        confirmLabel="Delete"
        pending={removePool.isPending}
        onConfirm={() => {
          if (!deletingPool) return;
          removePool.mutate(deletingPool.id, {
            onSuccess: () => {
              setDeletingPool(null);
              toast.success("Pool deleted");
            },
            onError: () => toast.error("Couldn't delete the pool"),
          });
        }}
      />
    </div>
  );
}
