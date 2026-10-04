import type { Tone } from "@/components/desk/kit";
import { StatusRail, ToneDot } from "@/components/desk/kit";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@tanstack/react-router";
import { ChevronDown, MoreHorizontal, Pencil, X } from "lucide-react";
import { useState } from "react";
import {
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
  canWritePool,
  canWriteRoom,
  onEdit,
  onAddRoom,
  onDelete,
}: {
  pool: Pool;
  roomCount: number;
  openSpots: number;
  canWritePool: boolean;
  canWriteRoom: boolean;
  onEdit: () => void;
  onAddRoom: () => void;
  onDelete: () => void;
}) {
  const showMenu = canWritePool || canWriteRoom;
  return (
    <div className="flex items-start justify-between gap-2 px-0.5">
      <div className="min-w-0">
        <Link
          to="/stay/pools/$poolId"
          params={{ poolId: pool.id }}
          className="block truncate font-heading text-base tracking-tight hover:underline"
        >
          {poolDisplayName(pool.name)}
        </Link>
        <p className="text-xs tabular-nums text-muted-foreground">
          {roomCount} room{roomCount === 1 ? "" : "s"} · {openSpots} open spot
          {openSpots === 1 ? "" : "s"}
        </p>
      </div>
      {showMenu ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 shrink-0 rounded-full"
                aria-label={`Actions for ${poolDisplayName(pool.name)}`}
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
  const occupied = activeAllotments(room).length;
  const canDelete = occupied === 0;
  const showAssign = canAllot && open > 0;
  const showActions = canWrite || showAssign;

  return (
    <div className="relative flex overflow-hidden rounded-2xl border bg-card/90">
      <StatusRail tone={tone} />
      <Link
        to="/stay/pools/$poolId/rooms/$roomId"
        params={{ poolId: pool.id, roomId: room.id }}
        className="min-w-0 flex-1 py-3.5 pr-2 pl-5 hover:bg-muted/40"
      >
        <RoomOccupancyRow room={room} />
        <p className="mt-2 text-xs text-muted-foreground">
          {roomTypeLabel(room.room_type)}
          {room.floor ? ` · ${room.floor}` : ""}
        </p>
      </Link>
      {showActions ? (
        <div className="flex shrink-0 flex-col items-end justify-center gap-1 py-3 pr-2">
          {showAssign ? (
            <Button
              type="button"
              size="sm"
              className="rounded-full"
              onClick={onAssign}
            >
              Assign guest
            </Button>
          ) : null}
          {canWrite ? (
            <div className="flex items-center gap-0.5">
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
