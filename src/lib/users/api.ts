import { apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  type Mentee,
  menteeListSchema,
  type Registration,
  type Revenue,
  registrationListSchema,
  registrationSchema,
  revenueSchema,
  type SyncReport,
  syncReportSchema,
} from "@/lib/users/types";

export async function listRegistrations(params?: {
  q?: string;
  status?: "pending" | "done";
  present?: boolean;
  kitIssued?: boolean;
  mentee?: boolean;
  signal?: AbortSignal;
}) {
  if (USE_MOCK_API) return mock.list(params);
  const data = await apiRequest("/users/registrations", {
    schema: registrationListSchema,
    signal: params?.signal,
    params: {
      q: params?.q?.trim() || undefined,
      status: params?.status,
      present: params?.present == null ? undefined : params.present ? "true" : "false",
      kit_issued: params?.kitIssued == null ? undefined : params.kitIssued ? "true" : "false",
      mentee: params?.mentee == null ? undefined : params.mentee ? "true" : "false",
    },
  });
  return data.registrations;
}

export async function listMentees(params?: { q?: string; signal?: AbortSignal }) {
  if (USE_MOCK_API) return mock.listMentees(params);
  const data = await apiRequest("/users/mentees", {
    schema: menteeListSchema,
    signal: params?.signal,
    params: {
      q: params?.q?.trim() || undefined,
    },
  });
  return data.mentees;
}

