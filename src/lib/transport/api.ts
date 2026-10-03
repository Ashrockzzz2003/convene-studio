import { z } from "zod";
import { ORG_IDS } from "@/lib/access";
import { ApiError, apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  type AllotDraft,
  type ChangeRequestDraft,
  deriveStatus,
  type LegScheduleDraft,
  type TransportDraft,
  type TransportLeg,
  type TransportRequest,
  type TripLeg,
  selfTransportSchema,
  toScheduleBody,
  transportListSchema,
  transportRequestSchema,
} from "@/lib/transport/types";

const path = (id?: string, rest = "") =>
  id ? `/transport/${encodeURIComponent(id)}${rest}` : "/transport";

export async function listTransport(signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.list();
  const data = await apiRequest("/transport", { schema: transportListSchema, signal });
  return data.requests;
}

export async function getTransport(id: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.get(id);
  return apiRequest(path(id), { schema: transportRequestSchema, signal });
}

export async function getSelfTransport(signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.getSelf();
  const data = await apiRequest("/transport/self", { schema: selfTransportSchema, signal });
  return data.request ?? null;
}

export async function createSelfTransport(draft: TransportDraft) {
  const body = createBody(draft, true);
  if (USE_MOCK_API) return mock.createSelf(body);
  return apiRequest("/transport/self", {
    method: "POST",
    body,
    schema: transportRequestSchema,
  });
}

export async function patchSelfTransport(patch: {
  leg: TransportLeg;
  status?: "CANCELLED";
  cancellationReason?: string;
  schedule?: LegScheduleDraft;
}) {
  const body = {
    leg: patch.leg,
    status: patch.status,
    cancellation_reason: patch.cancellationReason?.trim() || undefined,
    schedule: patch.schedule ? toScheduleBody(patch.schedule, true) : undefined,
  };
  if (USE_MOCK_API) return mock.patchSelf(body);
  return apiRequest("/transport/self", {
    method: "PATCH",
    body,
    schema: transportRequestSchema,
  });
}

export async function createChangeRequest(draft: ChangeRequestDraft) {
  const body = {
    leg: draft.leg,
    intent: draft.intent,
    message: draft.message.trim(),
    proposed_schedule: draft.proposed ? toScheduleBody(draft.proposed, true) : undefined,
  };
  if (USE_MOCK_API) return mock.createChangeRequest(body);
  return apiRequest("/transport/self/change-request", {
    method: "POST",
    body,
    schema: transportRequestSchema,
  });
}

export async function deleteChangeRequest(leg: TransportLeg) {
  if (USE_MOCK_API) return mock.deleteChangeRequest(leg);
  return apiRequest("/transport/self/change-request", {
    method: "DELETE",
    params: { leg },
    schema: transportRequestSchema,
  });
}

export async function createDeskTransport(draft: TransportDraft) {
  const body = createBody(draft, false);
  if (USE_MOCK_API) return mock.createDesk(body);
  return apiRequest("/transport/new", {
    method: "POST",
    body,
    schema: transportRequestSchema,
  });
}

export async function patchTransport(
  id: string,
  patch: {
    leg: TransportLeg;
    status?: string;
    cancellationReason?: string;
    distanceKm?: number;
    schedule?: LegScheduleDraft;
  },
) {
  const body = {
    leg: patch.leg,
    status: patch.status,
    cancellation_reason: patch.cancellationReason?.trim() || undefined,
    distance_km: patch.distanceKm,
    schedule: patch.schedule ? toScheduleBody(patch.schedule, false) : undefined,
  };
  if (USE_MOCK_API) return mock.patch(id, body);
  return apiRequest(path(id), { method: "PATCH", body, schema: transportRequestSchema });
}

export async function allotTransport(id: string, draft: AllotDraft) {
  const body = {
    leg: draft.leg,
    cab_type: draft.cabType,
    registration_number: draft.registrationNumber.trim(),
    driver_name: draft.driverName.trim(),
    driver_contact: draft.driverContact.trim(),
    car_model: draft.carModel.trim(),
  };
  if (USE_MOCK_API) return mock.allot(id, body);
  return apiRequest(path(id, "/allot"), {
    method: "POST",
    body,
    schema: transportRequestSchema,
  });
}

function createBody(draft: TransportDraft, guest: boolean) {
  return {
    guest_name: draft.guestName.trim(),
    guest_email: draft.guestEmail.trim().toLowerCase(),
    notes: draft.notes?.trim() || null,
    pickup: draft.pickup ? toScheduleBody(draft.pickup, guest) : null,
    drop: draft.drop ? toScheduleBody(draft.drop, guest) : null,
  };
}

