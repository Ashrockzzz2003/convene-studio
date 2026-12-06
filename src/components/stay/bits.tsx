import { AmendmentBadge, AmendmentFilterPills, AmendmentMarks } from "@/components/stay/amendments";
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
import { CircleHelp, ChevronDown, Mail, MoreHorizontal, Pencil, Phone, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useStaffList } from "@/lib/staff/queries";
import {
  allotmentGuestCategoryLabel,
  allotmentStatusLabel,
  clearRoomFilterChip,
  emptyRoomListFilters,
  fillRatio,
  findStaffForAllotment,
  poolDisplayName,
  poolStatusLabel,
  poolTone,
  roomCategoryLabel,
  roomFillRatio,
  roomOccupancyLabel,
  roomFilterChips,
  roomListFilterCount,
  roomListFiltersActive,
  type RoomListFilters,
  roomTypeLabel,
  stayWindowLabel,
} from "@/lib/stay/sections";
import {
  activeAllotments,
  availableBeds,
  type BedAllotment,
  type Pool,
  type Room,
  type AmendmentFilter,
  type RoomGender,
} from "@/lib/stay/types";
import { cn } from "cn";

const OCCUPANCY_NIGHTS = ["1", "2", "3", "4", "5", "6"] as const;
const OCCUPANCY_STAYS = [
  { name: "A", start: 0, end: 2, note: "1–3 Dec" },
  { name: "B", start: 0, end: 2, note: "1–3 Dec" },
  { name: "C", start: 2, end: 6, note: "3–7 Dec" },
] as const;

