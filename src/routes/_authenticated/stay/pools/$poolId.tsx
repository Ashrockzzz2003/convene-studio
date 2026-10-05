import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Pencil, Plus, RotateCw, ShieldAlert, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog, SearchField, SectionLabel, StatusRail } from "@/components/desk/kit";
import { StatusLinkButton } from "@/components/status/status-link";
import {
  PoolOccupancyRow,
  RoomFiltersBar,
  StayRoomGrid,
  StayRoomRow,
} from "@/components/stay/bits";
import {
  AssignGuestDialog,
  MoveRoomDialog,
  PoolFormDialog,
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
  canStayRoomWrite,
  needsStay,
  ORG_IDS,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { useDeletePool, useDeleteRoom, useStayPool, useStayPools } from "@/lib/stay/queries";
import {
  emptyRoomListFilters,
  filterPoolRooms,
  flattenPoolRooms,
  poolDisplayName,
  type RoomListFilters,
  roomListFiltersActive,
  sortPoolRooms,
} from "@/lib/stay/sections";
import type { Pool, Room } from "@/lib/stay/types";
import { useDocumentTitle } from "@/lib/use-document-title";

export const Route = createFileRoute("/_authenticated/stay/pools/$poolId")({
  beforeLoad: ({ context }) => {
    if (!needsStay(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: PoolDetailPage,
});

function PoolDetailPage() {
  const { poolId } = Route.useParams();
  const user = useSession();
  const query = useStayPool(poolId);
  useDocumentTitle(query.data?.name ?? "Pool");

  if (!user) return null;

  return (
    <div className="stay-atmosphere relative min-h-[100dvh]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(15,118,110,0.1),_transparent_55%)]"
      />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
        <nav className="flex items-center gap-1 text-sm text-muted-foreground">
          <Link to="/stay" className="inline-flex items-center gap-1.5 hover:text-foreground">
            <ArrowLeft className="size-4" />
            Stay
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
                  ? "Pool not found"
                  : "Couldn't load pool"}
              </EmptyTitle>
              <EmptyDescription>
                {query.error instanceof ApiError ? query.error.message : "Try again in a moment."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex gap-2">
              <Button variant="outline" className="rounded-full" render={<Link to="/stay" />}>
                Back
              </Button>
              <Button type="button" className="rounded-full" onClick={() => query.refetch()}>
                Try again
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <PoolView
            user={user}
            pool={query.data}
            refreshing={query.isFetching}
            onRefresh={() => query.refetch()}
          />
        )}
      </div>
    </div>
  );
}

function PoolView({
  user,
  pool,
  refreshing,
  onRefresh,
}: {
  user: User;
  pool: Pool;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const navigate = useNavigate();
  const canWriteRooms = canStayRoomWrite(user);
  const canWritePool = canStayPoolWrite(user);
  const canAllot = canStayAllot(user);
  const canMoveRoom = canStayMoveRoom(user);
  const poolsQuery = useStayPools();
  const allPools = poolsQuery.data ?? [pool];
  const [adding, setAdding] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [deletingRoom, setDeletingRoom] = useState<Room | null>(null);
  const [assigningRoom, setAssigningRoom] = useState<Room | null>(null);
  const [movingRoom, setMovingRoom] = useState<Room | null>(null);
  const [otp, setOtp] = useState<{ name: string; password: string } | null>(null);
  const [editingPool, setEditingPool] = useState(false);
  const [deletingPool, setDeletingPool] = useState(false);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<RoomListFilters>(emptyRoomListFilters);
  const removeRoom = useDeleteRoom(pool.id);
  const removePool = useDeletePool();
  const allRooms = useMemo(() => flattenPoolRooms([pool]), [pool]);
  const filteredRooms = useMemo(
    () => sortPoolRooms(filterPoolRooms(allRooms, filters, query)).map((i) => i.room),
    [allRooms, filters, query],
  );
  const filtering = roomListFiltersActive(filters) || !!query.trim();

  return (
    <>
      <header className="relative overflow-hidden rounded-3xl border bg-card/95">
        <StatusRail
          tone={
            pool.status === "FULL"
              ? "danger"
              : pool.status === "FILLING_FAST"
                ? "attention"
                : "success"
          }
          className="inset-y-0 w-1.5 rounded-none"
        />
        <div className="flex flex-col gap-4 p-5 pl-6 sm:p-6 sm:pl-7">
          <div className="flex items-start justify-between gap-3">
            <PoolOccupancyRow pool={pool} className="min-w-0 flex-1" />
            <div className="flex shrink-0 items-center gap-0.5">
              <StatusLinkButton
                user={user}
                orgId={pool.org_id ?? ORG_IDS.accommodation}
                targetType="accommodation_pool"
                targetId={pool.id}
                title={pool.name}
                compact
              />
              {canWritePool ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="rounded-full"
                    aria-label="Edit pool"
                    onClick={() => setEditingPool(true)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="rounded-full"
                    aria-label="Delete pool"
                    onClick={() => setDeletingPool(true)}
                  >
                    <Trash2 />
                  </Button>
                </>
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
        </div>
      </header>

      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchField
            label="Search rooms"
            value={query}
            onChange={setQuery}
            placeholder="Search by room, guest, or floor…"
            className="flex-1"
          />
          {canWriteRooms ? (
            <Button
              type="button"
              className="rounded-full"
              onClick={() => setAdding(true)}
            >
              <Plus data-icon="inline-start" />
              Add room
            </Button>
          ) : null}
        </div>

        {pool.rooms.length > 0 ? (
          <RoomFiltersBar filters={filters} onChange={setFilters} />
        ) : null}

        <SectionLabel count={filtering ? filteredRooms.length : pool.rooms.length}>
          Rooms
        </SectionLabel>

        {pool.rooms.length === 0 ? (
          canWriteRooms ? (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-dashed px-4 py-8 text-center transition-colors hover:border-foreground/25 hover:bg-muted/30"
            >
              <span className="text-sm font-medium">Add the first room</span>
              <span className="text-xs text-muted-foreground">
                Rooms stay empty until you assign guests.
              </span>
            </button>
          ) : (
            <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
              No rooms yet.
            </p>
          )
        ) : filteredRooms.length === 0 ? (
          <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
            No rooms match.{" "}
            <button
              type="button"
              onClick={() => {
                setFilters(emptyRoomListFilters());
                setQuery("");
              }}
              className="underline underline-offset-2 hover:text-foreground"
            >
              Clear
            </button>
          </p>
        ) : (
          <StayRoomGrid>
            {filteredRooms.map((room) => (
              <StayRoomRow
                key={room.id}
                pool={pool}
                room={room}
                canWrite={canWriteRooms}
                canAllot={canAllot}
                canMove={canMoveRoom && allPools.length > 1}
                onAssign={() => setAssigningRoom(room)}
                onEdit={() => setEditingRoom(room)}
                onDelete={() => setDeletingRoom(room)}
                onMove={() => setMovingRoom(room)}
              />
            ))}
          </StayRoomGrid>
        )}
      </section>

      <RoomFormDialog open={adding} onOpenChange={setAdding} poolId={pool.id} />
      <RoomFormDialog
        open={!!editingRoom}
        onOpenChange={(open) => {
          if (!open) setEditingRoom(null);
        }}
        poolId={pool.id}
        room={editingRoom}
      />
      <AssignGuestDialog
        open={!!assigningRoom}
        onOpenChange={(open) => {
          if (!open) setAssigningRoom(null);
        }}
        poolId={pool.id}
        roomId={assigningRoom?.id ?? ""}
        onProvisioned={(name, password) => setOtp({ name, password })}
      />
      <MoveRoomDialog
        open={!!movingRoom}
        onOpenChange={(open) => {
          if (!open) setMovingRoom(null);
        }}
        sourcePoolId={pool.id}
        room={movingRoom}
        pools={allPools}
      />
      <ProvisionalPasswordDialog
        open={!!otp}
        onOpenChange={(open) => {
          if (!open) setOtp(null);
        }}
        guestName={otp?.name ?? ""}
        password={otp?.password ?? ""}
      />
      <PoolFormDialog
        open={editingPool}
        onOpenChange={setEditingPool}
        pool={pool}
      />
      <ConfirmDialog
        open={!!deletingRoom}
        onOpenChange={(open) => {
          if (!open) setDeletingRoom(null);
        }}
        title={deletingRoom ? `Delete room ${deletingRoom.number}?` : "Delete room?"}
        description="Only empty rooms can be removed."
        confirmLabel="Delete"
        pending={removeRoom.isPending}
        onConfirm={() => {
          if (!deletingRoom) return;
          removeRoom.mutate(deletingRoom.id, {
            onSuccess: () => {
              setDeletingRoom(null);
              toast.success("Room deleted");
            },
            onError: () => toast.error("Couldn't delete — unassign guests first"),
          });
        }}
      />
      <ConfirmDialog
        open={deletingPool}
        onOpenChange={setDeletingPool}
        title={`Delete ${poolDisplayName(pool.name)}?`}
        description="Removes this pool and its rooms. Unassign guests first."
        confirmLabel="Delete"
        pending={removePool.isPending}
        onConfirm={() =>
          removePool.mutate(pool.id, {
            onSuccess: () => {
              setDeletingPool(false);
              toast.success("Pool deleted");
              void navigate({ to: "/stay" });
            },
            onError: () => toast.error("Couldn't delete the pool"),
          })
        }
      />
    </>
  );
}
