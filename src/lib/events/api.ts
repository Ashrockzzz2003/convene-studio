import { z } from "zod";
import { ORG_IDS } from "@/lib/access";
import { ApiError, apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  type ConveneEvent,
  type Entry,
  type EventDraft,
  entryListSchema,
  entrySchema,
  eventListSchema,
  eventSchema,
  type PersonDraft,
  type Registration,
  registrationListSchema,
  registrationSchema,
  type Speaker,
  speakerSchema,
  type WalkInDraft,
} from "@/lib/events/types";

const path = (eventId: string, rest = "") => `/event/${encodeURIComponent(eventId)}${rest}`;
const orNull = (value: string) => value.trim() || null;

export async function listEvents(venueId: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listEvents(venueId);
  const data = await apiRequest("/event", {
    params: { venue_id: venueId },
    schema: eventListSchema,
    signal,
  });
  return data.events;
}

export async function getEvent(eventId: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.getEvent(eventId);
  return apiRequest(path(eventId), { schema: eventSchema, signal });
}

export async function createEvent(draft: EventDraft) {
  const body = {
    venue_id: draft.venueId,
    name: draft.name.trim(),
    description: draft.description.trim(),
    start_at: draft.startAt,
    end_at: draft.endAt,
  };
  if (USE_MOCK_API) return mock.createEvent(body);
  return apiRequest("/event", { method: "POST", body, schema: eventSchema });
}

export async function updateEvent(eventId: string, draft: Omit<EventDraft, "venueId">) {
  const body = {
    name: draft.name.trim(),
    description: draft.description.trim(),
    start_at: draft.startAt,
    end_at: draft.endAt,
  };
  if (USE_MOCK_API) return mock.updateEvent(eventId, body);
  return apiRequest(path(eventId), { method: "PATCH", body, schema: eventSchema });
}

export async function deleteEvent(eventId: string) {
  if (USE_MOCK_API) return mock.deleteEvent(eventId);
  await apiRequest(path(eventId), { method: "DELETE", schema: z.unknown() });
}

export async function addSpeaker(eventId: string, draft: PersonDraft) {
  const body = { name: draft.name.trim(), email: draft.email.trim(), title: orNull(draft.extra) };
  if (USE_MOCK_API) return mock.addSpeaker(eventId, body);
  return apiRequest(path(eventId, "/speaker"), { method: "POST", body, schema: speakerSchema });
}

export async function updateSpeaker(eventId: string, speakerId: string, draft: PersonDraft) {
  const body = { name: draft.name.trim(), email: draft.email.trim(), title: draft.extra.trim() };
  if (USE_MOCK_API) return mock.updateSpeaker(eventId, speakerId, body);
  return apiRequest(path(eventId, `/speaker/${encodeURIComponent(speakerId)}`), {
    method: "PATCH",
    body,
    schema: speakerSchema,
  });
}

export async function removeSpeaker(eventId: string, speakerId: string) {
  if (USE_MOCK_API) return mock.removeSpeaker(eventId, speakerId);
  await apiRequest(path(eventId, `/speaker/${encodeURIComponent(speakerId)}`), {
    method: "DELETE",
    schema: z.unknown(),
  });
}

export async function listRegistrations(eventId: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listRegistrations(eventId);
  const data = await apiRequest(path(eventId, "/registration"), {
    schema: registrationListSchema,
    signal,
  });
  return data.registrations;
}

export async function addRegistration(eventId: string, draft: PersonDraft) {
  const body = {
    name: draft.name.trim(),
    email: draft.email.trim(),
    organization: orNull(draft.extra),
  };
  if (USE_MOCK_API) return mock.addRegistration(eventId, body);
  return apiRequest(path(eventId, "/registration"), {
    method: "POST",
    body,
    schema: registrationSchema,
  });
}

export async function listEntries(eventId: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.listEntries(eventId);
  const data = await apiRequest(path(eventId, "/entry"), { schema: entryListSchema, signal });
  return data.entries;
}

export async function checkIn(eventId: string, registrationIds: string[]) {
  const body = { kind: "REGISTERED", registration_ids: registrationIds };
  if (USE_MOCK_API) return mock.checkIn(eventId, registrationIds);
  const data = await apiRequest(path(eventId, "/entry"), {
    method: "POST",
    body,
    schema: entryListSchema,
  });
  return data.entries;
}

