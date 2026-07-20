import { mockDelay } from './delay.js';
import { mockHubOperations } from './mockHubOperations.js';
import { allEvents, allVenues, venueDetail } from './mockVenueCatalog.js';
import type {
  HubEventItem,
  ProcurementItem,
  StaffAllotment,
  StatusUpdateEntry,
  Venue,
  VenueDetail,
  VenueEvent,
} from './types.js';

export class VenueServiceError extends Error {
  constructor(public readonly code: 'venueNotFound') {
    super('This venue could not be found.');
    this.name = 'VenueServiceError';
  }
}

async function loadDetail(id: string): Promise<VenueDetail> {
  await mockDelay(180);
  const detail = venueDetail(id);
  if (!detail) {
    throw new VenueServiceError('venueNotFound');
  }
  return detail;
}

export async function fetchSampleVenues(limit = 5): Promise<Venue[]> {
  await mockDelay(220);
  return allVenues().slice(0, limit);
}

export async function fetchVenues(): Promise<Venue[]> {
  await mockDelay(600);
  return allVenues();
}

export async function fetchUpcomingEvents(): Promise<HubEventItem[]> {
  await mockDelay(500);
  return allEvents();
}

export async function fetchVenueDetail(id: string): Promise<VenueDetail> {
  await mockDelay(400);
  const detail = venueDetail(id);
  if (!detail) {
    throw new VenueServiceError('venueNotFound');
  }
  return detail;
}

export async function fetchVenueStaff(id: string): Promise<StaffAllotment[]> {
  return (await loadDetail(id)).staffAllotments;
}

export async function fetchVenueFinance(id: string): Promise<ProcurementItem[]> {
  return (await loadDetail(id)).procurements;
}

export async function fetchVenueStatusUpdates(id: string): Promise<StatusUpdateEntry[]> {
  const detail = await loadDetail(id);
  return mockHubOperations.venueTimeline(detail).map((status) => ({
    id: status.id,
    target: { kind: 'venue', id },
    message: status.message,
    category: 'INFO',
    source: status.source === 'AI summary' ? 'AI_GENERATED' : 'MANUAL',
    authorName: status.source === 'Manual update' ? 'Venue team' : undefined,
    createdAt: status.createdAt,
    updatedAt: status.createdAt,
  }));
}

export async function fetchVenueEvents(id: string): Promise<VenueEvent[]> {
  return (await loadDetail(id)).events;
}

export const mockVenueService = {
  fetchSampleVenues,
  fetchVenues,
  fetchUpcomingEvents,
  fetchVenueDetail,
  fetchVenueStaff,
  fetchVenueFinance,
  fetchVenueStatusUpdates,
  fetchVenueEvents,
};
