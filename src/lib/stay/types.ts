import { z } from "zod";

/** Mirrors backend `internal/models/accommodation` + Android `AccommodationModels`. */

export const ROOM_TYPES = ["SINGLE", "TWIN", "TRIPLE", "DORMITORY", "SUITE"] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const ROOM_GENDERS = ["MALE", "FEMALE"] as const;
export type RoomGender = (typeof ROOM_GENDERS)[number];

export const ALLOTMENT_STATUSES = ["PENDING", "CONFIRMED", "EXPIRED"] as const;
export type AllotmentStatus = (typeof ALLOTMENT_STATUSES)[number];

export const ALLOTMENT_SOURCES = ["STAFF", "PARTNER"] as const;
export type AllotmentSource = (typeof ALLOTMENT_SOURCES)[number];

export const AMENDMENT_TYPES = [
  "EXTENDED",
  "UPGRADED",
  "MOVED",
  "SHORTENED",
  "EXTENDED_AND_UPGRADED",
  "UPDATED",
] as const;
export type AmendmentType = (typeof AMENDMENT_TYPES)[number];

export const AMENDMENT_ACTORS = ["STAFF", "PARTNER"] as const;
export type AmendmentActor = (typeof AMENDMENT_ACTORS)[number];

/** Stay-home pills. `all` is the unfiltered list. */
export const AMENDMENT_FILTERS = [
  "all",
  "amended",
  "extended",
  "upgraded",
  "moved",
  "partner",
] as const;
export type AmendmentFilter = (typeof AMENDMENT_FILTERS)[number];

export const POOL_STATUSES = ["READY", "FILLING_FAST", "FULL"] as const;
export type PoolStatus = (typeof POOL_STATUSES)[number];

export const SELF_STATES = ["NOT_REQUESTED", "REQUESTED", "ALLOTTED"] as const;
export type SelfState = (typeof SELF_STATES)[number];

export const allotmentAmendmentSchema = z.object({
  id: z.string(),
  type: z.enum(AMENDMENT_TYPES).catch("UPDATED"),
  reason: z.string().nullish(),
  message: z.string().nullish(),
  from_room_id: z.string().nullish(),
  from_room_number: z.string().nullish(),
  to_room_id: z.string().nullish(),
  to_room_number: z.string().nullish(),
  from_check_in_at: z.string().nullish(),
  to_check_in_at: z.string().nullish(),
  from_check_out_at: z.string().nullish(),
  to_check_out_at: z.string().nullish(),
  transaction_id: z.string().nullish(),
  amount: z.number().nullish(),
  actor_type: z.enum(AMENDMENT_ACTORS).catch("STAFF"),
  actor_name: z.string().nullish(),
  actor_email: z.string().nullish(),
  created_at: z.string(),
});

export const clashingAllotmentSchema = z.object({
  id: z.string(),
  guest_name: z.string(),
  guest_email: z.string(),
  check_in_at: z.string(),
  check_out_at: z.string(),
});

export const bedAllotmentSchema = z.object({
  id: z.string(),
  room_id: z.string(),
  user_id: z.string().optional(),
  guest_name: z.string(),
  guest_email: z.string(),
  guest_phone: z.string().nullish(),
  guest_gender: z.enum(ROOM_GENDERS).nullish(),
  status: z.enum(ALLOTMENT_STATUSES).catch("CONFIRMED"),
  source: z.enum(ALLOTMENT_SOURCES).catch("STAFF"),
  partner_ref: z.string().nullish(),
  registration_transaction_ids: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? []),
  payment_transaction_id: z.string().nullish(),
  payment_amount: z.number().nullish(),
  paid_at: z.string().nullish(),
  notes: z.string().nullish(),
  check_in_at: z.string(),
  check_out_at: z.string(),
  expires_at: z.string().nullish(),
  confirmed_at: z.string().nullish(),
  allotted_at: z.string(),
  provisional_password: z.string().nullish(),
  latest_amendment: allotmentAmendmentSchema.nullish(),
  amendments: z.array(allotmentAmendmentSchema).nullish(),
});

export const roomSchema = z.object({
  id: z.string(),
  pool_id: z.string(),
  number: z.string(),
  floor: z.string(),
  room_type: z.enum(ROOM_TYPES).catch("TWIN"),
  capacity: z.number(),
  gender: z.enum(ROOM_GENDERS).catch("MALE"),
  ac: z.boolean().catch(false),
  attached_bathroom: z.boolean().catch(true),
  sharing: z.boolean().optional(),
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

export const assignCandidateSchema = z.object({
  email: z.string(),
  name: z.string(),
  category: z.string().catch(""),
  complimentary_stay: z
    .object({
      check_in_at: z.string(),
      check_out_at: z.string(),
    })
    .nullish(),
});

export const assignCandidatesSchema = z
  .object({
    candidates: z.array(assignCandidateSchema).default([]),
  })
  .transform((value) => value.candidates);

export type AllotmentAmendment = z.infer<typeof allotmentAmendmentSchema>;
export type ClashingAllotment = z.infer<typeof clashingAllotmentSchema>;
export type BedAllotment = z.infer<typeof bedAllotmentSchema>;
export type Room = z.infer<typeof roomSchema>;
export type Pool = z.infer<typeof poolSchema>;
export type SelfStatus = z.infer<typeof selfStatusSchema>;
export type AssignCandidate = z.infer<typeof assignCandidateSchema>;

export interface PoolDraft {
  name: string;
  location: string;
}

export interface RoomDraft {
  number: string;
  floor: string;
  roomType: RoomType;
  capacity: number;
  gender: RoomGender;
  ac: boolean;
  attachedBathroom: boolean;
  notes?: string | null;
}

export interface BedAllotDraft {
  guestName: string;
  guestEmail: string;
  notes?: string | null;
  checkInAt: string;
  checkOutAt: string;
}

/** Staff PATCH of an existing bed. Omitted fields stay as they are. */
export interface BedAllotUpdate {
  roomId?: string | null;
  notes?: string | null;
  checkInAt?: string;
  checkOutAt?: string;
  amendmentType?: AmendmentType | null;
  amendmentReason?: string | null;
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

/** Active beds: confirmed, or pending holds that have not lapsed. */
export function isActiveAllotment(allotment: BedAllotment, now = Date.now()) {
  if (allotment.status === "EXPIRED") return false;
  if (allotment.status === "PENDING" && allotment.expires_at) {
    const expires = new Date(allotment.expires_at).getTime();
    if (!Number.isNaN(expires) && expires <= now) return false;
  }
  return true;
}

export function activeAllotments(room: Room, now = Date.now()) {
  return room.allotments.filter((a) => isActiveAllotment(a, now));
}

export function roomSharing(room: Pick<Room, "capacity" | "sharing">) {
  if (typeof room.sharing === "boolean") return room.sharing;
  return room.capacity > 1;
}

export function availableBeds(room: Room) {
  if (typeof room.available_beds === "number") return Math.max(0, room.available_beds);
  return Math.max(0, room.capacity - activeAllotments(room).length);
}

export function derivePoolStatus(capacity: number, allotted: number): PoolStatus {
  if (capacity <= 0) return "READY";
  if (allotted >= capacity) return "FULL";
  if (allotted / capacity >= 0.7) return "FILLING_FAST";
  return "READY";
}
