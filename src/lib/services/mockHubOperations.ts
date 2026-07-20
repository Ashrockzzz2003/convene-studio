import { ago, newId } from './delay.js';
import type { OperationalStatus, VenueDetail, VenueEvent } from './types.js';

function timeline(summary: string, latest?: Date): OperationalStatus[] {
  return [
    {
      id: newId(),
      message: summary,
      source: 'AI summary',
      createdAt: latest ?? ago(900),
    },
    {
      id: newId(),
      message: 'Team leads checked in and readiness review completed.',
      source: 'Manual update',
      createdAt: ago(10800),
    },
    {
      id: newId(),
      message: 'Initial operating plan published.',
      source: 'Manual update',
      createdAt: ago(86400),
    },
  ];
}

export function venueTimeline(detail: VenueDetail): OperationalStatus[] {
  return timeline(detail.statusUpdatesSummary, detail.venue.latestStatusUpdate?.createdAt);
}

export function eventTimeline(event: VenueEvent): OperationalStatus[] {
  return timeline(event.statusSummary, event.startTime ? new Date(event.startTime.getTime() - 3600 * 1000) : undefined);
}

export const mockHubOperations = {
  venueTimeline,
  eventTimeline,
  timeline,
};
