import type { Tone } from "@/components/desk/kit";
import {
  availableBeds,
  type Pool,
  type PoolStatus,
  type Room,
  type RoomType,
  type SelfState,
} from "@/lib/stay/types";

export function poolStatusLabel(status: PoolStatus) {
  switch (status) {
    case "FULL":
      return "Full";
    case "FILLING_FAST":
      return "Filling fast";
    default:
      return "Open beds";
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

export function openBeds(pool: Pool) {
  return Math.max(0, pool.capacity - pool.allotted_count);
}

export function fillRatio(pool: Pool) {
  if (pool.capacity <= 0) return 0;
  return Math.min(1, pool.allotted_count / pool.capacity);
}

export function roomFillRatio(room: Room) {
  if (room.capacity <= 0) return 0;
  return Math.min(1, room.allotments.length / room.capacity);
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

export function stayWindowLabel(checkIn?: string | null, checkOut?: string | null) {
  if (!checkIn || !checkOut) return null;
  const inDate = new Date(checkIn);
  const outDate = new Date(checkOut);
  if (Number.isNaN(inDate.getTime()) || Number.isNaN(outDate.getTime())) return null;
  const fmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
  return `${fmt.format(inDate)} → ${fmt.format(outDate)}`;
}

export function deskStats(pools: Pool[]) {
  const open = pools.reduce((n, p) => n + openBeds(p), 0);
  const full = pools.filter((p) => p.status === "FULL").length;
  const filling = pools.filter((p) => p.status === "FILLING_FAST").length;
  return { pools: pools.length, openBeds: open, full, filling };
}
