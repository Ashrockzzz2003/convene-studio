import { z } from "zod";

export const ALLOTMENT_STATUSES = ["upcoming", "active", "done", "cancelled"] as const;
export type AllotmentStatus = (typeof ALLOTMENT_STATUSES)[number];

export const ALLOTMENT_TARGETS = [
  "venue",
  "event",
  "poster",
  "transport_request",
  "accommodation_pool",
  "accommodation_room",
] as const;
export type AllotmentTargetType = (typeof ALLOTMENT_TARGETS)[number];

export const staffAllotmentSchema = z.object({
  id: z.string(),
  org_id: z.string(),
  org_member_id: z.string(),
  target_type: z.string(),
  target_id: z.string(),
  venue_id: z.string().nullish(),
  title: z.string(),
  description: z.string().nullish(),
  status: z.string(),
  start_at: z.string().nullish(),
  end_at: z.string().nullish(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const staffAllotmentListSchema = z.object({
  allotments: z.array(staffAllotmentSchema).default([]),
});

export type StaffAllotment = z.infer<typeof staffAllotmentSchema>;

export type ListAllotmentFilters = {
  orgId?: string;
  venueId?: string;
  eventId?: string;
  targetType?: string;
  targetId?: string;
  mine?: boolean;
};

export type AllotmentDraft = {
  orgId: string;
  targetType: AllotmentTargetType;
  targetId: string;
  userId: string;
  venueId?: string | null;
  title: string;
  description?: string | null;
  status?: AllotmentStatus;
  startAt?: string | null;
  endAt?: string | null;
};

export type AllotmentUpdateDraft = {
  userId?: string;
  venueId?: string | null;
  title?: string;
  description?: string | null;
  status?: AllotmentStatus;
  startAt?: string | null;
  endAt?: string | null;
};
