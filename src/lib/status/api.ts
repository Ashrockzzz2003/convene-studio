import { z } from "zod";
import { ApiError, apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  type StatusCreateDraft,
  type StatusTargetType,
  type StatusUpdate,
  type StatusUpdateDraft,
  statusUpdateListSchema,
  statusUpdateSchema,
} from "@/lib/status/types";

export async function listStatusUpdates(
  params: { targetType: StatusTargetType; targetId: string },
  signal?: AbortSignal,
): Promise<StatusUpdate[]> {
  if (USE_MOCK_API) return mock.list(params.targetType, params.targetId);
  const data = await apiRequest("/statusupdate", {
    schema: statusUpdateListSchema,
    signal,
    params: {
      target_type: params.targetType,
      target_id: params.targetId,
    },
  });
  return data.updates;
}

export async function createStatusUpdate(draft: StatusCreateDraft): Promise<StatusUpdate> {
  if (USE_MOCK_API) return mock.create(draft);
  return apiRequest("/statusupdate", {
    method: "POST",
    body: {
      org_id: draft.orgId,
      target_type: draft.targetType,
      target_id: draft.targetId,
      message: draft.message.trim(),
      title: draft.title?.trim() || null,
      category: draft.category ?? "INFO",
      severity: draft.severity ?? "LOW",
    },
    schema: statusUpdateSchema,
  });
}

export async function updateStatusUpdate(
  id: string,
  draft: StatusUpdateDraft,
): Promise<StatusUpdate> {
  if (USE_MOCK_API) return mock.update(id, draft);
  return apiRequest(`/statusupdate/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: {
      message: draft.message?.trim(),
      title: draft.title === undefined ? undefined : draft.title?.trim() || null,
      category: draft.category,
      severity: draft.severity,
    },
    schema: statusUpdateSchema,
  });
}

export async function deleteStatusUpdate(id: string): Promise<void> {
  if (USE_MOCK_API) {
    await mock.delete(id);
    return;
  }
  await apiRequest(`/statusupdate/${encodeURIComponent(id)}`, {
    method: "DELETE",
    schema: z.unknown(),
  });
}

const MOCK_KEY = "convene.mock-status.v1";

function now() {
  return new Date().toISOString();
}

const mock = {
  load(): StatusUpdate[] {
    const raw = sessionStorage.getItem(MOCK_KEY);
    if (raw) {
      try {
        return z.array(statusUpdateSchema).parse(JSON.parse(raw));
      } catch {
        /* reseed */
      }
    }
    sessionStorage.setItem(MOCK_KEY, "[]");
    return [];
  },
  save(rows: StatusUpdate[]) {
    sessionStorage.setItem(MOCK_KEY, JSON.stringify(rows));
  },
  async list(targetType: StatusTargetType, targetId: string) {
    await wait();
    return this.load()
      .filter((u) => u.target_type === targetType && u.target_id === targetId)
      .toSorted((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  },
  async create(draft: StatusCreateDraft): Promise<StatusUpdate> {
    await wait();
    const author = sessionAuthor();
    const entry: StatusUpdate = {
      id: crypto.randomUUID(),
      org_id: draft.orgId,
      target_type: draft.targetType,
      target_id: draft.targetId,
      title: draft.title?.trim() || null,
      message: draft.message.trim(),
      category: draft.category ?? "INFO",
      severity: draft.severity ?? "LOW",
      source: "MANUAL",
      author_user_id: author.id,
      author_name: author.name,
      author_email: author.email,
      created_at: now(),
      updated_at: now(),
    };
    this.save([entry, ...this.load()]);
    return entry;
  },
  async update(id: string, draft: StatusUpdateDraft) {
    await wait();
    const rows = this.load();
    const index = rows.findIndex((r) => r.id === id);
    if (index < 0) throw new ApiError({ failure: "not-found", status: 404 });
    const current = rows[index]!;
    if (current.source === "AI_GENERATED") {
      throw new ApiError({ failure: "forbidden", status: 403, serverMessage: "AI notes are read-only." });
    }
    const next: StatusUpdate = {
      ...current,
      message: draft.message?.trim() ?? current.message,
      title: draft.title === undefined ? current.title : draft.title?.trim() || null,
      category: draft.category ?? current.category,
      severity: draft.severity ?? current.severity,
      updated_at: now(),
    };
    rows[index] = next;
    this.save(rows);
    return next;
  },
  async delete(id: string) {
    await wait();
    const rows = this.load();
    const found = rows.find((r) => r.id === id);
    if (!found) throw new ApiError({ failure: "not-found", status: 404 });
    if (found.source === "AI_GENERATED") {
      throw new ApiError({ failure: "forbidden", status: 403, serverMessage: "AI notes are read-only." });
    }
    this.save(rows.filter((r) => r.id !== id));
  },
};

function wait(ms = 160) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sessionAuthor(): { id: string; name: string; email: string } {
  try {
    const raw = sessionStorage.getItem("convene.mock-session");
    if (!raw) return { id: "mock-user", name: "You", email: "you@example.com" };
    const u = JSON.parse(raw) as { id: string; name?: string | null; email: string };
    return {
      id: u.id,
      name: u.name?.trim() || u.email.split("@")[0] || "You",
      email: u.email,
    };
  } catch {
    return { id: "mock-user", name: "You", email: "you@example.com" };
  }
}