const MOCK_KEY = "convene.mock-transport";
const now = () => new Date().toISOString();
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const agoHours = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const wait = () => new Promise((resolve) => setTimeout(resolve, 280));
const notFound = () => new ApiError({ failure: "not-found", status: 404 });
const invalid = (message: string) =>
  new ApiError({ failure: "invalid", status: 400, serverMessage: message });

function mockSessionEmail(): string {
  try {
    const raw = sessionStorage.getItem("convene.mock-session");
    if (!raw) return "guest1@gmail.com";
    return (JSON.parse(raw) as { email?: string }).email?.toLowerCase() ?? "guest1@gmail.com";
  } catch {
    return "guest1@gmail.com";
  }
}

function openSelfRequest(list: TransportRequest[]) {
  const email = mockSessionEmail();
  return list.find((r) => r.guest_email === email && r.derived_status === "OPEN") ?? null;
}

function stamp(request: TransportRequest): TransportRequest {
  return {
    ...request,
    derived_status: deriveStatus(request.pickup, request.drop),
    updated_at: now(),
  };
}

function load(): TransportRequest[] {
  const raw = sessionStorage.getItem(MOCK_KEY);
  if (raw) {
    try {
      return z.array(transportRequestSchema).parse(JSON.parse(raw));
    } catch {
      /* reseed */
    }
  }
  const seed = seedRequests();
  sessionStorage.setItem(MOCK_KEY, JSON.stringify(seed));
  return seed;
}

function save(requests: TransportRequest[]) {
  sessionStorage.setItem(MOCK_KEY, JSON.stringify(requests));
}

function seedRequests(): TransportRequest[] {
  const fleet = {
    registration_number: "KL-07-AB-4421",
    driver_name: "Ravi Kumar",
    driver_contact: "+919876543210",
    car_model: "Innova",
  };
  return [
    stamp({
      id: "mock-tr-scheduled",
      org_id: ORG_IDS.transport,
      derived_status: "OPEN",
      guest_name: "Ananya Iyer",
      guest_email: "guest1@gmail.com",
      type: "faculty",
      conference_role: "PAPER_AUTHOR",
      notes: "Flight AI 482 — meet at arrivals.",
      pickup: {
        status: "SCHEDULED",
        location: "AIRPORT",
        campus_location: "COLLEGE",
        expected_at: inHours(3),
      },
      drop: null,
      created_at: agoHours(2),
      updated_at: agoHours(2),
    }),
    stamp({
      id: "mock-tr-allotted",
      org_id: ORG_IDS.transport,
      derived_status: "OPEN",
      guest_name: "Rohan Mehta",
      guest_email: "rohan@example.com",
      type: "industry",
      conference_role: "SPONSORSHIP_INDUSTRY_CHAIR",
      notes: null,
      pickup: {
        status: "ALLOTTED",
        location: "RAILWAY_STATION",
        campus_location: "AB3_FRONT_DESK",
        expected_at: inHours(1),
        cab_type: "COLLEGE",
        fleet,
        change_request: {
          intent: "RESCHEDULE",
          message: "Train delayed by an hour — can we push pickup?",
          proposed_schedule: {
            location: "RAILWAY_STATION",
            expected_at: inHours(2),
          },
          requested_at: agoHours(0.25),
        },
      },
      drop: {
        status: "SCHEDULED",
        location: "AIRPORT",
        campus_location: "COLLEGE",
        expected_at: inHours(28),
      },
      created_at: agoHours(8),
      updated_at: agoHours(0.25),
    }),
    stamp({
      id: "mock-tr-needs-drop",
      org_id: ORG_IDS.transport,
      derived_status: "COMPLETED",
      guest_name: "Priya Nair",
      guest_email: "priya@example.com",
      type: "student",
      conference_role: null,
      notes: null,
      pickup: {
        status: "DONE",
        location: "AIRPORT",
        campus_location: "COLLEGE",
        expected_at: agoHours(6),
        cab_type: "PRIVATE",
        fleet: {
          registration_number: "KL-01-CD-9910",
          driver_name: "Suresh",
          driver_contact: "+919123456789",
          car_model: "Dzire",
        },
        distance_km: 28.4,
      },
      drop: null,
      created_at: agoHours(20),
      updated_at: agoHours(6),
    }),
    stamp({
      id: "mock-tr-history",
      org_id: ORG_IDS.transport,
      derived_status: "COMPLETED",
      guest_name: "Vikram Shah",
      guest_email: "vikram@example.com",
      type: "faculty",
      conference_role: "PROGRAM_CHAIR",
      notes: null,
      pickup: {
        status: "DONE",
        location: "AIRPORT",
        campus_location: "COLLEGE",
        expected_at: agoHours(48),
        cab_type: "COLLEGE",
        fleet,
        distance_km: 32,
      },
      drop: {
        status: "CANCELLED",
        location: "AIRPORT",
        campus_location: "COLLEGE",
        expected_at: agoHours(24),
        cancellation_reason: "Guest stayed an extra night",
      },
      created_at: agoHours(72),
      updated_at: agoHours(24),
    }),
  ];
}

