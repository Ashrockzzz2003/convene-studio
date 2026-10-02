import { z } from "zod";
import { ORG_IDS } from "@/lib/access";

/** API whitelist — finance/procurement not supported yet. */
export const STATUS_TARGET_TYPES = [
  "venue",
  "event",
  "transport_request",
  "accommodation_pool",
  "accommodation_room",
  "poster",
] as const;
export type StatusTargetType = (typeof STATUS_TARGET_TYPES)[number];

export const STATUS_CATEGORIES = [
  "INFO",
  "WARNING",
  "BLOCKER",
  "FINANCE",
  "ACCOMMODATION",
  "TRANSPORT",
] as const;
export type StatusCategory = (typeof STATUS_CATEGORIES)[number];

export const STATUS_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type StatusSeverity = (typeof STATUS_SEVERITIES)[number];

export const STATUS_SOURCES = ["MANUAL", "AI_GENERATED"] as const;
export type StatusSource = (typeof STATUS_SOURCES)[number];

export const statusUpdateSchema = z.object({
  id: z.string(),
  org_id: z.string(),
  target_type: z.string(),
  target_id: z.string(),
  title: z.string().nullish(),
  message: z.string(),
  category: z.string().catch("INFO"),
  severity: z.string().catch("LOW"),
  source: z.string().catch("MANUAL"),
  author_user_id: z.string(),
  author_name: z.string().nullish(),
  author_email: z.string().nullish(),
  meta: z.unknown().nullish(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const statusUpdateListSchema = z.object({
  updates: z.array(statusUpdateSchema).default([]),
});

export type StatusUpdate = z.infer<typeof statusUpdateSchema>;

export type StatusTarget = {
  type: StatusTargetType;
  id: string;
  orgId: string;
};

export type StatusCreateDraft = {
  orgId: string;
  targetType: StatusTargetType;
  targetId: string;
  message: string;
  title?: string | null;
  category?: StatusCategory;
  severity?: StatusSeverity;
};

export type StatusUpdateDraft = {
  message?: string;
  title?: string | null;
  category?: StatusCategory;
  severity?: StatusSeverity;
};

export function isStatusTargetType(value: string): value is StatusTargetType {
  return (STATUS_TARGET_TYPES as readonly string[]).includes(value);
}

export function normalizeCategory(value?: string | null): StatusCategory {
  const key = (value ?? "INFO").trim().toUpperCase();
  return (STATUS_CATEGORIES as readonly string[]).includes(key)
    ? (key as StatusCategory)
    : "INFO";
}

export function normalizeSeverity(value?: string | null): StatusSeverity {
  const key = (value ?? "LOW").trim().toUpperCase();
  return (STATUS_SEVERITIES as readonly string[]).includes(key)
    ? (key as StatusSeverity)
    : "LOW";
}

export function isManualSource(source?: string | null): boolean {
  return (source ?? "MANUAL").toUpperCase() !== "AI_GENERATED";
}

/** Default org for target types that aren't venue/event-scoped. */
export function defaultOrgForTarget(type: StatusTargetType): string {
  switch (type) {
    case "venue":
    case "event":
      return ORG_IDS.hall;
    case "transport_request":
      return ORG_IDS.transport;
    case "accommodation_pool":
    case "accommodation_room":
      return ORG_IDS.accommodation;
    case "poster":
      return ORG_IDS.pr;
  }
}
