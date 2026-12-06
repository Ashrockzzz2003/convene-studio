import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import {
  ArrowLeft,
  FolderInput,
  Mail,
  Pencil,
  Phone,
  RotateCw,
  ShieldAlert,
  Trash2,
  UserMinus,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog, SectionLabel, StatusRail, StickyActions, ToneDot } from "@/components/desk/kit";
import { StatusLinkButton } from "@/components/status/status-link";
import { AmendmentMarks } from "@/components/stay/amendments";
import { AssignGuestDialog, MoveRoomDialog, RoomFormDialog } from "@/components/stay/dialogs";
import { EditAllotmentDialog } from "@/components/stay/edit-allotment-dialog";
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
import { canStayAllot, canStayMoveRoom, canStayRoomWrite, needsStay, ORG_IDS } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { formatDateTime } from "@/lib/format";
import {
  useDeleteRoom,
  useStayPool,
  useStayPools,
  useStayRoom,
  useUnassignGuest,
} from "@/lib/stay/queries";
import { useStaffList } from "@/lib/staff/queries";
import {
  allotmentGuestCategoryLabel,
  allotmentSourceLabel,
  allotmentStatusLabel,
  allotmentStatusTone,
  findStaffForAllotment,
  roomCategoryLabel,
  roomOccupancyLabel,
  roomTypeLabel,
  sortRoomAllotments,
  stayWindowLabel,
} from "@/lib/stay/sections";
import {
  activeAllotments,
  availableBeds,
  type BedAllotment,
  isActiveAllotment,
  type Room,
} from "@/lib/stay/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