export async function patchRegistrationDesk(body: {
  email: string;
  present?: boolean;
  kit_issued?: boolean;
}) {
  if (USE_MOCK_API) return mock.patchDesk(body);
  return apiRequest("/users/registrations/desk", {
    method: "PATCH",
    body,
    schema: registrationSchema,
  });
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

const MOCK_DESK = { present: false, kit_issued: false, mentee: false } as const;

/** Admin/detail shape — papers, stay, and transaction ids present after sync. */
const MOCK_DETAIL: Registration[] = [
  {
    ...MOCK_DESK,
    email: "ada@example.com",
    name: "Ada Lovelace",
    phone: "+910000000000",
    category: "Paper Authors (ACM)",
    affiliation: "Amrita Vishwa Vidyapeetham",
    mentee: true,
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
    ...MOCK_DESK,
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
    ...MOCK_DESK,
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
  {
    ...MOCK_DESK,
    email: "lead@srmist.edu.in",
    name: "Dr. Annapurani.K",
    phone: "+919000000001",
    category: "Attendee – Group",
    affiliation: "SRM Institute of Science and Technology",
    status: "done",
    papers: [],
    registration_transaction_ids: ["COMPUTE26-REG-GROUPDEMO"],
    stay: null,
    group: {
      id: "mock-group-srm",
      institution: "SRM Institute of Science and Technology",
      coordinator_name: "Dr. Annapurani.K",
      coordinator_email: "lead@srmist.edu.in",
      is_coordinator: true,
    },
  },
  {
    ...MOCK_DESK,
    email: "member-stay@srmist.edu.in",
    name: "Dr. R. Srinivasan",
    phone: "+919000000002",
    category: "Attendee – Group",
    affiliation: "SRM Institute of Science and Technology",
    status: "done",
    papers: [],
    registration_transaction_ids: [],
    stay: null,
    group: {
      id: "mock-group-srm",
      institution: "SRM Institute of Science and Technology",
      coordinator_name: "Dr. Annapurani.K",
      coordinator_email: "lead@srmist.edu.in",
      is_coordinator: false,
    },
  },
  {
    ...MOCK_DESK,
    email: "member-none@srmist.edu.in",
    name: "Dr. P. Visalakshi",
    phone: "+919000000003",
    category: "Attendee – Group",
    affiliation: "SRM Institute of Science and Technology",
    status: "done",
    papers: [],
    registration_transaction_ids: [],
    stay: null,
    group: {
      id: "mock-group-srm",
      institution: "SRM Institute of Science and Technology",
      coordinator_name: "Dr. Annapurani.K",
      coordinator_email: "lead@srmist.edu.in",
      is_coordinator: false,
    },
  },
];

const MOCK_MENTEES: Mentee[] = [
  {
    email: "ada@example.com",
    name: "Ada Lovelace",
    whatsapp: "+910000000000",
    country: "India",
    state: "Tamil Nadu",
    city: "Coimbatore",
    first_time: true,
    affiliation: "Amrita Vishwa Vidyapeetham",
    role: "Faculty",
    goal: "Help first-time attendees find their footing.",
    mentee: true,
    status: "done",
    present: false,
    kit_issued: false,
  },
];

const mock = {
  async list(params?: {
    q?: string;
    status?: "pending" | "done";
    present?: boolean;
    kitIssued?: boolean;
    mentee?: boolean;
  }) {
    const needle = params?.q?.trim().toLowerCase() ?? "";
    // Mock defaults to detail shape (admin). Member UI ignores stay/txn/papers fields.
    return MOCK_DETAIL.filter((r) => {
      if (params?.status && r.status !== params.status) return false;
      if (params?.present != null && Boolean(r.present) !== params.present) return false;
      if (params?.kitIssued != null && Boolean(r.kit_issued) !== params.kitIssued) return false;
      if (params?.mentee != null && Boolean(r.mentee) !== params.mentee) return false;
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
  async listMentees(params?: { q?: string }): Promise<Mentee[]> {
    const needle = params?.q?.trim().toLowerCase() ?? "";
    return MOCK_MENTEES.filter((row) => {
      if (!needle) return true;
      return (
        row.name.toLowerCase().includes(needle) ||
        row.email.toLowerCase().includes(needle) ||
        row.whatsapp.toLowerCase().includes(needle) ||
        row.affiliation.toLowerCase().includes(needle) ||
        row.role.toLowerCase().includes(needle) ||
        row.goal.toLowerCase().includes(needle) ||
        (row.city ?? "").toLowerCase().includes(needle)
      );
    });
  },
  async patchDesk(body: { email: string; present?: boolean; kit_issued?: boolean }) {
    const row = MOCK_DETAIL.find((item) => item.email.toLowerCase() === body.email.trim().toLowerCase());
    if (!row) throw new Error("registration not found");
    const now = new Date().toISOString();
    if (body.present != null) {
      row.present = body.present;
      row.present_at = body.present ? now : null;
    }
    if (body.kit_issued != null) {
      row.kit_issued = body.kit_issued;
      row.kit_issued_at = body.kit_issued ? now : null;
    }
    return { ...row };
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
  earned: { payments: 4, amount: 20500, gst: 3420, amount_with_gst: 23920 },
  by_purpose: [
    { purpose: "registration", payments: 2, amount: 15000, gst: 2700, amount_with_gst: 17700 },
    { purpose: "accommodation", payments: 2, amount: 5500, gst: 720, amount_with_gst: 6220 },
  ],
  registration_by_category: [
    { category: "Attendee – Group", payments: 1, amount: 9000, gst: 1620, amount_with_gst: 10620 },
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
    {
      purpose: "registration",
      category: "Attendee – Group",
      name: "Dr. Annapurani.K",
      email: "lead@srmist.edu.in",
      phone: "+919000000001",
      transaction_id: "COMPUTE26-REG-GROUPDEMO",
      amount: 9000,
      gst: 1620,
      amount_with_gst: 10620,
      paid_at: "2026-11-23T15:45:55.000Z",
    },
    {
      purpose: "accommodation",
      category: "Attendee – Group",
      name: "Dr. R. Srinivasan",
      email: "member-stay@srmist.edu.in",
      phone: "+919000000002",
      transaction_id: "COMPUTE26-STAY-GROUPDEMO",
      amount: 1500,
      gst: 0,
      amount_with_gst: 1500,
      paid_at: "2026-11-23T16:02:58.000Z",
    },
  ],
};
