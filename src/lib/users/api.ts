import { apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  type Registration,
  registrationListSchema,
  type SyncReport,
  syncReportSchema,
} from "@/lib/users/types";

export async function listRegistrations(params?: {
  q?: string;
  status?: "pending" | "done";
  signal?: AbortSignal;
}) {
  if (USE_MOCK_API) return mock.list(params);
  const data = await apiRequest("/users/registrations", {
    schema: registrationListSchema,
    signal: params?.signal,
    params: {
      q: params?.q?.trim() || undefined,
      status: params?.status,
    },
  });
  return data.registrations;
}

export async function syncRegistrations() {
  if (USE_MOCK_API) return mock.sync();
  return apiRequest("/users/sync", {
    method: "POST",
    schema: syncReportSchema,
  });
}

const MOCK: Registration[] = [
  {
    email: "ada@example.com",
    name: "Ada Lovelace",
    phone: "+910000000000",
    category: "Paper Authors (ACM)",
    status: "done",
    registration_transaction_ids: ["COMPUTE26-REG-DEMO"],
    stay: {
      allotment_id: "mock-allot-1",
      room_id: "mock-room-1",
      status: "CONFIRMED",
      source: "PARTNER",
      check_in_at: "2026-12-01T00:00:00.000Z",
      check_out_at: "2026-12-05T00:00:00.000Z",
    },
  },
  {
    email: "pending@example.com",
    name: "Pending Guest",
    phone: null,
    category: "Working Group",
    status: "pending",
    registration_transaction_ids: [],
    stay: null,
  },
];

const mock = {
  async list(params?: { q?: string; status?: "pending" | "done" }) {
    const needle = params?.q?.trim().toLowerCase() ?? "";
    return MOCK.filter((r) => {
      if (params?.status && r.status !== params.status) return false;
      if (!needle) return true;
      return (
        r.name.toLowerCase().includes(needle) ||
        r.email.toLowerCase().includes(needle) ||
        r.category.toLowerCase().includes(needle) ||
        r.status.includes(needle) ||
        r.registration_transaction_ids.some((id) => id.toLowerCase().includes(needle))
      );
    });
  },
  async sync(): Promise<SyncReport> {
    const registrations = [...MOCK];
    return {
      pending: registrations.filter((r) => r.status === "pending").length,
      done: registrations.filter((r) => r.status === "done").length,
      total: registrations.length,
      registrations,
    };
  },
};