type CreateBody = ReturnType<typeof createBody>;

function scheduleFromBody(body: NonNullable<CreateBody["pickup"]>): TripLeg {
  return {
    status: "SCHEDULED",
    location: body.location,
    campus_location: body.campus_location ?? "COLLEGE",
    maps_url: body.maps_url,
    expected_at: body.expected_at,
  };
}

const mock = (() => {
  return {
    async list() {
      await wait();
      return load();
    },
    async get(id: string) {
      await wait();
      const found = load().find((r) => r.id === id);
      if (!found) throw notFound();
      return found;
    },
    async getSelf() {
      await wait();
      return openSelfRequest(load());
    },
    async createSelf(body: CreateBody) {
      await wait();
      const email = body.guest_email || mockSessionEmail();
      const open = load().find((r) => r.guest_email === email && r.derived_status === "OPEN");
      if (open) {
        throw invalid("You already have an active cab request.");
      }
      if (!body.pickup && !body.drop) throw invalid("at least one of pickup or drop is required");
      const request = stamp({
        id: `mock-tr-${crypto.randomUUID().slice(0, 8)}`,
        org_id: ORG_IDS.transport,
        derived_status: "OPEN",
        guest_name: body.guest_name,
        guest_email: email,
        type: null,
        conference_role: null,
        notes: body.notes,
        pickup: body.pickup ? scheduleFromBody(body.pickup) : null,
        drop: body.drop ? scheduleFromBody(body.drop) : null,
        created_at: now(),
        updated_at: now(),
      });
      save([request, ...load()]);
      return request;
    },
    async patchSelf(body: {
      leg: TransportLeg;
      status?: string;
      cancellation_reason?: string;
      schedule?: ReturnType<typeof toScheduleBody>;
    }) {
      await wait();
      const list = load();
      const current = openSelfRequest(list);
      if (!current) throw notFound();
      const idx = list.findIndex((r) => r.id === current.id);
      return applyPatch(list, idx, body, true);
    },
    async createChangeRequest(body: {
      leg: TransportLeg;
      intent: string;
      message: string;
      proposed_schedule?: ReturnType<typeof toScheduleBody>;
    }) {
      await wait();
      const list = load();
      const current = openSelfRequest(list);
      if (!current) throw notFound();
      const idx = list.findIndex((r) => r.id === current.id);
      const request = { ...list[idx]! };
      const leg = body.leg === "pickup" ? request.pickup : request.drop;
      if (!leg || leg.status !== "ALLOTTED") {
        throw invalid("Change requests are only for allotted trips.");
      }
      const updated: TripLeg = {
        ...leg,
        change_request: {
          intent: body.intent as "CANCEL" | "RESCHEDULE",
          message: body.message,
          proposed_schedule: body.proposed_schedule
            ? {
                location: body.proposed_schedule.location,
                expected_at: body.proposed_schedule.expected_at,
                maps_url: body.proposed_schedule.maps_url,
                campus_location: body.proposed_schedule.campus_location,
              }
            : null,
          requested_at: now(),
        },
      };
      if (body.leg === "pickup") request.pickup = updated;
      else request.drop = updated;
      const next = stamp(request);
      list[idx] = next;
      save(list);
      return next;
    },
    async deleteChangeRequest(leg: TransportLeg) {
      await wait();
      const list = load();
      const current = openSelfRequest(list);
      if (!current) throw notFound();
      const idx = list.findIndex((r) => r.id === current.id);
      const request = { ...list[idx]! };
      const trip = leg === "pickup" ? request.pickup : request.drop;
      if (!trip) throw notFound();
      const cleared = { ...trip, change_request: null };
      if (leg === "pickup") request.pickup = cleared;
      else request.drop = cleared;
      const next = stamp(request);
      list[idx] = next;
      save(list);
      return next;
    },
    async createDesk(body: CreateBody) {
      await wait();
      if (!body.pickup && !body.drop) throw invalid("at least one of pickup or drop is required");
      const existing = load().some(
        (r) => r.guest_email === body.guest_email && r.derived_status === "OPEN",
      );
      const request = stamp({
        id: `mock-tr-${crypto.randomUUID().slice(0, 8)}`,
        org_id: ORG_IDS.transport,
        derived_status: "OPEN",
        guest_name: body.guest_name,
        guest_email: body.guest_email,
        type: null,
        conference_role: null,
        notes: body.notes,
        pickup: body.pickup ? scheduleFromBody(body.pickup) : null,
        drop: body.drop ? scheduleFromBody(body.drop) : null,
        provisional_password: existing ? null : "temp-pass-4821",
        created_at: now(),
        updated_at: now(),
      });
      save([request, ...load()]);
      return request;
    },
    async patch(
      id: string,
      body: {
        leg: TransportLeg;
        status?: string;
        cancellation_reason?: string;
        distance_km?: number;
        schedule?: ReturnType<typeof toScheduleBody>;
      },
    ) {
      await wait();
      const list = load();
      const idx = list.findIndex((r) => r.id === id);
      if (idx < 0) throw notFound();
      return applyPatch(list, idx, body, false);
    },
    async allot(
      id: string,
      body: {
        leg: TransportLeg;
        cab_type: string;
        registration_number: string;
        driver_name: string;
        driver_contact: string;
        car_model: string;
      },
    ) {
      await wait();
      const list = load();
      const idx = list.findIndex((r) => r.id === id);
      if (idx < 0) throw notFound();
      const request = { ...list[idx]! };
      const current = body.leg === "pickup" ? request.pickup : request.drop;
      if (!current || (current.status !== "SCHEDULED" && current.status !== "ALLOTTED")) {
        throw invalid("Leg must be SCHEDULED or ALLOTTED to allot.");
      }
      const updated: TripLeg = {
        ...current,
        status: "ALLOTTED",
        cab_type: body.cab_type as "COLLEGE" | "PRIVATE",
        fleet: {
          registration_number: body.registration_number,
          driver_name: body.driver_name,
          driver_contact: body.driver_contact,
          car_model: body.car_model,
        },
        change_request: null,
      };
      if (body.leg === "pickup") request.pickup = updated;
      else request.drop = updated;
      const next = stamp(request);
      list[idx] = next;
      save(list);
      return next;
    },
  };
})();

