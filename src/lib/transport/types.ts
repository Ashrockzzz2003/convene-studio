import { z } from "zod";
import {
  normalizeConferenceRole,
  normalizeStaffCategory,
  type ConferenceRole,
  type StaffCategory,
} from "@/lib/staff/types";

/** Mirrors backend `internal/models/transport` and Android `TransportModels.kt`. */

export const LEGS = ["pickup", "drop"] as const;
export type TransportLeg = (typeof LEGS)[number];

export const LEG_STATUSES = ["SCHEDULED", "ALLOTTED", "DONE", "CANCELLED"] as const;
export type LegStatus = (typeof LEG_STATUSES)[number];

export const DERIVED_STATUSES = ["OPEN", "COMPLETED", "CANCELLED"] as const;
export type DerivedStatus = (typeof DERIVED_STATUSES)[number];

/** Off-campus / guest-side places. AB3/AB2 allowed for older rows and desk edits. */
export const OFF_CAMPUS_LOCATIONS = ["AIRPORT", "RAILWAY_STATION", "GOOGLE_MAPS_URL"] as const;
export const LEG_LOCATIONS = [
  ...OFF_CAMPUS_LOCATIONS,
  "AB3_FRONT_DESK",
  "AB2_FRONT_DESK",
] as const;
export type LegLocation = (typeof LEG_LOCATIONS)[number];

export const CAMPUS_LOCATIONS = ["COLLEGE", "AB3_FRONT_DESK", "AB2_FRONT_DESK"] as const;
export type CampusLocation = (typeof CAMPUS_LOCATIONS)[number];

export const CAB_TYPES = ["COLLEGE", "PRIVATE"] as const;
export type CabType = (typeof CAB_TYPES)[number];

export const CHANGE_INTENTS = ["CANCEL", "RESCHEDULE"] as const;
export type ChangeIntent = (typeof CHANGE_INTENTS)[number];

export const fleetSchema = z.object({
  registration_number: z.string(),
  driver_name: z.string(),
  driver_contact: z.string(),
  car_model: z.string(),
});

export const scheduleLegSchema = z.object({
  location: z.enum(LEG_LOCATIONS),
  campus_location: z.enum(CAMPUS_LOCATIONS).nullish(),
  maps_url: z.string().nullish(),
  expected_at: z.string(),
});

export const changeRequestSchema = z.object({
  intent: z.enum(CHANGE_INTENTS),
  message: z.string(),
  proposed_schedule: scheduleLegSchema.nullish(),
  requested_at: z.string(),
});

export const legSchema = z.object({
  status: z.enum(LEG_STATUSES),
  location: z.enum(LEG_LOCATIONS),
  campus_location: z.enum(CAMPUS_LOCATIONS).catch("COLLEGE"),
  maps_url: z.string().nullish(),
  expected_at: z.string(),
  cab_type: z.enum(CAB_TYPES).nullish(),
  fleet: fleetSchema.nullish(),
  distance_km: z.number().nullish(),
  cancellation_reason: z.string().nullish(),
  change_request: changeRequestSchema.nullish(),
});

export const transportRequestSchema = z
  .object({
    id: z.string(),
    org_id: z.string().optional(),
    derived_status: z.enum(DERIVED_STATUSES),
    requester_user_id: z.string().nullish(),
    guest_name: z.string(),
    guest_email: z.string(),
    /** Joined from user by guest_email — omitted when no matching account. */
    type: z.string().nullish(),
    conference_role: z.string().nullish(),
    notes: z.string().nullish(),
    pickup: legSchema.nullish(),
    drop: legSchema.nullish(),
    provisional_password: z.string().nullish(),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .transform((request) => {
    const { type: wire, conference_role, ...rest } = request;
    return {
      ...rest,
      type: wire ? (normalizeStaffCategory(wire) as StaffCategory) : null,
      conference_role: normalizeConferenceRole(conference_role) as ConferenceRole | null,
    };
  });

export const transportListSchema = z.object({
  requests: z.array(transportRequestSchema).default([]),
});

export const selfTransportSchema = z.object({
  request: transportRequestSchema.nullish(),
});

export type Fleet = z.infer<typeof fleetSchema>;
export type ScheduleLeg = z.infer<typeof scheduleLegSchema>;
export type ChangeRequest = z.infer<typeof changeRequestSchema>;
export type TripLeg = z.infer<typeof legSchema>;
export type TransportRequest = z.infer<typeof transportRequestSchema>;

export interface LegScheduleDraft {
  location: LegLocation;
  expectedAt: string;
  mapsUrl?: string | null;
  campusLocation?: CampusLocation | null;
}

export interface TransportDraft {
  guestName: string;
  guestEmail: string;
  notes?: string;
  pickup?: LegScheduleDraft | null;
  drop?: LegScheduleDraft | null;
}

export interface AllotDraft {
  leg: TransportLeg;
  cabType: CabType;
  registrationNumber: string;
  driverName: string;
  driverContact: string;
  carModel: string;
}

export interface ChangeRequestDraft {
  leg: TransportLeg;
  intent: ChangeIntent;
  message: string;
  proposed?: LegScheduleDraft | null;
}

export function deriveStatus(pickup?: TripLeg | null, drop?: TripLeg | null): DerivedStatus {
  const legs = [pickup, drop].filter(Boolean) as TripLeg[];
  if (legs.some((l) => l.status === "SCHEDULED" || l.status === "ALLOTTED")) return "OPEN";
  if (legs.length > 0 && legs.every((l) => l.status === "CANCELLED")) return "CANCELLED";
  return "COMPLETED";
}

export function isOpenLeg(status: LegStatus) {
  return status === "SCHEDULED" || status === "ALLOTTED";
}

export function requestLeg(request: TransportRequest, leg: TransportLeg): TripLeg | null {
  return (leg === "pickup" ? request.pickup : request.drop) ?? null;
}

export function toScheduleBody(draft: LegScheduleDraft, guest = false) {
  return {
    location: draft.location,
    maps_url:
      draft.location === "GOOGLE_MAPS_URL" ? (draft.mapsUrl?.trim() || null) : null,
    expected_at: draft.expectedAt,
    campus_location: guest ? undefined : (draft.campusLocation ?? undefined),
  };
}
