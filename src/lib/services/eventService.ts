import { ago, mockDelay, newId, nilIfBlank } from './delay.js';
import { MOCK_EVENT_IDS } from './mockVenueCatalog.js';
import { mockHubOperations } from './mockHubOperations.js';
import { allEvents, venueDetail } from './mockVenueCatalog.js';
import type {
  EventDetailPayload,
  EventEntry,
  EventEntryDraft,
  HubEventItem,
  RegisteredAttendee,
  StatusUpdateEntry,
} from './types.js';

export class EventServiceError extends Error {
  constructor(
    public readonly code:
      | 'eventNotFound'
      | 'entryNotFound'
      | 'attendeeNotFound'
      | 'emptyAttendeeName'
      | 'alreadyEntered',
    public readonly name_?: string,
  ) {
    super(code);
    this.name = 'EventServiceError';
  }
}

const NAME_POOL: Array<{ name: string; organization?: string }> = [
  { name: 'Aarav Menon', organization: 'Amrita University' },
  { name: 'Diya Krishnan', organization: 'Amrita University' },
  { name: 'Rahul Iyer', organization: 'TechNova Labs' },
  { name: 'Sneha Pillai', organization: 'TechNova Labs' },
  { name: 'Vikram Shetty', organization: 'Zenith Media' },
  { name: 'Ananya Rao' },
  { name: 'Karthik Subramanian', organization: 'CloudWorks' },
  { name: 'Meera Nair', organization: 'CloudWorks' },
  { name: 'Arjun Das', organization: 'Press Corps' },
  { name: 'Lakshmi Venkatesh' },
  { name: 'Rohan Kulkarni', organization: 'Skyline Events' },
  { name: 'Priya Raghavan', organization: 'Amrita University' },
];

function emailFor(name: string): string {
  return `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`;
}