export async function addWalkIn(eventId: string, draft: WalkInDraft) {
  const body = {
    kind: "AD_HOC",
    attendee_name: draft.name.trim(),
    email: orNull(draft.email),
    organization: orNull(draft.organization),
    gate_note: orNull(draft.gateNote),
  };
  if (USE_MOCK_API) return mock.addWalkIn(eventId, body);
  const data = await apiRequest(path(eventId, "/entry"), {
    method: "POST",
    body,
    schema: entryListSchema,
  });
  return data.entries;
}

export async function updateGateNote(eventId: string, entryId: string, gateNote: string) {
  const body = { gate_note: gateNote.trim() };
  if (USE_MOCK_API) return mock.updateEntry(eventId, entryId, body.gate_note);
  return apiRequest(path(eventId, `/entry/${encodeURIComponent(entryId)}`), {
    method: "PATCH",
    body,
    schema: entrySchema,
  });
}

export async function removeEntry(eventId: string, entryId: string) {
  if (USE_MOCK_API) return mock.removeEntry(eventId, entryId);
  await apiRequest(path(eventId, `/entry/${encodeURIComponent(entryId)}`), {
    method: "DELETE",
    schema: z.unknown(),
  });
}

/* ------------------------------------------------------------------------------------------ */
/* Mock store: sessionStorage-backed, seeded relative to now so every phase is represented.   */
/* ------------------------------------------------------------------------------------------ */

interface MockDb {
  events: ConveneEvent[];
  registrations: Registration[];
  entries: Entry[];
}

const MOCK_KEY = "convene.mock-events";
const HOUR = 3_600_000;
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();
const wait = () => new Promise((resolve) => setTimeout(resolve, 300));
const notFound = () => new ApiError({ failure: "not-found", status: 404 });
const invalid = (message: string) =>
  new ApiError({ failure: "invalid", status: 400, serverMessage: message });

function seedDb(): MockDb {
  const created = iso(-10 * 24 * HOUR);
  const speaker = (
    eventId: string,
    name: string,
    email: string,
    title: string,
    transport: Speaker["transport"]["status"],
    stay: Speaker["accommodation"],
  ): Speaker => ({
    id: crypto.randomUUID(),
    event_id: eventId,
    user_id: crypto.randomUUID(),
    name,
    email,
    title,
    transport: { status: transport },
    accommodation: stay,
    created_at: created,
    updated_at: created,
  });
  const event = (
    id: string,
    venueId: string,
    venueName: string,
    name: string,
    description: string,
    start: number,
    lengthHours: number,
    speakers: Speaker[],
  ): ConveneEvent => ({
    id,
    org_id: ORG_IDS.hall,
    venue_id: venueId,
    venue_name: venueName,
    name,
    description,
    start_at: iso(start),
    end_at: iso(start + lengthHours * HOUR),
    poster_url: null,
    speaker_count: speakers.length,
    speakers,
    latest_status: null,
    created_at: created,
    updated_at: created,
  });

  const keynote = event(
    "mock-event-keynote",
    "mock-amriteswari",
    "Amriteswari Hall",
    "Opening Keynote",
    "Welcome address and the keynote on AI for social good.",
    -0.5 * HOUR,
    2,
    [
      speaker(
        "mock-event-keynote",
        "Dr. Meera Nair",
        "meera@example.com",
        "Keynote speaker",
        "ALLOTTED",
        {
          state: "ALLOTTED",
          pool_name: "Guest House",
          room_number: "G-12",
        },
      ),
      speaker("mock-event-keynote", "Prof. Arjun Rao", "arjun@example.com", "Chair", "NEW", {
        state: "REQUESTED",
      }),
    ],
  );
  keynote.latest_status = {
    id: "status-1",
    message: "Hall is full — overflow seating open in AB3.",
    severity: "INFO",
    created_at: iso(-10 * 60_000),
  };

  const events = [
    keynote,
    event(
      "mock-event-panel",
      "mock-amriteswari",
      "Amriteswari Hall",
      "Industry Panel",
      "Founders and engineers on building in India.",
      4 * HOUR,
      1.5,
      [
        speaker("mock-event-panel", "Kavya Menon", "kavya@example.com", "Moderator", "NONE", {
          state: "NOT_REQUESTED",
        }),
      ],
    ),
    event(
      "mock-event-closing",
      "mock-amriteswari",
      "Amriteswari Hall",
      "Closing Ceremony",
      "Awards and vote of thanks.",
      50 * HOUR,
      1,
      [],
    ),
    event(
      "mock-event-rehearsal",
      "mock-amriteswari",
      "Amriteswari Hall",
      "Stage rehearsal",
      "",
      -26 * HOUR,
      2,
      [],
    ),
    event(
      "mock-event-workshop",
      "mock-ab3-seminar",
      "AB3 Seminar Hall",
      "Hands-on ML Workshop",
      "Bring a laptop. Notebooks are shared on the day.",
      26 * HOUR,
      3,
      [],
    ),
  ];

  const people = [
    ["Ananya Iyer", "ananya@example.com", "Amrita CSE"],
    ["Rahul Krishnan", "rahul@example.com", "IIT Madras"],
    ["Sneha Pillai", "sneha@example.com", "Amrita ECE"],
    ["Vikram Shetty", "vikram@example.com", "Infosys"],
    ["Divya Raman", "divya@example.com", null],
    ["Harish Kumar", "harish@example.com", "Amrita Mech"],
    ["Lakshmi Das", "lakshmi@example.com", "NIT Calicut"],
    ["Mohammed Faisal", "faisal@example.com", "TCS"],
  ] as const;
  const registrations: Registration[] = people.map(([name, email, organization]) => ({
    id: crypto.randomUUID(),
    event_id: "mock-event-keynote",
    name,
    email,
    organization,
    created_at: created,
  }));
  const entries: Entry[] = registrations.slice(0, 3).map((r, i) => ({
    id: crypto.randomUUID(),
    event_id: "mock-event-keynote",
    kind: "REGISTERED",
    registration_id: r.id,
    attendee_name: r.name,
    email: r.email,
    organization: r.organization,
    gate_note: i === 1 ? "Needs a wheelchair-accessible seat" : null,
    entered_by: "mock-user",
    entered_at: iso(-(40 - i * 8) * 60_000),
    updated_at: iso(-(40 - i * 8) * 60_000),
  }));
  entries.push({
    id: crypto.randomUUID(),
    event_id: "mock-event-keynote",
    kind: "AD_HOC",
    registration_id: null,
    attendee_name: "Press — The Hindu",
    email: null,
    organization: "The Hindu",
    gate_note: "Media pass",
    entered_by: "mock-user",
    entered_at: iso(-12 * 60_000),
    updated_at: iso(-12 * 60_000),
  });
  return { events, registrations, entries };
}

