import type { Tone } from "@/components/desk/kit";
import { StatusRail, ToneDot } from "@/components/desk/kit";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Mail, MoreHorizontal, Pencil, Phone, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  allotmentStatusLabel,
  clearRoomFilterChip,
  emptyRoomListFilters,
  fillRatio,
  poolDisplayName,
  poolStatusLabel,
  poolTone,
  roomCategoryLabel,
  roomFillRatio,
  roomFilterChips,
  roomListFilterCount,
  roomListFiltersActive,
  type RoomListFilters,
  roomTypeLabel,
} from "@/lib/stay/sections";
import {
  activeAllotments,
  availableBeds,
  type BedAllotment,
  type Pool,
  type Room,
  type RoomGender,
} from "@/lib/stay/types";
import { cn } from "cn";

export function OccupancyBar({
  ratio,
  tone,
  className,
}: {
  ratio: number;
  tone: Tone;
  className?: string;
}) {
  const color =
    tone === "danger"
      ? "bg-rose-500"
      : tone === "attention"
        ? "bg-amber-500"
        : "bg-teal-600";
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn("h-full rounded-full transition-[width] duration-500 ease-out", color)}
        style={{ width: `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%` }}
      />
    </div>
  );
}

export function PoolOccupancyRow({
  pool,
  className,
}: {
  pool: Pool;
  className?: string;
}) {
  const tone = poolTone(pool.status);
  const open = Math.max(0, pool.capacity - pool.allotted_count);
  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-heading text-lg tracking-tight">
            {poolDisplayName(pool.name)}
          </p>
          <p className="truncate text-xs text-muted-foreground">{pool.location}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
          <ToneDot tone={tone} />
          <span>{poolStatusLabel(pool.status)}</span>
        </div>
      </div>
      <OccupancyBar ratio={fillRatio(pool)} tone={tone} />
      <p className="text-xs tabular-nums text-muted-foreground">
        {open} available · {pool.allotted_count}/{pool.capacity || 0} occupied
      </p>
    </div>
  );
}

function roomAvailabilityTone(room: Room): Tone {
  const open = availableBeds(room);
  if (open === 0) return "danger";
  if (open < room.capacity) return "attention";
  return "success";
}

function availabilityLabel(open: number) {
  if (open <= 0) return "Full";
  if (open === 1) return "1 spot open";
  return `${open} spots open`;
}

export function RoomOccupancyRow({ room }: { room: Room }) {
  const open = availableBeds(room);
  const occupied = activeAllotments(room).length;
  const tone = roomAvailabilityTone(room);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-heading text-lg tracking-tight">{room.number}</p>
          <p className="mt-0.5 truncate text-sm text-foreground/80">{roomCategoryLabel(room)}</p>
        </div>
        <p
          className={cn(
            "shrink-0 pt-0.5 text-xs font-semibold tracking-wide uppercase tabular-nums",
            tone === "danger"
              ? "text-rose-600 dark:text-rose-400"
              : tone === "attention"
                ? "text-amber-700 dark:text-amber-400"
                : "text-teal-700 dark:text-teal-400",
          )}
        >
          {availabilityLabel(open)}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-xs tabular-nums text-muted-foreground">
          {occupied} / {room.capacity} occupied
        </p>
        {room.capacity > 1 ? <OccupancyBar ratio={roomFillRatio(room)} tone={tone} /> : null}
      </div>
    </div>
  );
}

type FacetOption<T> = {
  value: T;
  label: string;
};

