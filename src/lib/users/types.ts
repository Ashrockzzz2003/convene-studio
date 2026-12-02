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

export const complimentaryStaySchema = z.object({
  check_in_at: z.string(),
  check_out_at: z.string(),
});

export const registrationPaperSchema = z.object({
  paper_id: z.string(),
  title: z.string().catch(""),
});

export const registrationGroupSchema = z.object({
  id: z.string(),
  institution: z.string().catch(""),
  coordinator_name: z.string().catch(""),
  coordinator_email: z.string().catch(""),
  is_coordinator: z.boolean().catch(false),
});

export const deskMarkerSchema = z.object({
  email: z.string(),
  name: z.string().catch(""),
});

/** Member list omits papers, stay, group, and transaction ids; detail sends them (possibly empty). Present/kit are on every row. */
export const registrationSchema = z.object({
  email: z.string(),
  name: z.string(),
  phone: z.string().nullish(),
  category: z.string().catch(""),
  affiliation: z.string().catch(""),
  status: z.enum(REGISTRATION_STATUSES).catch("pending"),
  present: z.boolean().catch(false),
  present_at: z.string().nullish(),
  present_by: deskMarkerSchema.nullish(),
  kit_issued: z.boolean().catch(false),
  kit_issued_at: z.string().nullish(),
  kit_issued_by: deskMarkerSchema.nullish(),
  mentee: z.boolean().catch(false),
  papers: z.array(registrationPaperSchema).nullish(),
  registration_transaction_ids: z.array(z.string()).nullish(),
  stay: registrationStaySchema.nullish(),
  complimentary_stay: complimentaryStaySchema.nullish(),
  group: registrationGroupSchema.nullish(),
});

export const registrationListSchema = z.object({
  registrations: z.array(registrationSchema).default([]),
});

export const menteeSchema = z.object({
  email: z.string(),
  name: z.string(),
  whatsapp: z.string().catch(""),
  country: z.string().nullish(),
  state: z.string().nullish(),
  city: z.string().nullish(),
  first_time: z.boolean().catch(false),
  affiliation: z.string().catch(""),
  role: z.string().catch(""),
  goal: z.string().catch(""),
  mentee: z.boolean().catch(true),
  status: z.string().catch(""),
  present: z.boolean().catch(false),
  present_at: z.string().nullish(),
  present_by: deskMarkerSchema.nullish(),
  kit_issued: z.boolean().catch(false),
  kit_issued_at: z.string().nullish(),
  kit_issued_by: deskMarkerSchema.nullish(),
});

export const menteeListSchema = z.object({
  mentees: z.array(menteeSchema).default([]),
});

const moneySchema = z.object({
  payments: z.number().catch(0),
  amount: z.number().catch(0),
  gst: z.number().catch(0),
  amount_with_gst: z.number().catch(0),
});

const purposeRevenueSchema = moneySchema.extend({
  purpose: z.string().catch(""),
});

const categoryRevenueSchema = moneySchema.extend({
  category: z.string().catch(""),
});

const revenueReceiptSchema = z.object({
  purpose: z.string().catch(""),
  category: z.string().catch(""),
  name: z.string().catch(""),
  email: z.string().catch(""),
  phone: z.string().nullish(),
  transaction_id: z.string().catch(""),
  amount: z.number().catch(0),
  gst: z.number().catch(0),
  amount_with_gst: z.number().catch(0),
  paid_at: z.string(),
});

export const revenueSchema = z.object({
  currency: z.string().catch("INR"),
  earned: moneySchema,
  by_purpose: z.array(purposeRevenueSchema).catch([]),
  registration_by_category: z.array(categoryRevenueSchema).catch([]),
  receipts: z.array(revenueReceiptSchema).catch([]),
  failed: moneySchema,
});

export const syncReportSchema = z.object({
  pending: z.number(),
  done: z.number(),
  total: z.number(),
  registrations: z.array(registrationSchema).default([]),
  revenue: revenueSchema.optional(),
});

export type RegistrationStay = z.infer<typeof registrationStaySchema>;
export type ComplimentaryStay = z.infer<typeof complimentaryStaySchema>;
export type RegistrationPaper = z.infer<typeof registrationPaperSchema>;
export type RegistrationGroup = z.infer<typeof registrationGroupSchema>;
export type Registration = z.infer<typeof registrationSchema>;
export type Mentee = z.infer<typeof menteeSchema>;
export type RevenueMoney = z.infer<typeof moneySchema>;
export type Revenue = z.infer<typeof revenueSchema>;
export type RevenueReceipt = z.infer<typeof revenueReceiptSchema>;
export type SyncReport = z.infer<typeof syncReportSchema>;