function applyPatch(
  list: TransportRequest[],
  idx: number,
  body: {
    leg: TransportLeg;
    status?: string;
    cancellation_reason?: string;
    distance_km?: number;
    schedule?: ReturnType<typeof toScheduleBody>;
  },
  guest: boolean,
): TransportRequest {
  const request = { ...list[idx]! };
  let current = body.leg === "pickup" ? request.pickup : request.drop;

  if (body.schedule) {
    if (current?.status === "DONE") throw invalid("Cannot mutate a DONE leg.");
    const scheduled: TripLeg = {
      status: "SCHEDULED",
      location: body.schedule.location,
      campus_location: guest ? "COLLEGE" : (body.schedule.campus_location ?? "COLLEGE"),
      maps_url: body.schedule.maps_url,
      expected_at: body.schedule.expected_at,
      change_request: null,
    };
    current = current
      ? {
          ...current,
          ...scheduled,
          cab_type: current.status === "ALLOTTED" ? current.cab_type : undefined,
          fleet: current.status === "ALLOTTED" ? current.fleet : undefined,
          status: current.status === "ALLOTTED" ? "ALLOTTED" : "SCHEDULED",
          change_request: null,
        }
      : scheduled;
  }

  if (!current && body.status) throw invalid("Leg does not exist.");
  if (!current) throw invalid("Nothing to patch.");

  if (body.status === "DONE") {
    if (!body.distance_km || body.distance_km <= 0) {
      throw invalid("Distance must be more than 0 km.");
    }
    current = {
      ...current,
      status: "DONE",
      distance_km: body.distance_km,
      change_request: null,
    };
  } else if (body.status === "CANCELLED") {
    if (!body.cancellation_reason?.trim()) throw invalid("A cancellation reason is required.");
    current = {
      ...current,
      status: "CANCELLED",
      cancellation_reason: body.cancellation_reason.trim(),
      change_request: null,
    };
  } else if (body.status === "SCHEDULED") {
    current = {
      ...current,
      status: "SCHEDULED",
      cab_type: null,
      fleet: null,
      change_request: null,
    };
  } else if (body.status === "ALLOTTED") {
    // Backend may accept this, but UI should reopen via SCHEDULED then allot.
    current = { ...current, status: "ALLOTTED", change_request: null };
  }

  if (body.leg === "pickup") request.pickup = current;
  else request.drop = current;
  const next = stamp(request);
  list[idx] = next;
  save(list);
  return next;
}
