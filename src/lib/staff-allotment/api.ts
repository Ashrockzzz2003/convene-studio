import { z } from "zod";
import { apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  type AllotmentDraft,
  type AllotmentUpdateDraft,
  type ListAllotmentFilters,
  type StaffAllotment,
  staffAllotmentListSchema,
  staffAllotmentSchema,
} from "@/lib/staff-allotment/types";

const path = (id?: string) =>
  id ? `/staffallotment/${encodeURIComponent(id)}` : "/staffallotment";

export async function listStaffAllotments(
  filters: ListAllotmentFilters = {},
  signal?: AbortSignal,
): Promise<StaffAllotment[]> {
  if (USE_MOCK_API) return mock.list(filters);
  const targetType = filters.eventId
    ? "event"
    : filters.targetType && filters.targetId
      ? filters.targetType
      : undefined;
  const targetId = filters.eventId ?? filters.targetId;
  const data = await apiRequest(path(), {
    schema: staffAllotmentListSchema,
    signal,
    params: {
      org_id: filters.orgId || undefined,
      venue_id: filters.venueId || undefined,
      target_type: targetType || undefined,
      target_id: targetId || undefined,
      mine: filters.mine ? "true" : undefined,
    },
  });
  return data.allotments;
}

export async function getStaffAllotment(id: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.get(id);
  return apiRequest(path(id), { schema: staffAllotmentSchema, signal });
}

export async function createStaffAllotment(draft: AllotmentDraft) {
  if (USE_MOCK_API) return mock.create(draft);
  return apiRequest(path(), {
    method: "POST",
    body: {
      org_id: draft.orgId,
      target_type: draft.targetType,
      target_id: draft.targetId,
      user_id: draft.userId,
      venue_id: draft.venueId || null,
      title: draft.title.trim(),
      description: draft.description?.trim() || null,
      status: draft.status || null,
      start_at: draft.startAt || null,
      end_at: draft.endAt || null,
    },
    schema: staffAllotmentSchema,
  });
}

export async function updateStaffAllotment(id: string, draft: AllotmentUpdateDraft) {
  if (USE_MOCK_API) return mock.update(id, draft);
  return apiRequest(path(id), {
    method: "PATCH",
    body: {
      user_id: draft.userId || null,
      venue_id: draft.venueId === undefined ? undefined : draft.venueId,
      title: draft.title?.trim(),
      description: draft.description === undefined ? undefined : draft.description?.trim() || null,
      status: draft.status || undefined,
      start_at: draft.startAt === undefined ? undefined : draft.startAt,
      end_at: draft.endAt === undefined ? undefined : draft.endAt,
    },
    schema: staffAllotmentSchema,
  });
}

export async function deleteStaffAllotment(id: string) {
  if (USE_MOCK_API) {
    mock.delete(id);
    return;
  }
  await apiRequest(path(id), { method: "DELETE", schema: z.unknown() });
}

/* ─── mock ─────────────────────────────────────────────────────────────── */

const MOCK_KEY = "convene.staff-allotments";

function load(): StaffAllotment[] {
  try {
    const raw = sessionStorage.getItem(MOCK_KEY);
    return raw ? (JSON.parse(raw) as StaffAllotment[]) : [];
  } catch {
    return [];
  }
}

function save(rows: StaffAllotment[]) {
  sessionStorage.setItem(MOCK_KEY, JSON.stringify(rows));
}

const mock = {
  list(filters: ListAllotmentFilters) {
    let rows = load();
    if (filters.venueId) rows = rows.filter((r) => r.venue_id === filters.venueId);
    if (filters.orgId) rows = rows.filter((r) => r.org_id === filters.orgId);
    if (filters.eventId) {
      rows = rows.filter((r) => r.target_type === "event" && r.target_id === filters.eventId);
    }
    if (filters.targetType && filters.targetId) {
      rows = rows.filter(
        (r) => r.target_type === filters.targetType && r.target_id === filters.targetId,
      );
    }
    return rows;
  },
  get(id: string) {
    const row = load().find((r) => r.id === id);
    if (!row) throw new Error("not found");
    return row;
  },
  create(draft: AllotmentDraft) {
    const now = new Date().toISOString();
    const row: StaffAllotment = {
      id: crypto.randomUUID(),
      org_id: draft.orgId,
      org_member_id: crypto.randomUUID(),
      target_type: draft.targetType,
      target_id: draft.targetId,
      venue_id: draft.venueId || null,
      title: draft.title.trim(),
      description: draft.description?.trim() || null,
      status: draft.status || "upcoming",
      start_at: draft.startAt || null,
      end_at: draft.endAt || null,
      created_at: now,
      updated_at: now,
    };
    const rows = load();
    rows.unshift(row);
    save(rows);
    return row;
  },
  update(id: string, draft: AllotmentUpdateDraft) {
    const rows = load();
    const idx = rows.findIndex((r) => r.id === id);
    if (idx < 0) throw new Error("not found");
    const cur = rows[idx]!;
    const next: StaffAllotment = {
      ...cur,
      title: draft.title?.trim() ?? cur.title,
      description:
        draft.description === undefined ? cur.description : draft.description?.trim() || null,
      status: draft.status ?? cur.status,
      venue_id: draft.venueId === undefined ? cur.venue_id : draft.venueId,
      start_at: draft.startAt === undefined ? cur.start_at : draft.startAt,
      end_at: draft.endAt === undefined ? cur.end_at : draft.endAt,
      updated_at: new Date().toISOString(),
    };
    rows[idx] = next;
    save(rows);
    return next;
  },
  delete(id: string) {
    save(load().filter((r) => r.id !== id));
  },
};
