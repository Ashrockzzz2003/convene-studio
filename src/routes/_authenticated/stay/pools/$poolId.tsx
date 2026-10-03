import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Pencil, Plus, RotateCw, ShieldAlert, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog, SectionLabel, StatusRail } from "@/components/desk/kit";
import { StatusLinkButton } from "@/components/status/status-link";
import { PoolOccupancyRow, RoomOccupancyRow } from "@/components/stay/bits";
import { PoolFormDialog, RoomFormDialog } from "@/components/stay/dialogs";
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
import { canStayPoolWrite, canStayRoomWrite, needsStay, ORG_IDS } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { useDeletePool, useDeleteRoom, useStayPool } from "@/lib/stay/queries";
import { roomTypeLabel, sortRooms } from "@/lib/stay/sections";
import type { Pool, Room } from "@/lib/stay/types";
import { availableBeds } from "@/lib/stay/types";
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
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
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
  const [adding, setAdding] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [deletingRoom, setDeletingRoom] = useState<Room | null>(null);
  const [editingPool, setEditingPool] = useState(false);
  const [deletingPool, setDeletingPool] = useState(false);
  const removeRoom = useDeleteRoom(pool.id);
  const removePool = useDeletePool();
  const rooms = useMemo(() => sortRooms(pool.rooms), [pool.rooms]);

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

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <SectionLabel count={rooms.length}>Rooms</SectionLabel>
          {canWriteRooms ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={() => setAdding(true)}
            >
              <Plus data-icon="inline-start" />
              Add room
            </Button>
          ) : null}
        </div>

        {rooms.length === 0 ? (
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
        ) : (
          <div className="flex flex-col gap-2">
            {rooms.map((room) => (
              <RoomRow
                key={room.id}
                poolId={pool.id}
                room={room}
                canWrite={canWriteRooms}
                onEdit={() => setEditingRoom(room)}
                onDelete={() => setDeletingRoom(room)}
              />
            ))}
          </div>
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
        title={`Delete ${pool.name}?`}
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

function RoomRow({
  poolId,
  room,
  canWrite,
  onEdit,
  onDelete,
}: {
  poolId: string;
  room: Room;
  canWrite: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const open = availableBeds(room);
  return (
    <div className="relative flex overflow-hidden rounded-2xl border bg-card/90">
      <StatusRail tone={open === 0 ? "danger" : open === 1 ? "attention" : "success"} />
      <Link
        to="/stay/pools/$poolId/rooms/$roomId"
        params={{ poolId, roomId: room.id }}
        className="min-w-0 flex-1 py-3.5 pr-3 pl-5 hover:bg-muted/40"
      >
        <RoomOccupancyRow room={room} />
        <p className="mt-1 text-xs text-muted-foreground">
          {roomTypeLabel(room.room_type)} · {room.floor}
        </p>
      </Link>
      {canWrite ? (
        <div className="flex shrink-0 items-center gap-0.5 pr-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={`Edit room ${room.number}`}
            onClick={onEdit}
          >
            <Pencil />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={`Delete room ${room.number}`}
            disabled={room.allotments.length > 0}
            onClick={onDelete}
          >
            <Trash2 />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