const load = (): MockDb => {
  const raw = sessionStorage.getItem(MOCK_KEY);
  if (raw) return JSON.parse(raw) as MockDb;
  const db = seedDb();
  sessionStorage.setItem(MOCK_KEY, JSON.stringify(db));
  return db;
};
const save = (db: MockDb) => sessionStorage.setItem(MOCK_KEY, JSON.stringify(db));

const mock = {
  async listEvents(venueId: string) {
    await wait();
    return load()
      .events.filter((e) => e.venue_id === venueId)
      .map((e) => Object.assign(e, { speakers: [] }));
  },
  async getEvent(eventId: string) {
    await wait();
    const event = load().events.find((e) => e.id === eventId);
    if (!event) throw notFound();
    return event;
  },
  async createEvent(body: {
    venue_id: string;
    name: string;
    description: string;
    start_at: string;
    end_at: string;
  }) {
    await wait();
    const db = load();
    const venueName =
      db.events.find((e) => e.venue_id === body.venue_id)?.venue_name ?? "Hall venue";
    const now = new Date().toISOString();
    const event: ConveneEvent = {
      id: crypto.randomUUID(),
      org_id: ORG_IDS.hall,
      venue_name: venueName,
      poster_url: null,
      speaker_count: 0,
      speakers: [],
      latest_status: null,
      created_at: now,
      updated_at: now,
      ...body,
    };
    db.events.push(event);
    save(db);
    return event;
  },
  async updateEvent(
    eventId: string,
    body: { name: string; description: string; start_at: string; end_at: string },
  ) {
    await wait();
    const db = load();
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw notFound();
    Object.assign(event, body, { updated_at: new Date().toISOString() });
    save(db);
    return event;
  },
  async deleteEvent(eventId: string) {
    await wait();
    const db = load();
    db.events = db.events.filter((e) => e.id !== eventId);
    db.registrations = db.registrations.filter((r) => r.event_id !== eventId);
    db.entries = db.entries.filter((e) => e.event_id !== eventId);
    save(db);
  },
  async addSpeaker(eventId: string, body: { name: string; email: string; title: string | null }) {
    await wait();
    const db = load();
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw notFound();
    const email = body.email.toLowerCase();
    if (event.speakers.some((s) => s.email === email)) {
      throw invalid("This person is already a speaker at this event.");
    }
    const now = new Date().toISOString();
    const speaker: Speaker = {
      id: crypto.randomUUID(),
      event_id: eventId,
      user_id: crypto.randomUUID(),
      name: body.name,
      email,
      title: body.title,
      transport: { status: "NONE" },
      accommodation: { state: "NOT_REQUESTED" },
      created_at: now,
      updated_at: now,
    };
    event.speakers.push(speaker);
    event.speaker_count = event.speakers.length;
    save(db);
    return speaker;
  },
  async updateSpeaker(
    eventId: string,
    speakerId: string,
    body: { name: string; email: string; title: string },
  ) {
    await wait();
    const db = load();
    const speaker = db.events
      .find((e) => e.id === eventId)
      ?.speakers.find((s) => s.id === speakerId);
    if (!speaker) throw notFound();
    Object.assign(speaker, body, {
      email: body.email.toLowerCase(),
      title: body.title || null,
      updated_at: new Date().toISOString(),
    });
    save(db);
    return speaker;
  },
  async removeSpeaker(eventId: string, speakerId: string) {
    await wait();
    const db = load();
    const event = db.events.find((e) => e.id === eventId);
    if (!event) throw notFound();
    event.speakers = event.speakers.filter((s) => s.id !== speakerId);
    event.speaker_count = event.speakers.length;
    save(db);
  },
  async listRegistrations(eventId: string) {
    await wait();
    return load().registrations.filter((r) => r.event_id === eventId);
  },
  async addRegistration(
    eventId: string,
    body: { name: string; email: string; organization: string | null },
  ) {
    await wait();
    const db = load();
    const registration: Registration = {
      id: crypto.randomUUID(),
      event_id: eventId,
      ...body,
      email: body.email.toLowerCase(),
      created_at: new Date().toISOString(),
    };
    db.registrations.push(registration);
    save(db);
    return registration;
  },
  async listEntries(eventId: string) {
    await wait();
    return load().entries.filter((e) => e.event_id === eventId);
  },
  async checkIn(eventId: string, registrationIds: string[]) {
    await wait();
    const db = load();
    const now = new Date().toISOString();
    const created = registrationIds.map((id) => {
      const registration = db.registrations.find((r) => r.id === id && r.event_id === eventId);
      if (!registration) throw invalid("registration does not belong to this event");
      if (db.entries.some((e) => e.registration_id === id)) {
        throw invalid("registration already has a gate entry");
      }
      const entry: Entry = {
        id: crypto.randomUUID(),
        event_id: eventId,
        kind: "REGISTERED",
        registration_id: id,
        attendee_name: registration.name,
        email: registration.email,
        organization: registration.organization,
        gate_note: null,
        entered_by: "mock-user",
        entered_at: now,
        updated_at: now,
      };
      db.entries.push(entry);
      return entry;
    });
    save(db);
    return created;
  },
  async addWalkIn(
    eventId: string,
    body: {
      attendee_name: string;
      email: string | null;
      organization: string | null;
      gate_note: string | null;
    },
  ) {
    await wait();
    const db = load();
    const now = new Date().toISOString();
    const entry: Entry = {
      id: crypto.randomUUID(),
      event_id: eventId,
      kind: "AD_HOC",
      registration_id: null,
      ...body,
      entered_by: "mock-user",
      entered_at: now,
      updated_at: now,
    };
    db.entries.push(entry);
    save(db);
    return [entry];
  },
  async updateEntry(eventId: string, entryId: string, gateNote: string) {
    await wait();
    const db = load();
    const entry = db.entries.find((e) => e.id === entryId && e.event_id === eventId);
    if (!entry) throw notFound();
    entry.gate_note = gateNote || null;
    entry.updated_at = new Date().toISOString();
    save(db);
    return entry;
  },
  async removeEntry(eventId: string, entryId: string) {
    await wait();
    const db = load();
    db.entries = db.entries.filter((e) => !(e.id === entryId && e.event_id === eventId));
    save(db);
  },
};
