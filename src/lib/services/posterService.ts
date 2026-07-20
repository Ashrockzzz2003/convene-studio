import { mockDelay, newId, nilIfBlank } from './delay.js';
import {
  POSTER_STATUS_DISPLAY,
  eventRefs,
  seedCommentsByPoster,
  seedPosters,
  seedTimelineByPoster,
  venueRefs,
} from './mockPosterSeed.js';
import type {
  Poster,
  PosterComment,
  PosterDraft,
  PosterEventRef,
  PosterStatus,
  PosterTimelineEntry,
  PosterTimelineEventKind,
  PosterVenueRef,
} from './types.js';
import { canTransitionPosterStatus } from './types.js';

export class PosterServiceError extends Error {
  constructor(
    public readonly code:
      | 'posterNotFound'
      | 'venueNotFound'
      | 'emptyTitle'
      | 'emptyComment'
      | 'invalidTransition',
    public readonly from?: PosterStatus,
    public readonly to?: PosterStatus,
  ) {
    super(code);
    this.name = 'PosterServiceError';
  }
}

class MockPosterStore {
  private static instance: MockPosterStore | undefined;
  private posters: Poster[];
  private commentsByPoster: Map<string, PosterComment[]>;
  private timelineByPoster: Map<string, PosterTimelineEntry[]>;
  readonly venueRefs: PosterVenueRef[];
  readonly eventRefs: PosterEventRef[];

  static get shared(): MockPosterStore {
    if (!MockPosterStore.instance) {
      MockPosterStore.instance = new MockPosterStore();
    }
    return MockPosterStore.instance;
  }

  private constructor() {
    this.venueRefs = venueRefs;
    this.eventRefs = eventRefs;
    this.posters = structuredClone(seedPosters);
    this.commentsByPoster = new Map(
      Object.entries(seedCommentsByPoster).map(([key, value]) => [key, structuredClone(value)]),
    );
    this.timelineByPoster = new Map(
      Object.entries(seedTimelineByPoster).map(([key, value]) => [key, structuredClone(value)]),
    );
  }

