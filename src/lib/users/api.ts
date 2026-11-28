import { apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  type Registration,
  type Revenue,
  registrationListSchema,
  revenueSchema,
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

export async function getRevenue(signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.revenue();
  return apiRequest("/users/revenue", {
    schema: revenueSchema,
    signal,
  });
}

/** Admin/detail shape — papers, stay, and transaction ids present after sync. */
const MOCK_DETAIL: Registration[] = [
  {
    email: "ada@example.com",
    name: "Ada Lovelace",
    phone: "+910000000000",
    category: "Paper Authors (ACM)",
    affiliation: "Amrita Vishwa Vidyapeetham",
    status: "done",
    papers: [{ paper_id: "31", title: "W1" }],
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
    affiliation: "",
    status: "pending",
    papers: [],
    registration_transaction_ids: [],
    stay: null,
  },
  {
    email: "org@example.com",
    name: "Org Lead",
    phone: null,
    category: "Organizer",
    affiliation: "UNSW | Acme Labs",
    status: "done",
    papers: [],
    registration_transaction_ids: [],
    stay: null,
    complimentary_stay: {
      check_in_at: "2026-12-16T00:00:00.000Z",
      check_out_at: "2026-12-20T00:00:00.000Z",
    },
  },
];

const mock = {
  async list(params?: { q?: string; status?: "pending" | "done" }) {
    const needle = params?.q?.trim().toLowerCase() ?? "";
    // Mock defaults to detail shape (admin). Member UI ignores stay/txn/papers fields.
    return MOCK_DETAIL.filter((r) => {
      if (params?.status && r.status !== params.status) return false;
      if (!needle) return true;
      return (
        r.name.toLowerCase().includes(needle) ||
        r.email.toLowerCase().includes(needle) ||
        r.affiliation.toLowerCase().includes(needle) ||
        r.category.toLowerCase().includes(needle) ||
        r.status.includes(needle) ||
        (r.registration_transaction_ids ?? []).some((id) => id.toLowerCase().includes(needle)) ||
        (r.papers ?? []).some(
          (paper) =>
            paper.paper_id.toLowerCase().includes(needle) ||
            paper.title.toLowerCase().includes(needle),
        )
      );
    });
  },
  async sync(): Promise<SyncReport> {
    const registrations = [...MOCK_DETAIL];
    return {
      pending: registrations.filter((r) => r.status === "pending").length,
      done: registrations.filter((r) => r.status === "done").length,
      total: registrations.length,
      registrations,
      revenue: MOCK_REVENUE,
    };
  },
  async revenue(): Promise<Revenue> {
    return MOCK_REVENUE;
  },
};

const MOCK_REVENUE: Revenue = {
  currency: "INR",
  earned: { payments: 2, amount: 10000, gst: 1800, amount_with_gst: 11800 },
  by_purpose: [
    { purpose: "registration", payments: 1, amount: 6000, gst: 1080, amount_with_gst: 7080 },
    { purpose: "accommodation", payments: 1, amount: 4000, gst: 720, amount_with_gst: 4720 },
  ],
  registration_by_category: [
    { category: "Paper Authors (ACM)", payments: 1, amount: 6000, gst: 1080, amount_with_gst: 7080 },
  ],
  failed: { payments: 1, amount: 2000, gst: 360, amount_with_gst: 2360 },
  receipts: [
    {
      purpose: "registration",
      category: "Paper Authors (ACM)",
      name: "Ada Lovelace",
      email: "ada@example.com",
      phone: "+910000000000",
      transaction_id: "COMPUTE26-REG-DEMO",
      amount: 6000,
      gst: 1080,
      amount_with_gst: 7080,
      paid_at: "2026-10-01T10:00:00.000Z",
    },
    {
      purpose: "accommodation",
      category: "Paper Authors (ACM)",
      name: "Ada Lovelace",
      email: "ada@example.com",
      phone: "+910000000000",
      transaction_id: "COMPUTE26-STAY-DEMO",
      amount: 4000,
      gst: 720,
      amount_with_gst: 4720,
      paid_at: "2026-10-02T10:00:00.000Z",
    },
  ],
};
