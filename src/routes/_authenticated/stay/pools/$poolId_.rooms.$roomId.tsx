import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Pencil, RotateCw, ShieldAlert, Trash2, UserMinus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog, SectionLabel, StatusRail, StickyActions } from "@/components/desk/kit";
import { StatusLinkButton } from "@/components/status/status-link";
import { AssignGuestDialog, RoomFormDialog } from "@/components/stay/dialogs";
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
import { canStayAllot, canStayRoomWrite, needsStay, ORG_IDS } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { useDeleteRoom, useStayPool, useStayRoom, useUnassignGuest } from "@/lib/stay/queries";
import {
  allotmentSourceLabel,
  allotmentStatusLabel,
  roomCategoryLabel,
  roomTypeLabel,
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

export const Route = createFileRoute("/_authenticated/stay/pools/$poolId_/rooms/$roomId")({
  beforeLoad: ({ context }) => {
    if (!needsStay(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: RoomDetailPage,
});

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
        <nav className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
          <Link
            to="/stay/pools/$poolId"
            params={{ poolId }}
            className="inline-flex min-w-0 items-center gap-1.5 hover:text-foreground"
          >
            <ArrowLeft className="size-4 shrink-0" />
            <span className="truncate">{poolQuery.data?.name ?? "Pool"}</span>
          </Link>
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
              <Button
                variant="outline"
                className="rounded-full"
                render={<Link to="/stay/pools/$poolId" params={{ poolId }} />}
              >
                Back
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <RoomView
            user={user}
            poolId={poolId}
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

function RoomView({
  user,
  poolId,
  poolOrgId,
  room,
  refreshing,
  onRefresh,
}: {
  user: User;
  poolId: string;
  poolOrgId?: string;
  room: Room;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const navigate = useNavigate();
  const canWrite = canStayRoomWrite(user);
  const canAllot = canStayAllot(user);
  const remove = useDeleteRoom(poolId);
  const unassign = useUnassignGuest(poolId, room.id);
  const open = availableBeds(room);
  const [assignOpen, setAssignOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [otp, setOtp] = useState<{ name: string; password: string } | null>(null);
  const [unassigning, setUnassigning] = useState<BedAllotment | null>(null);

  return (
    <>
      <header className="relative overflow-hidden rounded-3xl border bg-card/95">
        <StatusRail
          tone={open === 0 ? "danger" : open === 1 ? "attention" : "success"}
          className="inset-y-0 w-1.5 rounded-none"
        />
        <div className="flex flex-col gap-5 p-5 pl-6 sm:p-6 sm:pl-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {roomTypeLabel(room.room_type)} · {room.floor}
              </p>
              <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">{room.number}</h1>
              <p className="mt-1 text-xs text-muted-foreground">{roomCategoryLabel(room)}</p>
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

          <p className="text-sm tabular-nums text-muted-foreground">
            {activeAllotments(room).length}/{room.capacity} people
            {open > 0 ? ` · ${open} open` : " · full"}
          </p>

          {room.notes ? (
            <p className="text-sm text-pretty text-muted-foreground">{room.notes}</p>
          ) : null}
        </div>
      </header>

      <section className="flex flex-col gap-2">
        <SectionLabel count={room.allotments.length}>Guests</SectionLabel>
        {room.allotments.length === 0 ? (
          <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
            No one assigned yet.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {room.allotments.map((guest) => (
              <GuestRow
                key={guest.id}
                guest={guest}
                canAllot={canAllot}
                pending={unassign.isPending && unassigning?.id === guest.id}
                onUnassign={() => setUnassigning(guest)}
              />
            ))}
          </ul>
        )}
      </section>

      <StickyActions>
        {canAllot && open > 0 ? (
          <Button type="button" className="rounded-full" onClick={() => setAssignOpen(true)}>
            Assign guest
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
              disabled={remove.isPending || activeAllotments(room).length > 0}
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 />
            </Button>
          </>
        ) : null}
        {open === 0 ? (
          <p className="text-sm text-muted-foreground">Room is full</p>
        ) : null}
      </StickyActions>

      <AssignGuestDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        poolId={poolId}
        roomId={room.id}
        onProvisioned={(name, password) => setOtp({ name, password })}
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
        onOpenChange={(open) => {
          if (!open && !unassign.isPending) setUnassigning(null);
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
      <ProvisionalPasswordDialog
        open={!!otp}
        onOpenChange={(next) => {
          if (!next) setOtp(null);
        }}
        guestName={otp?.name ?? ""}
        password={otp?.password ?? ""}
      />
    </>
  );
}

function GuestRow({
  guest,
  canAllot,
  pending,
  onUnassign,
}: {
  guest: BedAllotment;
  canAllot: boolean;
  pending: boolean;
  onUnassign: () => void;
}) {
  const window = stayWindowLabel(guest.check_in_at, guest.check_out_at);
  const active = isActiveAllotment(guest);
  const status = active ? guest.status : "EXPIRED";
  const phone = guest.guest_phone?.trim() || null;
  const meta = [
    allotmentStatusLabel(status),
    allotmentSourceLabel(guest.source),
    window,
  ].filter(Boolean);
  return (
    <li
      className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
        active ? "" : "opacity-60"
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{guest.guest_name}</p>
        <p className="truncate text-xs text-muted-foreground">
          <a
            href={`mailto:${guest.guest_email}`}
            className="underline-offset-2 hover:text-foreground hover:underline"
          >
            {guest.guest_email}
          </a>
          {phone ? (
            <>
              {" · "}
              <a
                href={`tel:${phone.replace(/\s+/g, "")}`}
                className="underline-offset-2 hover:text-foreground hover:underline"
              >
                {phone}
              </a>
            </>
          ) : null}
          {meta.length ? ` · ${meta.join(" · ")}` : ""}
        </p>
      </div>
      {canAllot && active ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 rounded-full"
          aria-label={`Free up room for ${guest.guest_name}`}
          disabled={pending}
          onClick={onUnassign}
        >
          {pending ? <Spinner /> : <UserMinus />}
        </Button>
      ) : null}
    </li>
  );
}
