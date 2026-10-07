import { z } from "zod";
import { ALLOTMENT_SOURCES, ALLOTMENT_STATUSES } from "@/lib/stay/types";

export const REGISTRATION_STATUSES = ["pending", "done"] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const registrationStaySchema = z.object({
  allotment_id: z.string(),
  room_id: z.string(),
  status: z.enum(ALLOTMENT_STATUSES).catch("CONFIRMED"),
  source: z.enum(ALLOTMENT_SOURCES).catch("PARTNER"),
  check_in_at: z.string(),
  check_out_at: z.string(),
});

export const registrationSchema = z.object({
  email: z.string(),
  name: z.string(),
  phone: z.string().nullish(),
  category: z.string().catch(""),
  status: z.enum(REGISTRATION_STATUSES).catch("pending"),
  registration_transaction_ids: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? []),
  stay: registrationStaySchema.nullish(),
});

export const registrationListSchema = z.object({
  registrations: z.array(registrationSchema).default([]),
});

export const syncReportSchema = z.object({
  pending: z.number(),
  done: z.number(),
  total: z.number(),
  registrations: z.array(registrationSchema).default([]),
});

export type RegistrationStay = z.infer<typeof registrationStaySchema>;
export type Registration = z.infer<typeof registrationSchema>;
export type SyncReport = z.infer<typeof syncReportSchema>;
