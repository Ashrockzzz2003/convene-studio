import type { StaffCategory, StatusTarget } from '#/lib/services/types.js';

function statusTargetKey(target: StatusTarget): readonly [string, string, string] {
  return ['status', target.kind, target.id] as const;
}

export const queryKeys = {
  auth: {
    all: ['auth'] as const,
    session: () => [...queryKeys.auth.all, 'session'] as const,
  },

  venues: {
    all: ['venues'] as const,
    lists: () => [...queryKeys.venues.all, 'list'] as const,
    list: () => [...queryKeys.venues.lists()] as const,
    sample: (limit: number) => [...queryKeys.venues.lists(), 'sample', limit] as const,
    upcomingEvents: () => [...queryKeys.venues.all, 'upcoming-events'] as const,
    details: () => [...queryKeys.venues.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.venues.details(), id] as const,
    staff: (id: string) => [...queryKeys.venues.detail(id), 'staff'] as const,
    finance: (id: string) => [...queryKeys.venues.detail(id), 'finance'] as const,
    statusUpdates: (id: string) => [...queryKeys.venues.detail(id), 'status-updates'] as const,
    events: (id: string) => [...queryKeys.venues.detail(id), 'events'] as const,
  },

  events: {
    all: ['events'] as const,
    lists: () => [...queryKeys.events.all, 'list'] as const,
    list: () => [...queryKeys.events.lists()] as const,
    sample: (limit: number) => [...queryKeys.events.lists(), 'sample', limit] as const,
    details: () => [...queryKeys.events.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.events.details(), id] as const,
    statusUpdates: (id: string) => [...queryKeys.events.detail(id), 'status-updates'] as const,
    entries: (eventId: string) => [...queryKeys.events.detail(eventId), 'entries'] as const,
    registeredAttendees: (eventId: string) =>
      [...queryKeys.events.detail(eventId), 'registered-attendees'] as const,
  },

  transport: {
    all: ['transport'] as const,
    myRequests: (requesterUserId: string) =>
      [...queryKeys.transport.all, 'my-requests', requesterUserId] as const,
    tasks: () => [...queryKeys.transport.all, 'tasks'] as const,
    task: (id: string) => [...queryKeys.transport.all, 'task', id] as const,
    notifications: (taskId: string) =>
      [...queryKeys.transport.all, 'notifications', taskId] as const,
  },

  accommodation: {
    all: ['accommodation'] as const,
    pools: () => [...queryKeys.accommodation.all, 'pools'] as const,
    pool: (id: string) => [...queryKeys.accommodation.all, 'pool', id] as const,
    myStatus: (userId: string) => [...queryKeys.accommodation.all, 'my-status', userId] as const,
  },

  finance: {
    all: ['finance'] as const,
    procurements: () => [...queryKeys.finance.all, 'procurements'] as const,
    bills: () => [...queryKeys.finance.all, 'bills'] as const,
    procurement: (id: string) => [...queryKeys.finance.all, 'procurement', id] as const,
    bill: (id: string) => [...queryKeys.finance.all, 'bill', id] as const,
  },

  posters: {
    all: ['posters'] as const,
    lists: () => [...queryKeys.posters.all, 'list'] as const,
    list: () => [...queryKeys.posters.lists()] as const,
    details: () => [...queryKeys.posters.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.posters.details(), id] as const,
    venueRefs: () => [...queryKeys.posters.all, 'venue-refs'] as const,
    eventRefs: (venueId: string) => [...queryKeys.posters.all, 'event-refs', venueId] as const,
    comments: (posterId: string) => [...queryKeys.posters.detail(posterId), 'comments'] as const,
    timeline: (posterId: string) => [...queryKeys.posters.detail(posterId), 'timeline'] as const,
  },

  staff: {
    all: ['staff'] as const,
    members: (query?: string, category?: StaffCategory) =>
      [...queryKeys.staff.all, 'members', { query: query ?? '', category: category ?? null }] as const,
    member: (id: string) => [...queryKeys.staff.all, 'member', id] as const,
    assignments: (targetKind: 'venue' | 'event', targetId: string) =>
      [...queryKeys.staff.all, 'assignments', targetKind, targetId] as const,
  },

  statusUpdates: {
    all: ['status-updates'] as const,
    list: (target: StatusTarget) => statusTargetKey(target),
  },

  notify: {
    all: ['notify'] as const,
    sent: (scopeKind: 'venue' | 'event' | 'transport', scopeId: string) =>
      [...queryKeys.notify.all, 'sent', scopeKind, scopeId] as const,
  },
} as const;

export type QueryKeys = typeof queryKeys;
