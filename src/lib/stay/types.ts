import { z } from "zod";

/** Mirrors backend `internal/models/accommodation` + Android `AccommodationModels`. */

export const ROOM_TYPES = ["SINGLE", "TWIN", "TRIPLE", "DORMITORY", "SUITE"] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const POOL_STATUSES = ["READY", "FILLING_FAST", "FULL"] as const;
export type PoolStatus = (typeof POOL_STATUSES)[number];

export const SELF_STATES = ["NOT_REQUESTED", "REQUESTED", "ALLOTTED"] as const;
export type SelfState = (typeof SELF_STATES)[number];

export const bedAllotmentSchema = z.object({
  id: z.string(),
  room_id: z.string(),
  user_id: z.string().optional(),
  guest_name: z.string(),
  guest_email: z.string(),
  notes: z.string().nullish(),
  check_in_at: z.string(),
  check_out_at: z.string(),
  allotted_at: z.string(),
  provisional_password: z.string().nullish(),
});

export const roomSchema = z.object({
  id: z.string(),
  pool_id: z.string(),
  number: z.string(),
  floor: z.string(),
  room_type: z.enum(ROOM_TYPES).catch("TWIN"),
  capacity: z.number(),
  notes: z.string().nullish(),
  available_beds: z.number().optional(),
  allotments: z.array(bedAllotmentSchema).nullish().transform((v) => v ?? []),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const poolSchema = z.object({
  id: z.string(),
  org_id: z.string().optional(),
  name: z.string(),
  location: z.string(),
  status: z.enum(POOL_STATUSES).catch("READY"),
  capacity: z.number().default(0),
  allotted_count: z.number().default(0),
  rooms: z.array(roomSchema).nullish().transform((v) => v ?? []),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const poolListSchema = z.union([
  z.array(poolSchema),
  z.object({ pools: z.array(poolSchema).default([]) }).transform((v) => v.pools),
]);

export const roomListSchema = z.union([
  z.array(roomSchema),
  z.object({ rooms: z.array(roomSchema).default([]) }).transform((v) => v.rooms),
]);

export const selfStatusSchema = z.object({
  state: z.enum(SELF_STATES).catch("NOT_REQUESTED"),
  pool_name: z.string().nullish(),
  room_number: z.string().nullish(),
  allotment_id: z.string().nullish(),
  check_in_at: z.string().nullish(),
  check_out_at: z.string().nullish(),
});

export type BedAllotment = z.infer<typeof bedAllotmentSchema>;
export type Room = z.infer<typeof roomSchema>;
export type Pool = z.infer<typeof poolSchema>;
export type SelfStatus = z.infer<typeof selfStatusSchema>;

export interface PoolDraft {
  name: string;
  location: string;
}

export interface RoomDraft {
  number: string;
  floor: string;
  roomType: RoomType;
  capacity: number;
  notes?: string | null;
}

export interface BedAllotDraft {
  guestName: string;
  guestEmail: string;
  notes?: string | null;
  checkInAt: string;
  checkOutAt: string;
}

export interface StayRequestDraft {
  checkInAt: string;
  checkOutAt: string;
}

/** Default stay window: check-in tomorrow 14:00 local-ish via ISO, 3 nights. */
export function defaultStayWindow(nights = 3): { checkInAt: string; checkOutAt: string } {
  const checkIn = new Date();
  checkIn.setDate(checkIn.getDate() + 1);
  checkIn.setHours(14, 0, 0, 0);
  const checkOut = new Date(checkIn);
  checkOut.setDate(checkOut.getDate() + nights);
  checkOut.setHours(11, 0, 0, 0);
  return { checkInAt: checkIn.toISOString(), checkOutAt: checkOut.toISOString() };
}

export function availableBeds(room: Room) {
  if (typeof room.available_beds === "number") return Math.max(0, room.available_beds);
  return Math.max(0, room.capacity - room.allotments.length);
}

export function derivePoolStatus(capacity: number, allotted: number): PoolStatus {
  if (capacity <= 0) return "READY";
  if (allotted >= capacity) return "FULL";
  if (allotted / capacity >= 0.7) return "FILLING_FAST";
  return "READY";
}