/** Help control — opens night-based occupancy guide as a dialog. */
export function StayOccupancyHelp({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn("shrink-0 rounded-full", className)}
        aria-label="How occupancy works"
        onClick={() => setOpen(true)}
      >
        <CircleHelp />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>How occupancy works</DialogTitle>
            <DialogDescription>
              One stay = one spot, only on the nights it covers.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-pretty text-muted-foreground">
              Sharing rooms have that many spots. For any stay window, the desk counts live
              stays that overlap those nights and compares to capacity. Checkout on the
              morning of day N frees the spot for someone checking in that day.
            </p>

            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Twin room · 2 spots · Dec nights
              </p>
              <div
                className="flex flex-col gap-1.5"
                role="img"
                aria-label="Timeline: guests A and B share nights 1 and 2; guest C takes nights 3 through 6 after checkout"
              >
                <div className="flex items-center gap-2">
                  <span className="w-5 shrink-0" aria-hidden />
                  <div className="grid min-w-0 flex-1 grid-cols-6 gap-0">
                    {OCCUPANCY_NIGHTS.map((night) => (
                      <span
                        key={night}
                        className="text-center text-[0.65rem] tabular-nums text-muted-foreground"
                      >
                        {night}
                      </span>
                    ))}
                  </div>
                </div>
                {OCCUPANCY_STAYS.map((stay) => (
                  <div key={stay.name} className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-xs font-medium tabular-nums">
                      {stay.name}
                    </span>
                    <div className="relative h-7 min-w-0 flex-1">
                      <div
                        className="absolute inset-y-0 flex items-center justify-center rounded-md bg-teal-700/85 px-1 text-[0.6rem] font-medium text-teal-50 dark:bg-teal-500/80"
                        style={{
                          left: `${(stay.start / OCCUPANCY_NIGHTS.length) * 100}%`,
                          width: `${((stay.end - stay.start) / OCCUPANCY_NIGHTS.length) * 100}%`,
                        }}
                        title={stay.note}
                      >
                        {stay.note}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                A and B can both stay 1–3. C can take a spot from the 3rd. A third guest for
                1–3 is rejected — both spots are taken those nights.
              </p>
            </div>

            <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
              <li className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-600 dark:bg-amber-400" />
                <span>
                  <span className="font-medium text-foreground">Pending holds</span> — still
                  occupy those nights until they expire or are confirmed.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-slate-500 dark:bg-slate-400" />
                <span>
                  <span className="font-medium text-foreground">Open / full</span> — comes from
                  the API’s night-aware availability, not a raw guest count.
                </span>
              </li>
            </ul>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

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
        className={cn("h-full rounded-full transition-[width] duration-panel ease-smooth", color)}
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
          {roomOccupancyLabel(room)}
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
      <AmendmentFilterPills
        value={filters.amendment}
        onChange={(amendment: AmendmentFilter) => onChange({ ...filters, amendment })}
      />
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

function RoomAmendmentBadges({ guests }: { guests: BedAllotment[] }) {
  const seen = new Set<string>();
  const types = guests.flatMap((guest) => {
    const type = guest.latest_amendment?.type;
    if (!type || seen.has(type)) return [];
    seen.add(type);
    return [type];
  });
  if (types.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1 pt-1">
      {types.map((type) => (
        <AmendmentBadge key={type} type={type} />
      ))}
    </div>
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

function nextStayWindowLabel(guests: BedAllotment[]) {
  if (guests.length === 0) return null;
  const sorted = [...guests].sort(
    (a, b) => new Date(a.check_in_at).getTime() - new Date(b.check_in_at).getTime(),
  );
  return stayWindowLabel(sorted[0]!.check_in_at, sorted[0]!.check_out_at);
}

function GuestContactButton({ guests }: { guests: BedAllotment[] }) {
  const [open, setOpen] = useState(false);
  const staffQuery = useStaffList(undefined, open);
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
              const person = findStaffForAllotment(staffQuery.data ?? [], guest);
              const category = person ? allotmentGuestCategoryLabel(person) : null;
              return (
                <li
                  key={guest.id}
                  className="flex flex-col gap-2 rounded-xl border px-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{guest.guest_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {[category, allotmentStatusLabel(guest.status)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <AmendmentMarks allotment={guest} />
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
  canMove = false,
  onAssign,
  onEdit,
  onDelete,
  onMove,
}: {
  pool: Pool;
  room: Room;
  canWrite: boolean;
  canAllot: boolean;
  /** Accommodation staff can move rooms between pools (members included). */
  canMove?: boolean;
  onAssign: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMove?: () => void;
}) {
  const staffQuery = useStaffList();
  const tone = roomAvailabilityTone(room);
  const open = availableBeds(room);
  const guests = activeAllotments(room);
  const occupied = guests.length;
  const canDelete = occupied === 0;
  const showAssign = canAllot && open > 0;
  const guestLabel = guestNamesLabel(guests);
  const nextWindow = nextStayWindowLabel(guests);
  const singleGuestCategory =
    guests.length === 1
      ? (() => {
          const person = findStaffForAllotment(staffQuery.data ?? [], guests[0]!);
          return person ? allotmentGuestCategoryLabel(person) : null;
        })()
      : null;
  const showMenu = canWrite || (canMove && !!onMove);
  const showActions = canWrite || showAssign || guests.length > 0 || showMenu;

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
          <div className="min-w-0 space-y-0.5">
            <p className="truncate text-sm text-foreground/90">{guestLabel}</p>
            {singleGuestCategory ? (
              <p className="truncate text-xs text-muted-foreground">{singleGuestCategory}</p>
            ) : null}
            {nextWindow ? (
              <p className="truncate text-xs tabular-nums text-muted-foreground">
                {guests.length > 1 ? `Next · ${nextWindow}` : nextWindow}
              </p>
            ) : null}
            <RoomAmendmentBadges guests={guests} />
          </div>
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
          {showMenu ? (
            <div className="ml-auto flex items-center gap-0.5">
              {canWrite ? (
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
              ) : null}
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
                <DropdownMenuContent align="end" className="w-44">
                  {canWrite ? (
                    <DropdownMenuItem onClick={onEdit}>Edit room</DropdownMenuItem>
                  ) : null}
                  {canMove && onMove ? (
                    <DropdownMenuItem onClick={onMove}>Move to pool</DropdownMenuItem>
                  ) : null}
                  {canWrite ? (
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={!canDelete}
                      onClick={onDelete}
                    >
                      Delete room
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