function hashOffset(eventId: string): number {
  let hash = 0;
  for (let i = 0; i < eventId.length; i += 1) {
    hash = (hash + eventId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % NAME_POOL.length;
}

function makeRoster(eventId: string): RegisteredAttendee[] {
  const offset = hashOffset(eventId);
  return Array.from({ length: 8 }, (_, slot) => {
    const person = NAME_POOL[(offset + slot) % NAME_POOL.length]!;
    return {
      id: newId(),
      eventId,
      name: person.name,
      email: emailFor(person.name),
      organization: person.organization,
    };
  });
}

class MockEventEntryStore {
  private static instance: MockEventEntryStore | undefined;
  private entriesByEvent = new Map<string, EventEntry[]>();
  private rosterByEvent = new Map<string, RegisteredAttendee[]>();

  static get shared(): MockEventEntryStore {
    if (!MockEventEntryStore.instance) {
      MockEventEntryStore.instance = new MockEventEntryStore();
    }
    return MockEventEntryStore.instance;
  }

  private constructor() {
    this.seed();
  }

  entries(eventId: string): EventEntry[] {
    return [...(this.entriesByEvent.get(eventId) ?? [])].sort(
      (a, b) => b.enteredAt.getTime() - a.enteredAt.getTime(),
    );
  }

  registeredAttendees(eventId: string): RegisteredAttendee[] {
    const cached = this.rosterByEvent.get(eventId);
    if (cached) return cached;
    const roster = makeRoster(eventId);
    this.rosterByEvent.set(eventId, roster);
    return roster;
  }

  addAdHoc(eventId: string, draft: EventEntryDraft, enteredBy: string): EventEntry {
    const trimmedName = draft.attendeeName.trim();
    if (!trimmedName) {
      throw new EventServiceError('emptyAttendeeName');
    }

    const entry: EventEntry = {
      id: newId(),
      eventId,
      kind: 'AD_HOC',
      attendeeName: trimmedName,
      email: nilIfBlank(draft.email),
      organization: nilIfBlank(draft.organization),
      gateNote: nilIfBlank(draft.gateNote),
      enteredBy,
      enteredAt: new Date(),
      updatedAt: new Date(),
    };

    const list = this.entriesByEvent.get(eventId) ?? [];
    list.push(entry);
    this.entriesByEvent.set(eventId, list);
    return entry;
  }

  addRegistered(
    eventId: string,
    attendeeIds: string[],
    gateNote: string | undefined,
    enteredBy: string,
  ): EventEntry[] {
    const roster = this.registeredAttendees(eventId);
    const existing = this.entriesByEvent.get(eventId) ?? [];
    const added: EventEntry[] = [];

    for (const attendeeId of attendeeIds) {
      const attendee = roster.find((item) => item.id === attendeeId);
      if (!attendee) {
        throw new EventServiceError('attendeeNotFound');
      }

      const duplicate =
        existing.some((entry) => entry.registeredAttendeeId === attendeeId) ||
        added.some((entry) => entry.registeredAttendeeId === attendeeId);

      if (duplicate) {
        throw new EventServiceError('alreadyEntered', attendee.name);
      }

      added.push({
        id: newId(),
        eventId,
        kind: 'REGISTERED',
        registeredAttendeeId: attendee.id,
        attendeeName: attendee.name,
        email: attendee.email,
        organization: attendee.organization,
        gateNote: nilIfBlank(gateNote),
        enteredBy,
        enteredAt: new Date(),
        updatedAt: new Date(),
      });
    }

    this.entriesByEvent.set(eventId, [...existing, ...added]);
    return added;
  }

  update(id: string, eventId: string, draft: EventEntryDraft): EventEntry {
    const trimmedName = draft.attendeeName.trim();
    if (!trimmedName) {
      throw new EventServiceError('emptyAttendeeName');
    }

    const eventEntries = this.entriesByEvent.get(eventId);
    if (!eventEntries) {
      throw new EventServiceError('entryNotFound');
    }

    const index = eventEntries.findIndex((entry) => entry.id === id);
    if (index < 0) {
      throw new EventServiceError('entryNotFound');
    }

    const entry = { ...eventEntries[index]! };
    if (entry.kind === 'AD_HOC') {
      entry.attendeeName = trimmedName;
    }
    entry.email = nilIfBlank(draft.email);
    entry.organization = nilIfBlank(draft.organization);
    entry.gateNote = nilIfBlank(draft.gateNote);
    entry.updatedAt = new Date();

    eventEntries[index] = entry;
    this.entriesByEvent.set(eventId, eventEntries);
    return entry;
  }

  remove(id: string, eventId: string): void {
    const eventEntries = this.entriesByEvent.get(eventId);
    if (!eventEntries) {
      throw new EventServiceError('entryNotFound');
    }
    const index = eventEntries.findIndex((entry) => entry.id === id);
    if (index < 0) {
      throw new EventServiceError('entryNotFound');
    }
    eventEntries.splice(index, 1);
    this.entriesByEvent.set(eventId, eventEntries);
  }

  private seed(): void {
    const keynoteId = MOCK_EVENT_IDS.keynote;
    const roster = this.registeredAttendees(keynoteId);
    if (roster.length < 2) return;

    this.entriesByEvent.set(keynoteId, [
      {
        id: 'EE000001-0000-4000-8000-000000000001',
        eventId: keynoteId,
        kind: 'REGISTERED',
        registeredAttendeeId: roster[0]!.id,
        attendeeName: roster[0]!.name,
        email: roster[0]!.email,
        organization: roster[0]!.organization,
        enteredBy: 'Gate desk',
        enteredAt: ago(2400),
        updatedAt: ago(2400),
      },
      {
        id: 'EE000002-0000-4000-8000-000000000002',
        eventId: keynoteId,
        kind: 'REGISTERED',
        registeredAttendeeId: roster[1]!.id,
        attendeeName: roster[1]!.name,
        email: roster[1]!.email,
        organization: roster[1]!.organization,
        gateNote: 'Front-row reserved seat',
        enteredBy: 'Gate desk',
        enteredAt: ago(1500),
        updatedAt: ago(1500),
      },
      {
        id: 'EE000003-0000-4000-8000-000000000003',
        eventId: keynoteId,
        kind: 'AD_HOC',
        attendeeName: 'Sanjay Gupta',
        organization: 'City Press',
        gateNote: 'Walk-in press pass',
        enteredBy: 'Gate desk',
        enteredAt: ago(600),
        updatedAt: ago(600),
      },
    ]);
  }
}

const entryStore = MockEventEntryStore.shared;

export async function fetchSampleEvents(limit = 5): Promise<HubEventItem[]> {
  await mockDelay(220);
  return allEvents().slice(0, limit);
}

export async function fetchEvents(): Promise<HubEventItem[]> {
  await mockDelay(320);
  return allEvents();
}

export async function fetchEventDetail(id: string): Promise<EventDetailPayload> {
  await mockDelay(280);
  const item = allEvents().find((entry) => entry.event.id === id);
  const venue = item ? venueDetail(item.event.venueId)?.venue : undefined;
  if (!item || !venue) {
    throw new EventServiceError('eventNotFound');
  }
  return { event: item.event, venue };
}

export async function fetchEventStatusUpdates(id: string): Promise<StatusUpdateEntry[]> {
  const payload = await fetchEventDetail(id);
  return mockHubOperations.eventTimeline(payload.event).map((status) => ({
    id: status.id,
    target: { kind: 'event', id },
    message: status.message,
    category: 'INFO',
    source: status.source === 'AI summary' ? 'AI_GENERATED' : 'MANUAL',
    authorName: status.source === 'Manual update' ? 'Event team' : undefined,
    createdAt: status.createdAt,
    updatedAt: status.createdAt,
  }));
}

export async function fetchEntries(eventId: string): Promise<EventEntry[]> {
  await mockDelay(300);
  return entryStore.entries(eventId);
}

export async function fetchRegisteredAttendees(eventId: string): Promise<RegisteredAttendee[]> {
  await mockDelay(250);
  return entryStore.registeredAttendees(eventId);
}

export async function addAdHocEntry(
  eventId: string,
  draft: EventEntryDraft,
  enteredBy: string,
): Promise<EventEntry> {
  await mockDelay(350);
  return entryStore.addAdHoc(eventId, draft, enteredBy);
}

export async function addRegisteredEntries(
  eventId: string,
  attendeeIds: string[],
  gateNote: string | undefined,
  enteredBy: string,
): Promise<EventEntry[]> {
  await mockDelay(350);
  return entryStore.addRegistered(eventId, attendeeIds, gateNote, enteredBy);
}

export async function updateEntry(
  id: string,
  eventId: string,
  draft: EventEntryDraft,
): Promise<EventEntry> {
  await mockDelay(300);
  return entryStore.update(id, eventId, draft);
}

export async function removeEntry(id: string, eventId: string): Promise<void> {
  await mockDelay(250);
  entryStore.remove(id, eventId);
}

export const mockEventService = {
  fetchSampleEvents,
  fetchEvents,
  fetchEventDetail,
  fetchEventStatusUpdates,
  fetchEntries,
  fetchRegisteredAttendees,
  addAdHocEntry,
  addRegisteredEntries,
  updateEntry,
  removeEntry,
};