function FacetSegment<T extends string | boolean | null>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: FacetOption<T>[];
  onChange: (next: T) => void;
}) {
  const id = `stay-filter-${label.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-start gap-2 sm:items-center">
      <p id={id} className="pt-1.5 text-xs text-muted-foreground sm:pt-0">
        {label}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="flex flex-wrap gap-0.5 rounded-lg bg-muted/60 p-0.5"
      >
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={String(option.value)}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs transition-colors",
                selected
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function RoomFiltersBar({
  filters,
  onChange,
  pools,
  defaultOpen = false,
}: {
  filters: RoomListFilters;
  onChange: (next: RoomListFilters) => void;
  /** When provided, a pool chip row is shown (cross-pool Stay home). */
  pools?: Pool[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen || roomListFiltersActive(filters));
  const activeCount = roomListFilterCount(filters);
  const chips = roomFilterChips(filters, pools);
  const poolOptions = pools ?? [];
  const showPoolFilter = poolOptions.length > 1;

  return (
    <div className="flex flex-col gap-2" role="group" aria-label="Filter rooms">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors",
            open || activeCount > 0
              ? "border-foreground/20 bg-card text-foreground"
              : "text-muted-foreground hover:border-foreground/25 hover:text-foreground",
          )}
        >
          Filters
          <span className="tabular-nums text-muted-foreground">{activeCount}</span>
          <ChevronDown
            className={cn("size-3.5 transition-transform", open ? "rotate-180" : "")}
          />
        </button>
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => onChange(clearRoomFilterChip(filters, chip.key))}
            className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-1 text-xs text-foreground"
          >
            {chip.label}
            <X className="size-3 opacity-60" />
            <span className="sr-only">Remove {chip.label}</span>
          </button>
        ))}
        {activeCount > 0 ? (
          <button
            type="button"
            onClick={() => onChange(emptyRoomListFilters())}
            className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            Clear all
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="flex flex-col gap-2.5 rounded-2xl border bg-card/70 px-3 py-3 sm:px-4">
          {showPoolFilter ? (
            <FacetSegment
              label="Pool"
              value={filters.poolId ?? null}
              options={[
                { value: null, label: "Any" },
                ...poolOptions.map((pool) => ({
                  value: pool.id,
                  label:
                    pool.rooms.length === 0
                      ? `${poolDisplayName(pool.name)} (empty)`
                      : poolDisplayName(pool.name),
                })),
              ]}
              onChange={(poolId) => onChange({ ...filters, poolId })}
            />
          ) : null}
          <FacetSegment
            label="Gender"
            value={filters.gender ?? null}
            options={[
              { value: null, label: "Any" },
              { value: "MALE" as RoomGender, label: "Boys" },
              { value: "FEMALE" as RoomGender, label: "Girls" },
            ]}
            onChange={(gender) => onChange({ ...filters, gender })}
          />
          <FacetSegment
            label="Sharing"
            value={filters.sharing ?? null}
            options={[
              { value: null, label: "Any" },
              { value: true, label: "Shared" },
              { value: false, label: "Private" },
            ]}
            onChange={(sharing) => onChange({ ...filters, sharing })}
          />
          <FacetSegment
            label="AC"
            value={filters.ac ?? null}
            options={[
              { value: null, label: "Any" },
              { value: true, label: "AC" },
              { value: false, label: "Non-AC" },
            ]}
            onChange={(ac) => onChange({ ...filters, ac })}
          />
          <FacetSegment
            label="Bathroom"
            value={filters.attachedBathroom ?? null}
            options={[
              { value: null, label: "Any" },
              { value: true, label: "Attached" },
              { value: false, label: "Shared" },
            ]}
            onChange={(attachedBathroom) => onChange({ ...filters, attachedBathroom })}
          />
          <FacetSegment
            label="Availability"
            value={filters.openOnly ?? null}
            options={[
              { value: null, label: "Any" },
              { value: true, label: "Available" },
              { value: false, label: "Full" },
            ]}
            onChange={(openOnly) => onChange({ ...filters, openOnly })}
          />
        </div>
      ) : null}
    </div>
  );
}

export function StayPoolHeader({
  pool,
  roomCount,
  openSpots,
  expanded,
  onToggle,
  canWritePool,
  canWriteRoom,
  onEdit,
  onAddRoom,
  onDelete,
}: {
  pool: Pool;
  roomCount: number;
  openSpots: number;
  expanded: boolean;
  onToggle: () => void;
  canWritePool: boolean;
  canWriteRoom: boolean;
  onEdit: () => void;
  onAddRoom: () => void;
  onDelete: () => void;
}) {
  const showMenu = canWritePool || canWriteRoom;
  const title = poolDisplayName(pool.name);
  return (
    <div className="flex items-start justify-between gap-2 rounded-xl px-0.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex min-w-0 flex-1 items-start gap-2 rounded-lg py-0.5 text-left hover:bg-muted/40"
      >
        <ChevronDown
          className={cn(
            "mt-1 size-4 shrink-0 text-muted-foreground transition-transform",
            expanded ? "" : "-rotate-90",
          )}
        />
        <span className="min-w-0">
          <span className="block truncate font-heading text-base tracking-tight">{title}</span>
          <span className="block text-xs tabular-nums text-muted-foreground">
            {roomCount} room{roomCount === 1 ? "" : "s"} · {openSpots} open spot
            {openSpots === 1 ? "" : "s"}
          </span>
        </span>
      </button>
      {showMenu ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 shrink-0 rounded-full"
                aria-label={`Actions for ${title}`}
              />
            }
          >
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem
              render={<Link to="/stay/pools/$poolId" params={{ poolId: pool.id }} />}
            >
              View pool
            </DropdownMenuItem>
            {canWriteRoom ? (
              <DropdownMenuItem onClick={onAddRoom}>Add room</DropdownMenuItem>
            ) : null}
            {canWritePool ? (
              <DropdownMenuItem onClick={onEdit}>Edit pool</DropdownMenuItem>
            ) : null}
            {canWritePool ? (
              <DropdownMenuItem
                variant="destructive"
                disabled={roomCount > 0}
                onClick={onDelete}
              >
                Delete pool
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}

/** Responsive grid wrapper for room cards. */
export function StayRoomGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
  );
}

function guestNamesLabel(guests: BedAllotment[]) {
  if (guests.length === 0) return null;
  if (guests.length === 1) return guests[0]!.guest_name;
  if (guests.length === 2) {
    return `${guests[0]!.guest_name} · ${guests[1]!.guest_name}`;
  }
  return `${guests[0]!.guest_name} +${guests.length - 1}`;
}

function GuestContactButton({ guests }: { guests: BedAllotment[] }) {
  const [open, setOpen] = useState(false);
  if (guests.length === 0) return null;
  const linkClass = cn(
    buttonVariants({ variant: "outline", size: "sm" }),
    "max-w-full rounded-full",
  );
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="rounded-full"
        onClick={() => setOpen(true)}
      >
        Contact
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {guests.length === 1 ? "Guest contact" : "Guest contacts"}
            </DialogTitle>
            <DialogDescription>
              Reach the people allotted to this room.
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-3">
            {guests.map((guest) => {
              const phone = guest.guest_phone?.trim() || null;
              return (
                <li
                  key={guest.id}
                  className="flex flex-col gap-2 rounded-xl border px-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{guest.guest_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {allotmentStatusLabel(guest.status)}
                    </p>
                  </div>
                  <div className="flex min-w-0 flex-wrap gap-2">
                    <a
                      href={`mailto:${guest.guest_email}`}
                      className={linkClass}
                    >
                      <Mail data-icon="inline-start" />
                      <span className="truncate">{guest.guest_email}</span>
                    </a>
                    {phone ? (
                      <a
                        href={`tel:${phone.replace(/\s+/g, "")}`}
                        className={linkClass}
                      >
                        <Phone data-icon="inline-start" />
                        <span className="truncate">{phone}</span>
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function StayRoomRow({
  pool,
  room,
  canWrite,
  canAllot,
  onAssign,
  onEdit,
  onDelete,
}: {
  pool: Pool;
  room: Room;
  canWrite: boolean;
  canAllot: boolean;
  onAssign: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const tone = roomAvailabilityTone(room);
  const open = availableBeds(room);
  const guests = activeAllotments(room);
  const occupied = guests.length;
  const canDelete = occupied === 0;
  const showAssign = canAllot && open > 0;
  const guestLabel = guestNamesLabel(guests);
  const showActions = canWrite || showAssign || guests.length > 0;

  return (
    <div className="relative flex h-full min-h-[11rem] flex-col overflow-hidden rounded-2xl border bg-card/90">
      <StatusRail tone={tone} className="inset-y-0 w-1 rounded-none" />
      <Link
        to="/stay/pools/$poolId/rooms/$roomId"
        params={{ poolId: pool.id, roomId: room.id }}
        className="flex min-h-0 flex-1 flex-col gap-2 py-3.5 pr-3 pl-5 hover:bg-muted/40"
      >
        <RoomOccupancyRow room={room} />
        {guestLabel ? (
          <p className="truncate text-sm text-foreground/90">{guestLabel}</p>
        ) : (
          <p className="text-sm text-muted-foreground">No guests yet</p>
        )}
        <p className="mt-auto text-xs text-muted-foreground">
          {roomTypeLabel(room.room_type)}
          {room.floor ? ` · ${room.floor}` : ""}
        </p>
      </Link>
      {showActions ? (
        <div className="flex items-center gap-1 border-t px-3 py-2 pl-5">
          {showAssign ? (
            <Button
              type="button"
              size="sm"
              className="rounded-full"
              onClick={onAssign}
            >
              Assign
            </Button>
          ) : null}
          {guests.length > 0 ? <GuestContactButton guests={guests} /> : null}
          {canWrite ? (
            <div className="ml-auto flex items-center gap-0.5">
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
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="rounded-full"
                      aria-label={`More actions for room ${room.number}`}
                    />
                  }
                >
                  <MoreHorizontal />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuItem onClick={onEdit}>Edit room</DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={!canDelete}
                    onClick={onDelete}
                  >
                    Delete room
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