  allPosters(): Poster[] {
    return [...this.posters].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  poster(id: string): Poster | undefined {
    return this.posters.find((item) => item.id === id);
  }

  comments(posterId: string): PosterComment[] {
    return [...(this.commentsByPoster.get(posterId) ?? [])].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }

  timeline(posterId: string): PosterTimelineEntry[] {
    return [...(this.timelineByPoster.get(posterId) ?? [])].sort(
      (a, b) => b.occurredAt.getTime() - a.occurredAt.getTime(),
    );
  }

  private appendTimeline(
    posterId: string,
    kind: PosterTimelineEventKind,
    message: string,
    actorName: string,
  ): void {
    const entry: PosterTimelineEntry = {
      id: newId(),
      posterId,
      kind,
      message,
      actorName,
      occurredAt: new Date(),
    };
    const list = this.timelineByPoster.get(posterId) ?? [];
    list.push(entry);
    this.timelineByPoster.set(posterId, list);
  }

  create(draft: PosterDraft, requestedBy: string): Poster {
    const trimmedTitle = draft.title.trim();
    if (!trimmedTitle) {
      throw new PosterServiceError('emptyTitle');
    }

    const venue = this.venueRefs.find((item) => item.id === draft.venueId);
    if (!venue) {
      throw new PosterServiceError('venueNotFound');
    }

    const event = draft.eventId
      ? this.eventRefs.find((item) => item.id === draft.eventId && item.venueId === venue.id)
      : undefined;

    const now = new Date();
    const poster: Poster = {
      id: newId(),
      title: trimmedTitle,
      details: nilIfBlank(draft.details),
      posterType: draft.posterType,
      status: 'DRAFT',
      venue,
      event,
      currentVersion: 1,
      attachments: [],
      requestedBy,
      assignedDesigner: nilIfBlank(draft.assignedDesigner),
      dueDate: draft.dueDate,
      createdAt: now,
      updatedAt: now,
    };

    this.posters.push(poster);
    this.appendTimeline(
      poster.id,
      'CREATED',
      `Poster requested for ${venue.name}.`,
      requestedBy,
    );
    return poster;
  }

  update(id: string, draft: PosterDraft, editorName: string): Poster {
    const trimmedTitle = draft.title.trim();
    if (!trimmedTitle) {
      throw new PosterServiceError('emptyTitle');
    }

    const index = this.posters.findIndex((item) => item.id === id);
    if (index < 0) {
      throw new PosterServiceError('posterNotFound');
    }

    const venue = this.venueRefs.find((item) => item.id === draft.venueId);
    if (!venue) {
      throw new PosterServiceError('venueNotFound');
    }

    const event = draft.eventId
      ? this.eventRefs.find((item) => item.id === draft.eventId && item.venueId === venue.id)
      : undefined;

    const existing = this.posters[index]!;
    const updated: Poster = {
      ...existing,
      title: trimmedTitle,
      details: nilIfBlank(draft.details),
      posterType: draft.posterType,
      venue,
      event,
      assignedDesigner: nilIfBlank(draft.assignedDesigner),
      dueDate: draft.dueDate,
      updatedAt: new Date(),
    };

    this.posters[index] = updated;
    this.appendTimeline(id, 'EDITED', 'Poster details updated.', editorName);
    return updated;
  }

  transition(
    id: string,
    next: PosterStatus,
    actorName: string,
    note?: string,
  ): Poster {
    const index = this.posters.findIndex((item) => item.id === id);
    if (index < 0) {
      throw new PosterServiceError('posterNotFound');
    }

    const existing = this.posters[index]!;
    if (!canTransitionPosterStatus(existing.status, next)) {
      throw new PosterServiceError('invalidTransition', existing.status, next);
    }

    const updated: Poster = {
      ...existing,
      status: next,
      rejectionReason: next === 'REJECTED' ? nilIfBlank(note) : undefined,
      updatedAt: new Date(),
    };
    this.posters[index] = updated;

    let message = `Status changed from ${POSTER_STATUS_DISPLAY[existing.status]} to ${POSTER_STATUS_DISPLAY[next]}.`;
    const rejectionNote = nilIfBlank(note);
    if (next === 'REJECTED' && rejectionNote) {
      message += ` Reason: ${rejectionNote}`;
    }

    this.appendTimeline(id, 'STATUS_CHANGED', message, actorName);
    return updated;
  }

  addComment(posterId: string, message: string, authorName: string): PosterComment {
    const trimmed = message.trim();
    if (!trimmed) {
      throw new PosterServiceError('emptyComment');
    }

    const poster = this.poster(posterId);
    if (!poster) {
      throw new PosterServiceError('posterNotFound');
    }

    const comment: PosterComment = {
      id: newId(),
      posterId,
      version: poster.currentVersion,
      authorName,
      message: trimmed,
      createdAt: new Date(),
    };

    const list = this.commentsByPoster.get(posterId) ?? [];
    list.push(comment);
    this.commentsByPoster.set(posterId, list);

    this.appendTimeline(
      posterId,
      'COMMENT_ADDED',
      `Comment added on v${poster.currentVersion}.`,
      authorName,
    );
    return comment;
  }
}

const store = MockPosterStore.shared;

export async function fetchPosters(): Promise<Poster[]> {
  await mockDelay(500);
  return store.allPosters();
}

export async function fetchPoster(id: string): Promise<Poster> {
  await mockDelay(300);
  const poster = store.poster(id);
  if (!poster) {
    throw new PosterServiceError('posterNotFound');
  }
  return poster;
}

export async function fetchVenueRefs(): Promise<PosterVenueRef[]> {
  await mockDelay(200);
  return store.venueRefs;
}

export async function fetchEventRefs(venueId: string): Promise<PosterEventRef[]> {
  await mockDelay(200);
  return store.eventRefs.filter((item) => item.venueId === venueId);
}

export async function createPoster(draft: PosterDraft, requestedBy: string): Promise<Poster> {
  await mockDelay(500);
  return store.create(draft, requestedBy);
}

export async function updatePoster(
  id: string,
  draft: PosterDraft,
  editorName: string,
): Promise<Poster> {
  await mockDelay(400);
  return store.update(id, draft, editorName);
}

export async function submitForReview(id: string, actorName: string): Promise<Poster> {
  await mockDelay(300);
  return store.transition(id, 'IN_REVIEW', actorName);
}

export async function approvePoster(id: string, reviewerName: string): Promise<Poster> {
  await mockDelay(300);
  return store.transition(id, 'APPROVED', reviewerName);
}

export async function rejectPoster(
  id: string,
  reason: string,
  reviewerName: string,
): Promise<Poster> {
  await mockDelay(300);
  return store.transition(id, 'REJECTED', reviewerName, reason);
}

export async function cancelPoster(id: string, actorName: string): Promise<Poster> {
  await mockDelay(300);
  return store.transition(id, 'CANCELLED', actorName);
}

export async function fetchComments(posterId: string): Promise<PosterComment[]> {
  await mockDelay(250);
  return store.comments(posterId);
}

export async function addComment(
  posterId: string,
  message: string,
  authorName: string,
): Promise<PosterComment> {
  await mockDelay(300);
  return store.addComment(posterId, message, authorName);
}

export async function fetchTimeline(posterId: string): Promise<PosterTimelineEntry[]> {
  await mockDelay(250);
  return store.timeline(posterId);
}

export const mockPosterService = {
  fetchPosters,
  fetchPoster,
  fetchVenueRefs,
  fetchEventRefs,
  createPoster,
  updatePoster,
  submitForReview,
  approvePoster,
  rejectPoster,
  cancelPoster,
  fetchComments,
  addComment,
  fetchTimeline,
};