export const Route = createFileRoute("/_authenticated/stay/pools/$poolId_/rooms/$roomId")({
  beforeLoad: ({ context }) => {
    if (!needsStay(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: RoomDetailPage,
});

function RoomBackButton() {
  const router = useRouter();
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => {
        if (router.history.canGoBack()) {
          router.history.back();
          return;
        }
        void navigate({ to: "/stay" });
      }}
      className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4 shrink-0" />
      Back
    </button>
  );
}

function RoomDetailPage() {
  const { poolId, roomId } = Route.useParams();
  const user = useSession();
  const roomQuery = useStayRoom(poolId, roomId);
  const poolQuery = useStayPool(poolId, !!roomQuery.data);
  useDocumentTitle(roomQuery.data?.number ?? "Room");

  if (!user) return null;

  return (
    <div className="stay-atmosphere relative min-h-[100dvh]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(15,118,110,0.1),_transparent_55%)]"
      />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
        <nav className="flex min-w-0 items-center gap-1">
          <RoomBackButton />
        </nav>

        {roomQuery.isPending ? (
          <Skeleton className="h-56 rounded-3xl" />
        ) : roomQuery.error || !roomQuery.data ? (
          <Empty className="rounded-3xl border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>
                {roomQuery.error instanceof ApiError && roomQuery.error.failure === "not-found"
                  ? "Room not found"
                  : "Couldn't load room"}
              </EmptyTitle>
              <EmptyDescription>
                {roomQuery.error instanceof ApiError
                  ? roomQuery.error.message
                  : "Try again in a moment."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <RoomBackButton />
            </EmptyContent>
          </Empty>
        ) : (
          <RoomView
            user={user}
            poolId={poolId}
            poolName={poolQuery.data?.name}
            poolOrgId={poolQuery.data?.org_id}
            room={roomQuery.data}
            refreshing={roomQuery.isFetching}
            onRefresh={() => roomQuery.refetch()}
          />
        )}
      </div>
    </div>
  );
}

function availabilityLabel(open: number) {
  if (open <= 0) return "Full";
  if (open === 1) return "1 spot open";
  return `${open} spots open`;
}

function RoomView({
  user,
  poolId,
  poolName,
  poolOrgId,
  room,
  refreshing,
  onRefresh,
}: {
  user: User;
  poolId: string;
  poolName?: string;
  poolOrgId?: string;
  room: Room;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const navigate = useNavigate();
  const canWrite = canStayRoomWrite(user);
  const canAllot = canStayAllot(user);
  const canMove = canStayMoveRoom(user);
  const poolsQuery = useStayPools();
  const pools = poolsQuery.data ?? [];
  const remove = useDeleteRoom(poolId);
  const unassign = useUnassignGuest(poolId, room.id);
  const open = availableBeds(room);
  const active = activeAllotments(room);
  const sorted = useMemo(() => sortRoomAllotments(room.allotments), [room.allotments]);
  const live = sorted.filter((g) => isActiveAllotment(g));
  const past = sorted.filter((g) => !isActiveAllotment(g));
  const tone = open === 0 ? "danger" : open === 1 ? "attention" : "success";
  const [assignOpen, setAssignOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [unassigning, setUnassigning] = useState<BedAllotment | null>(null);
  const [editingGuest, setEditingGuest] = useState<BedAllotment | null>(null);
  const showMove = canMove && pools.some((p) => p.id !== poolId);

  return (
    <>
      <header className="relative overflow-hidden rounded-3xl border bg-card/95">
        <StatusRail tone={tone} className="inset-y-0 w-1.5 rounded-none" />
        <div className="flex flex-col gap-4 p-5 pl-6 sm:p-6 sm:pl-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {poolName ? (
                <Link
                  to="/stay/pools/$poolId"
                  params={{ poolId }}
                  className="truncate text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  {poolName}
                </Link>
              ) : null}
              <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">{room.number}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {roomCategoryLabel(room)}
                <span className="text-muted-foreground/80">
                  {" · "}
                  {roomTypeLabel(room.room_type)}
                  {room.floor ? ` · ${room.floor}` : ""}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <StatusLinkButton
                user={user}
                orgId={poolOrgId ?? ORG_IDS.accommodation}
                targetType="accommodation_room"
                targetId={room.id}
                title={`Room ${room.number}`}
                compact
              />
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

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p
                className={cn(
                  "text-sm font-semibold tracking-wide uppercase tabular-nums",
                  tone === "danger"
                    ? "text-rose-600 dark:text-rose-400"
                    : tone === "attention"
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-teal-700 dark:text-teal-400",
                )}
              >
                {availabilityLabel(open)}
              </p>
              <p className="mt-0.5 text-sm tabular-nums text-muted-foreground">
                {roomOccupancyLabel(room)}
              </p>
            </div>
            {canAllot && open > 0 ? (
              <Button
                type="button"
                className="rounded-full"
                onClick={() => setAssignOpen(true)}
              >
                Assign guest
              </Button>
            ) : null}
          </div>

          {room.notes ? (
            <p className="text-sm text-pretty text-muted-foreground">{room.notes}</p>
          ) : null}
        </div>
      </header>

      {live.length === 0 && past.length === 0 ? (
        <section className="flex flex-col gap-2">
          <SectionLabel>Stays</SectionLabel>
          <div className="rounded-2xl border border-dashed px-4 py-8 text-center">
            <p className="text-sm font-medium">No stays yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Assign a guest with check-in and check-out times.
            </p>
            {canAllot && open > 0 ? (
              <Button
                type="button"
                className="mt-4 rounded-full"
                onClick={() => setAssignOpen(true)}
              >
                Assign guest
              </Button>
            ) : null}
          </div>
        </section>
      ) : (
        <>
          {live.length > 0 ? (
            <section className="flex flex-col gap-2">
              <SectionLabel count={live.length}>
                {live.length === 1 ? "Active stay" : "Active stays"}
              </SectionLabel>
              <ul className="flex flex-col gap-2">
                {live.map((guest) => (
                  <GuestRow
                    key={guest.id}
                    guest={guest}
                    canAllot={canAllot}
                    pending={unassign.isPending && unassigning?.id === guest.id}
                    onUnassign={() => setUnassigning(guest)}
                    onEdit={() => setEditingGuest(guest)}
                  />
                ))}
              </ul>
            </section>
          ) : null}
          {past.length > 0 ? (
            <section className="flex flex-col gap-2">
              <SectionLabel count={past.length}>Past</SectionLabel>
              <ul className="flex flex-col gap-2">
                {past.map((guest) => (
                  <GuestRow
                    key={guest.id}
                    guest={guest}
                    canAllot={false}
                    pending={false}
                    onUnassign={() => {}}
                    onEdit={() => {}}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <StickyActions>
        {canAllot && open > 0 ? (
          <Button type="button" className="rounded-full" onClick={() => setAssignOpen(true)}>
            Assign guest
          </Button>
        ) : null}
        {showMove ? (
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={() => setMoveOpen(true)}
          >
            <FolderInput data-icon="inline-start" />
            Move
          </Button>
        ) : null}
        {canWrite ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="rounded-full"
              aria-label="Edit room"
              onClick={() => setEditOpen(true)}
            >
              <Pencil />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="rounded-full"
              aria-label="Delete room"
              disabled={remove.isPending || active.length > 0}
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 />
            </Button>
          </>
        ) : null}
        {open === 0 && canAllot ? (
          <p className="text-sm text-muted-foreground">No open spots right now</p>
        ) : null}
      </StickyActions>

      <AssignGuestDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        poolId={poolId}
        roomId={room.id}
      />
      <EditAllotmentDialog
        open={!!editingGuest}
        onOpenChange={(next) => {
          if (!next) setEditingGuest(null);
        }}
        poolId={poolId}
        room={room}
        guest={editingGuest}
      />
      <MoveRoomDialog
        open={moveOpen}
        onOpenChange={setMoveOpen}
        sourcePoolId={poolId}
        room={room}
        pools={pools}
        onMoved={(destPoolId) => {
          void navigate({
            to: "/stay/pools/$poolId/rooms/$roomId",
            params: { poolId: destPoolId, roomId: room.id },
            replace: true,
          });
        }}
      />
      <RoomFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        poolId={poolId}
        room={room}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this room?"
        description="Only empty rooms can be removed."
        confirmLabel="Delete"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(room.id, {
            onSuccess: () => {
              setDeleteOpen(false);
              toast.success("Room deleted");
              void navigate({
                to: "/stay/pools/$poolId",
                params: { poolId },
              });
            },
            onError: () => toast.error("Couldn't delete"),
          })
        }
      />
      <ConfirmDialog
        open={!!unassigning}
        onOpenChange={(next) => {
          if (!next && !unassign.isPending) setUnassigning(null);
        }}
        title={
          unassigning
            ? `Free up room for ${unassigning.guest_name}?`
            : "Free up room?"
        }
        description="Unassigns them from this room. You can assign someone else afterward."
        confirmLabel="Free up"
        pending={unassign.isPending}
        onConfirm={() => {
          if (!unassigning) return;
          unassign.mutate(unassigning.id, {
            onSuccess: () => {
              setUnassigning(null);
              toast.success("Guest unassigned");
            },
            onError: () => toast.error("Couldn't free up the room"),
          });
        }}
      />
    </>
  );
}

function GuestRow({
  guest,
  canAllot,
  pending,
  onUnassign,
  onEdit,
}: {
  guest: BedAllotment;
  canAllot: boolean;
  pending: boolean;
  onUnassign: () => void;
  onEdit: () => void;
}) {
  const staffQuery = useStaffList();
  const person = findStaffForAllotment(staffQuery.data ?? [], guest);
  const category = person ? allotmentGuestCategoryLabel(person) : null;
  const window = stayWindowLabel(guest.check_in_at, guest.check_out_at);
  const active = isActiveAllotment(guest);
  const status = active ? guest.status : "EXPIRED";
  const statusTone = allotmentStatusTone(status);
  const phone = guest.guest_phone?.trim() || null;
  const holdUntil =
    status === "PENDING" && guest.expires_at ? formatDateTime(guest.expires_at) : null;

  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-2xl border px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between",
        !active && "opacity-60",
      )}
    >
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="truncate font-medium">{guest.guest_name}</p>
          {category ? (
            <span className="text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
              {category}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ToneDot tone={statusTone} />
            {allotmentStatusLabel(status)}
            <span aria-hidden>·</span>
            {allotmentSourceLabel(guest.source)}
          </span>
        </div>

        {window ? (
          <p className="text-sm tabular-nums text-foreground/90">{window}</p>
        ) : null}

        <AmendmentMarks allotment={guest} />

        {holdUntil ? (
          <p className="text-xs text-amber-800 dark:text-amber-300">
            Hold expires {holdUntil}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <a
            href={`mailto:${guest.guest_email}`}
            className="inline-flex max-w-full items-center gap-1 truncate underline-offset-2 hover:text-foreground hover:underline"
          >
            <Mail className="size-3 shrink-0 opacity-70" />
            <span className="truncate">{guest.guest_email}</span>
          </a>
          {phone ? (
            <a
              href={`tel:${phone.replace(/\s+/g, "")}`}
              className="inline-flex items-center gap-1 underline-offset-2 hover:text-foreground hover:underline"
            >
              <Phone className="size-3 shrink-0 opacity-70" />
              {phone}
            </a>
          ) : null}
        </div>
      </div>

      {canAllot && active ? (
        <div className="flex shrink-0 gap-2 self-start">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={onEdit}
          >
            <Pencil data-icon="inline-start" />
            Edit
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            disabled={pending}
            onClick={onUnassign}
          >
            {pending ? <Spinner className="size-3.5" /> : <UserMinus data-icon="inline-start" />}
            Free up
          </Button>
        </div>
      ) : null}
    </li>
  );
}
