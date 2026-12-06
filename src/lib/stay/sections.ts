import type { Tone } from "@/components/desk/kit";
import { ApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format";
import {
  categoryLabel,
  conferenceRoleLabel,
  staffCategory,
} from "@/lib/staff/sections";
import type { StaffUser } from "@/lib/staff/types";
import {
  activeAllotments,
  type AllotmentAmendment,
  type AllotmentSource,
  type AllotmentStatus,
  type AmendmentFilter,
  type AmendmentType,
  type AssignCandidate,
  availableBeds,
  type BedAllotment,
  clashingAllotmentSchema,
  type ClashingAllotment,
  isActiveAllotment,
  type Pool,
  type PoolStatus,
  type Room,
  type RoomGender,
  type RoomType,
  roomSharing,
  type SelfState,
} from "@/lib/stay/types";

export function poolStatusLabel(status: PoolStatus) {
  switch (status) {
    case "FULL":
      return "Full";
    case "FILLING_FAST":
      return "Filling fast";
    default:
      return "Open";
  }
}

export function poolTone(status: PoolStatus): Tone {
  switch (status) {
    case "FULL":
      return "danger";
    case "FILLING_FAST":
      return "attention";
    default:
      return "success";
  }
}

export function selfStateLabel(state: SelfState) {
  switch (state) {
    case "ALLOTTED":
      return "Room allotted";
    case "REQUESTED":
      return "Request received";
    default:
      return "No stay yet";
  }
}

export function roomTypeLabel(type: RoomType) {
  switch (type) {
    case "SINGLE":
      return "Single";
    case "TWIN":
      return "Twin";
    case "TRIPLE":
      return "Triple";
    case "DORMITORY":
      return "Dorm";
    case "SUITE":
      return "Suite";
  }
}

export function roomGenderLabel(gender: RoomGender) {
  return gender === "FEMALE" ? "Girls" : "Boys";
}

export function allotmentStatusLabel(status: AllotmentStatus) {
  switch (status) {
    case "PENDING":
      return "Hold";
    case "EXPIRED":
      return "Expired";
    default:
      return "Confirmed";
  }
}

export function allotmentStatusTone(status: AllotmentStatus): Tone {
  switch (status) {
    case "PENDING":
      return "attention";
    case "EXPIRED":
      return "muted";
    default:
      return "success";
  }
}

/** Active stays first, then by check-in time. */
export function sortRoomAllotments(allotments: BedAllotment[], now = Date.now()) {
  return [...allotments].sort((a, b) => {
    const aActive = isActiveAllotment(a, now) ? 0 : 1;
    const bActive = isActiveAllotment(b, now) ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    return new Date(a.check_in_at).getTime() - new Date(b.check_in_at).getTime();
  });
}

export function allotmentSourceLabel(source: AllotmentSource) {
  return source === "PARTNER" ? "Partner" : "Staff";
}

export function amendmentTypeLabel(type: AmendmentType) {
  switch (type) {
    case "EXTENDED":
      return "Extended";
    case "UPGRADED":
      return "Upgraded";
    case "MOVED":
      return "Moved";
    case "SHORTENED":
      return "Shortened";
    case "EXTENDED_AND_UPGRADED":
      return "Extended & Upgraded";
    default:
      return "Updated";
  }
}

export function amendmentFilterLabel(filter: AmendmentFilter) {
  switch (filter) {
    case "amended":
      return "Amended";
    case "extended":
      return "Extended";
    case "upgraded":
      return "Upgraded";
    case "moved":
      return "Moved";
    case "partner":
      return "Partner amended";
    default:
      return "All";
  }
}

const stayAmount = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function formatStayAmount(amount: number) {
  return stayAmount.format(amount);
}

export function amendmentHistory(allotment: BedAllotment): AllotmentAmendment[] {
  const rows = allotment.amendments ?? [];
  if (rows.length > 0) return rows;
  return allotment.latest_amendment ? [allotment.latest_amendment] : [];
}

export function allotmentMatchesAmendmentFilter(
  allotment: BedAllotment,
  filter: AmendmentFilter,
) {
  if (filter === "all") return true;
  const latest = allotment.latest_amendment;
  if (!latest) return false;
  if (filter === "amended") return true;
  if (filter === "partner") return latest.actor_type === "PARTNER";
  if (filter === "extended") {
    return latest.type === "EXTENDED" || latest.type === "EXTENDED_AND_UPGRADED";
  }
  if (filter === "upgraded") {
    return latest.type === "UPGRADED" || latest.type === "EXTENDED_AND_UPGRADED";
  }
  if (filter === "moved") return latest.type === "MOVED";
  return true;
}

export function roomMatchesAmendmentFilter(room: Room, filter?: AmendmentFilter | null) {
  if (!filter || filter === "all") return true;
  return room.allotments.some((allotment) => allotmentMatchesAmendmentFilter(allotment, filter));
}

/** "by Ada (ada@example.com)" or "via Partner API · ₹1,500 · UPG-PAY-123". */
export function amendmentActorLabel(amendment: AllotmentAmendment) {
  if (amendment.actor_type === "PARTNER") {
    const payment = [
      amendment.amount != null ? formatStayAmount(amendment.amount) : null,
      amendment.transaction_id?.trim() || null,
    ].filter(Boolean);
    return payment.length > 0
      ? `via Partner API · ${payment.join(" · ")}`
      : "via Partner API";
  }
  const name = amendment.actor_name?.trim() || "Staff";
  const email = amendment.actor_email?.trim();
  return email ? `by ${name} (${email})` : `by ${name}`;
}

export function amendmentRoomTransition(amendment: AllotmentAmendment) {
  const from = amendment.from_room_number?.trim();
  const to = amendment.to_room_number?.trim();
  if (!from && !to) return null;
  if (from && to && from !== to) return `${from} → ${to}`;
  return to || from;
}

export function amendmentDateChange(amendment: AllotmentAmendment) {
  const fromIn = amendment.from_check_in_at;
  const toIn = amendment.to_check_in_at;
  const fromOut = amendment.from_check_out_at;
  const toOut = amendment.to_check_out_at;
  if (!fromIn || !toIn || !fromOut || !toOut) return null;
  if (fromIn === toIn && fromOut === toOut) return null;
  const before = stayWindowLabel(fromIn, fromOut);
  const after = stayWindowLabel(toIn, toOut);
  if (!before || !after) return null;
  return `${before} → ${after}`;
}

export function readClashingAllotments(error: unknown): ClashingAllotment[] {
  if (!(error instanceof ApiError) || !error.data || typeof error.data !== "object") return [];
  const raw = (error.data as { clashing_allotments?: unknown }).clashing_allotments;
  const parsed = clashingAllotmentSchema.array().safeParse(raw);
  return parsed.success ? parsed.data : [];
}

/** Match a stay guest to the people directory by user id, then email. */
export function findStaffForAllotment(
  staff: readonly StaffUser[],
  allotment: Pick<BedAllotment, "user_id" | "guest_email">,
) {
  const userId = allotment.user_id?.trim();
  if (userId) {
    const byId = staff.find((person) => person.id === userId);
    if (byId) return byId;
  }
  const email = allotment.guest_email.trim().toLowerCase();
  if (!email) return undefined;
  return staff.find((person) => person.email.trim().toLowerCase() === email);
}

/** Guest type / conference role from the directory, same shape as Transport. */
export function isOrganizerCategory(category: string) {
  return category.trim().toLowerCase() === "organizer";
}

export function assignCandidateTypeLabel(category: string) {
  return category.trim() || "Other";
}

export function assignCandidateTypes(rows: AssignCandidate[]) {
  const seen = new Map<string, string>();
  for (const row of rows) {
    const label = assignCandidateTypeLabel(row.category);
    const key = label.toLowerCase();
    if (!seen.has(key)) seen.set(key, label);
  }
  return [...seen.values()].sort((a, b) => {
    const aOrg = isOrganizerCategory(a) ? 0 : 1;
    const bOrg = isOrganizerCategory(b) ? 0 : 1;
    if (aOrg !== bOrg) return aOrg - bOrg;
    return a.localeCompare(b);
  });
}

export function filterAssignCandidates(
  rows: AssignCandidate[],
  query: string,
  types?: string[] | string | null,
) {
  const needle = query.trim().toLowerCase();
  const typeKeys = (Array.isArray(types) ? types : types ? [types] : [])
    .map((type) => type.trim().toLowerCase())
    .filter(Boolean);
  const typeSet = new Set(typeKeys);
  return rows.filter((row) => {
    if (typeSet.size > 0 && !typeSet.has(assignCandidateTypeLabel(row.category).toLowerCase())) {
      return false;
    }
    if (!needle) return true;
    return row.name.toLowerCase().includes(needle) || row.email.toLowerCase().includes(needle);
  });
}

export function sortAssignCandidates(rows: AssignCandidate[]) {
  return [...rows].sort((a, b) => {
    const aOrg = isOrganizerCategory(a.category) ? 0 : 1;
    const bOrg = isOrganizerCategory(b.category) ? 0 : 1;
    if (aOrg !== bOrg) return aOrg - bOrg;
    return a.name.localeCompare(b.name);
  });
}

export function allotmentGuestCategoryLabel(person: StaffUser) {
  return [
    categoryLabel(staffCategory(person)),
    person.conference_role ? conferenceRoleLabel(person.conference_role) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Compact category line for room lists and headers. */
export function roomCategoryLabel(room: Room) {
  const parts = [
    roomGenderLabel(room.gender),
    roomSharing(room) ? "Shared" : "Private",
    room.ac ? "AC" : "Non-AC",
    room.attached_bathroom ? "Attached bath" : "Shared bath",
  ];
  return parts.join(" · ");
}

export function openBeds(pool: Pool) {
  return Math.max(0, pool.capacity - pool.allotted_count);
}

export function fillRatio(pool: Pool) {
  if (pool.capacity <= 0) return 0;
  return Math.min(1, pool.allotted_count / pool.capacity);
}

export function roomFillRatio(room: Room) {
  if (room.capacity <= 0) return 0;
  const open = availableBeds(room);
  return Math.min(1, Math.max(0, (room.capacity - open) / room.capacity));
}

/** Desk copy: stays can stack across nights, so never show guests/capacity as a fraction. */
export function roomOccupancyLabel(room: Room) {
  const stays = activeAllotments(room).length;
  const open = availableBeds(room);
  const openPart = open <= 0 ? "full" : open === 1 ? "1 open" : `${open} open`;
  if (stays === 0) return `Capacity ${room.capacity} · ${openPart}`;
  const stayPart = stays === 1 ? "1 stay" : `${stays} stays`;
  return `${stayPart} · capacity ${room.capacity} · ${openPart}`;
}

export function matchesPool(pool: Pool, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return (
    pool.name.toLowerCase().includes(needle) ||
    pool.location.toLowerCase().includes(needle) ||
    pool.rooms.some((r) => r.number.toLowerCase().includes(needle))
  );
}

const STATUS_ORDER: PoolStatus[] = ["FILLING_FAST", "READY", "FULL"];

export function groupPoolsByUrgency(pools: Pool[]) {
  const groups = STATUS_ORDER.map((status) => ({
    status,
    label: poolStatusLabel(status),
    tone: poolTone(status),
    items: [] as Pool[],
  }));
  const byStatus = new Map(groups.map((g) => [g.status, g]));
  for (const pool of pools) {
    byStatus.get(pool.status)?.items.push(pool);
  }
  for (const group of groups) {
    group.items.sort((a, b) => openBeds(b) - openBeds(a) || a.name.localeCompare(b.name));
  }
  return groups.filter((g) => g.items.length > 0);
}

export function sortRooms(rooms: Room[]) {
  return [...rooms].sort((a, b) => {
    const aOpen = availableBeds(a) > 0 ? 0 : 1;
    const bOpen = availableBeds(b) > 0 ? 0 : 1;
    return aOpen - bOpen || a.number.localeCompare(b.number, undefined, { numeric: true });
  });
}

/** Optional facets for room lists. `null` / undefined = any. */
export type RoomListFilters = {
  gender?: RoomGender | null;
  sharing?: boolean | null;
  ac?: boolean | null;
  attachedBathroom?: boolean | null;
  openOnly?: boolean | null;
  poolId?: string | null;
  amendment?: AmendmentFilter | null;
};

export type PoolRoom = {
  room: Room;
  pool: Pool;
};

export function emptyRoomListFilters(): RoomListFilters {
  return {};
}

export function roomListFiltersActive(filters: RoomListFilters) {
  return (
    filters.gender != null ||
    filters.sharing != null ||
    filters.ac != null ||
    filters.attachedBathroom != null ||
    filters.openOnly != null ||
    filters.poolId != null ||
    (filters.amendment != null && filters.amendment !== "all")
  );
}

export function flattenPoolRooms(pools: Pool[]): PoolRoom[] {
  const items: PoolRoom[] = [];
  for (const pool of pools) {
    for (const room of pool.rooms) {
      items.push({ room, pool });
    }
  }
  return items;
}

export function matchesRoomSearch(item: PoolRoom, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  if (
    item.room.number.toLowerCase().includes(needle) ||
    item.room.floor.toLowerCase().includes(needle) ||
    item.pool.name.toLowerCase().includes(needle) ||
    item.pool.location.toLowerCase().includes(needle)
  ) {
    return true;
  }
  return item.room.allotments.some(
    (a) =>
      a.guest_name.toLowerCase().includes(needle) ||
      a.guest_email.toLowerCase().includes(needle),
  );
}

export function matchesRoomFilters(room: Room, filters: RoomListFilters, poolId?: string) {
  if (filters.poolId != null && (poolId ?? room.pool_id) !== filters.poolId) return false;
  if (filters.gender != null && room.gender !== filters.gender) return false;
  if (filters.sharing != null && roomSharing(room) !== filters.sharing) return false;
  if (filters.ac != null && room.ac !== filters.ac) return false;
  if (filters.attachedBathroom != null && room.attached_bathroom !== filters.attachedBathroom) {
    return false;
  }
  if (filters.openOnly === true && availableBeds(room) <= 0) return false;
  if (filters.openOnly === false && availableBeds(room) > 0) return false;
  if (!roomMatchesAmendmentFilter(room, filters.amendment)) return false;
  return true;
}

export function filterRooms(rooms: Room[], filters: RoomListFilters) {
  if (!roomListFiltersActive(filters)) return rooms;
  return rooms.filter((room) => matchesRoomFilters(room, filters));
}

export function filterPoolRooms(items: PoolRoom[], filters: RoomListFilters, q = "") {
  return items.filter(
    (item) =>
      matchesRoomSearch(item, q) && matchesRoomFilters(item.room, filters, item.pool.id),
  );
}

export function sortPoolRooms(items: PoolRoom[]) {
  return [...items].sort((a, b) => {
    const aOpen = availableBeds(a.room) > 0 ? 0 : 1;
    const bOpen = availableBeds(b.room) > 0 ? 0 : 1;
    return (
      aOpen - bOpen ||
      a.pool.name.localeCompare(b.pool.name) ||
      a.room.number.localeCompare(b.room.number, undefined, { numeric: true })
    );
  });
}

/** Drop trailing smoke-test numeric suffixes from pool titles for list UI. */
export function poolDisplayName(name: string) {
  const trimmed = name.replace(/\s+\d{8,}\s*$/, "").trim();
  return trimmed || name;
}

export function roomListFilterCount(filters: RoomListFilters) {
  return [
    filters.poolId != null,
    filters.gender != null,
    filters.sharing != null,
    filters.ac != null,
    filters.attachedBathroom != null,
    filters.openOnly != null,
    filters.amendment != null && filters.amendment !== "all",
  ].filter(Boolean).length;
}

export type RoomFilterChip = {
  key: keyof RoomListFilters;
  label: string;
};

export function roomFilterChips(
  filters: RoomListFilters,
  pools: Pool[] = [],
): RoomFilterChip[] {
  const chips: RoomFilterChip[] = [];
  if (filters.poolId != null) {
    const pool = pools.find((p) => p.id === filters.poolId);
    chips.push({
      key: "poolId",
      label: pool ? poolDisplayName(pool.name) : "Pool",
    });
  }
  if (filters.gender != null) {
    chips.push({ key: "gender", label: roomGenderLabel(filters.gender) });
  }
  if (filters.sharing != null) {
    chips.push({ key: "sharing", label: filters.sharing ? "Shared" : "Private" });
  }
  if (filters.ac != null) {
    chips.push({ key: "ac", label: filters.ac ? "AC" : "Non-AC" });
  }
  if (filters.attachedBathroom != null) {
    chips.push({
      key: "attachedBathroom",
      label: filters.attachedBathroom ? "Attached bath" : "Shared bath",
    });
  }
  if (filters.openOnly != null) {
    chips.push({ key: "openOnly", label: filters.openOnly ? "Available" : "Full" });
  }
  if (filters.amendment != null && filters.amendment !== "all") {
    chips.push({ key: "amendment", label: amendmentFilterLabel(filters.amendment) });
  }
  return chips;
}

export function clearRoomFilterChip(
  filters: RoomListFilters,
  key: keyof RoomListFilters,
): RoomListFilters {
  return { ...filters, [key]: null };
}

/** Group already-sorted pool rooms, preserving first-seen pool order. */
export function groupPoolRooms(items: PoolRoom[]) {
  const groups: { pool: Pool; rooms: Room[] }[] = [];
  const indexByPool = new Map<string, number>();
  for (const item of items) {
    const existing = indexByPool.get(item.pool.id);
    if (existing == null) {
      indexByPool.set(item.pool.id, groups.length);
      groups.push({ pool: item.pool, rooms: [item.room] });
    } else {
      groups[existing]!.rooms.push(item.room);
    }
  }
  return groups;
}

export function stayWindowLabel(checkIn?: string | null, checkOut?: string | null) {
  if (!checkIn || !checkOut) return null;
  const inDate = new Date(checkIn);
  const outDate = new Date(checkOut);
  if (Number.isNaN(inDate.getTime()) || Number.isNaN(outDate.getTime())) return null;
  return `${formatDateTime(checkIn)} → ${formatDateTime(checkOut)}`;
}

export function deskStats(pools: Pool[]) {
  const open = pools.reduce((n, p) => n + openBeds(p), 0);
  const full = pools.filter((p) => p.status === "FULL").length;
  const filling = pools.filter((p) => p.status === "FILLING_FAST").length;
  return { pools: pools.length, openBeds: open, full, filling };
}
