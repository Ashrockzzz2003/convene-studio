import { z } from "zod";

/** Mirrors `internal/models/event/models.go`. */

export const TRANSPORT_STATUSES = ["NONE", "NEW", "ALLOTTED"] as const;
export const STAY_STATES = ["NOT_REQUESTED", "REQUESTED", "ALLOTTED"] as const;

export const speakerSchema = z.object({
  id: z.string(),
  event_id: z.string(),
  user_id: z.string(),
  name: z.string(),
  email: z.string(),
  title: z.string().nullish(),
  transport: z
    .object({
      status: z.enum(TRANSPORT_STATUSES).catch("NONE"),
      request_id: z.string().nullish(),
    })
    .catch({ status: "NONE" }),
  accommodation: z
    .object({
      state: z.enum(STAY_STATES).catch("NOT_REQUESTED"),
      pool_name: z.string().nullish(),
      room_number: z.string().nullish(),
      check_in_at: z.string().nullish(),
      check_out_at: z.string().nullish(),
    })
    .catch({ state: "NOT_REQUESTED" }),
  created_at: z.string(),
  updated_at: z.string(),
});

export const eventSchema = z.object({
  id: z.string(),
  org_id: z.string(),
  venue_id: z.string(),
  venue_name: z.string(),
  name: z.string(),
  description: z.string().default(""),
  start_at: z.string(),
  end_at: z.string(),
  poster_url: z.string().nullish(),
  speaker_count: z.number().default(0),
  speakers: z
    .array(speakerSchema)
    .nullish()
    .transform((s) => s ?? []),
  latest_status: z
    .object({ id: z.string(), message: z.string(), severity: z.string(), created_at: z.string() })
    .nullish(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const registrationSchema = z.object({
  id: z.string(),
  event_id: z.string(),
  name: z.string(),
  email: z.string(),
  organization: z.string().nullish(),
  created_at: z.string(),
});

export const entrySchema = z.object({
  id: z.string(),
  event_id: z.string(),
  kind: z.enum(["REGISTERED", "AD_HOC"]),
  registration_id: z.string().nullish(),
  attendee_name: z.string(),
  email: z.string().nullish(),
  organization: z.string().nullish(),
  gate_note: z.string().nullish(),
  entered_by: z.string(),
  entered_at: z.string(),
  updated_at: z.string(),
});

export const eventListSchema = z.object({ events: z.array(eventSchema).default([]) });
export const speakerListSchema = z.object({ speakers: z.array(speakerSchema).default([]) });
export const registrationListSchema = z.object({
  registrations: z.array(registrationSchema).default([]),
});
export const entryListSchema = z.object({ entries: z.array(entrySchema).default([]) });

export type ConveneEvent = z.infer<typeof eventSchema>;
export type Speaker = z.infer<typeof speakerSchema>;
export type Registration = z.infer<typeof registrationSchema>;
export type Entry = z.infer<typeof entrySchema>;

export interface EventDraft {
  venueId: string;
  name: string;
  description: string;
  startAt: string;
  endAt: string;
}

export interface PersonDraft {
  name: string;
  email: string;
  /** Speaker title or registration organisation. */
  extra: string;
}

export interface WalkInDraft {
  name: string;
  email: string;
  organization: string;
  gateNote: string;
}
