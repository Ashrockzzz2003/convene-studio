import { ORG_IDS } from "@/lib/access";
import { ApiError, apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  type ArtworkUpload,
  type Attachment,
  ARTWORK_UPLOAD_MAX_BYTES,
  artworkPresignSchema,
  commentSchema,
  downloadUrlSchema,
  inferAttachmentKind,
  peopleListSchema,
  type Person,
  type Poster,
  type PosterDraft,
  posterListSchema,
  posterSchema,
  type Reviewer,
  versionListSchema,
} from "@/lib/poster/types";

const path = (id: string, rest = "") => `/poster/${encodeURIComponent(id)}${rest}`;

export type ListPosterFilters = {
  venueId?: string;
  eventId?: string;
  status?: string;
  posterType?: string;
  audienceType?: string;
  q?: string;
};

export async function listPosters(filters: ListPosterFilters = {}, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.list(filters);
  const params: Record<string, string> = {};
  if (filters.venueId) params.venue_id = filters.venueId;
  if (filters.eventId) params.event_id = filters.eventId;
  if (filters.status) params.status = filters.status;
  if (filters.posterType) params.poster_type = filters.posterType;
  if (filters.audienceType) params.audience_type = filters.audienceType;
  if (filters.q?.trim()) params.q = filters.q.trim();
  return apiRequest("/poster", { schema: posterListSchema, params, signal });
}

export async function getPoster(id: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.get(id);
  return apiRequest(path(id), { schema: posterSchema, signal });
}

function audienceTypeForDraft(draft: Pick<PosterDraft, "posterType" | "audienceType">) {
  if (draft.posterType !== "ID_CARD") return null;
  return draft.audienceType ?? null;
}

export async function createPoster(draft: PosterDraft) {
  const body = {
    title: draft.title.trim(),
    details: draft.details?.trim() ?? "",
    poster_type: draft.posterType,
    audience_type: audienceTypeForDraft(draft),
    venue_id: draft.venueId || null,
    event_id: draft.eventId || null,
    assigned_designer: draft.assignedDesigner?.trim() || null,
    due_at: draft.dueAt || null,
  };
  if (USE_MOCK_API) return mock.create(body);
  return apiRequest("/poster", { method: "POST", body, schema: posterSchema });
}

export async function updatePoster(id: string, draft: Partial<PosterDraft>) {
  const body: Record<string, unknown> = {};
  if (draft.title !== undefined) body.title = draft.title.trim();
  if (draft.details !== undefined) body.details = draft.details.trim();
  if (draft.posterType !== undefined) body.poster_type = draft.posterType;
  if (draft.posterType !== undefined || draft.audienceType !== undefined) {
    // Clear when not ID_CARD; empty string clears on backends that treat key-present.
    const posterType = draft.posterType;
    if (posterType !== undefined && posterType !== "ID_CARD") {
      body.audience_type = "";
    } else if (draft.audienceType !== undefined || posterType === "ID_CARD") {
      body.audience_type = draft.audienceType ?? "";
    }
  }
  if (draft.assignedDesigner !== undefined) {
    body.assigned_designer = draft.assignedDesigner?.trim() || null;
  }
  if (draft.dueAt !== undefined) body.due_at = draft.dueAt || null;
  if (draft.venueId !== undefined || draft.eventId !== undefined) {
    body.update_links = true;
    body.venue_id = draft.venueId || null;
    body.event_id = draft.eventId || null;
  }
  if (USE_MOCK_API) return mock.update(id, body);
  return apiRequest(path(id), { method: "PATCH", body, schema: posterSchema });
}

export async function submitPoster(id: string) {
  if (USE_MOCK_API) return mock.submit(id);
  return apiRequest(path(id, "/submit"), { method: "POST", body: {}, schema: posterSchema });
}

export async function approvePoster(id: string) {
  if (USE_MOCK_API) return mock.approve(id);
  return apiRequest(path(id, "/approve"), { method: "POST", body: {}, schema: posterSchema });
}

export async function rejectPoster(id: string, reason: string) {
  const body = { reason: reason.trim() };
  if (USE_MOCK_API) return mock.reject(id, body.reason);
  return apiRequest(path(id, "/reject"), { method: "POST", body, schema: posterSchema });
}

export async function cancelPoster(id: string) {
  if (USE_MOCK_API) return mock.cancel(id);
  return apiRequest(path(id, "/cancel"), { method: "POST", body: {}, schema: posterSchema });
}

export async function addPosterComment(id: string, body: string) {
  const payload = { body: body.trim() };
  if (USE_MOCK_API) return mock.addComment(id, payload.body);
  return apiRequest(path(id, "/comment"), {
    method: "POST",
    body: payload,
    schema: commentSchema,
  });
}

export async function listPosterVersions(id: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.versions(id);
  return apiRequest(path(id, "/version"), { schema: versionListSchema, signal });
}

/**
 * Live upload mirrors Finance bills: JSON presign → PUT bytes to object store → confirm.
 * Multipart POST /attachment was removed from the hosted API.
 */
export async function uploadArtwork(id: string, draft: ArtworkUpload) {
  if (USE_MOCK_API) return mock.upload(id, draft);
  if (draft.file.size > ARTWORK_UPLOAD_MAX_BYTES) {
    throw new ApiError({
      failure: "invalid",
      status: 400,
      serverMessage: "File is too large (max 25 MB).",
    });
  }
  const name = draft.name?.trim() || draft.file.name || "artwork";
  const kind = draft.kind ?? inferAttachmentKind(draft.file);
  const contentType = draft.file.type || "application/octet-stream";
  const dimensions = draft.dimensions?.trim() || null;

  const presign = await apiRequest(path(id, "/attachment/presign"), {
    method: "POST",
    body: {
      name,
      kind,
      content_type: contentType,
      dimensions,
    },
    schema: artworkPresignSchema,
  });

  const putHeaders: Record<string, string> = { ...presign.headers };
  if (!Object.keys(putHeaders).some((k) => k.toLowerCase() === "content-type")) {
    putHeaders["Content-Type"] = contentType;
  }

  let putResponse: Response;
  try {
    putResponse = await fetch(presign.url, {
      method: presign.method || "PUT",
      headers: putHeaders,
      body: draft.file,
    });
  } catch {
    throw new ApiError({
      failure: "network",
      status: 0,
      serverMessage: "Couldn't reach object storage to upload the file.",
    });
  }
  if (!putResponse.ok) {
    throw new ApiError({
      failure: "server",
      status: putResponse.status,
      serverMessage: `Object upload failed (${putResponse.status}).`,
    });
  }

  return apiRequest(path(id, "/attachment/confirm"), {
    method: "POST",
    body: {
      attachment_id: presign.attachment_id,
      storage_key: presign.storage_key,
      name: presign.name || name,
      kind: presign.kind || kind,
      content_type: contentType,
      dimensions,
    },
    schema: posterSchema,
  });
}

export async function refreshAttachmentUrl(
  posterId: string,
  attachmentId: string,
  signal?: AbortSignal,
) {
  if (USE_MOCK_API) return mock.refreshUrl(posterId, attachmentId);
  return apiRequest(path(posterId, `/attachment/${encodeURIComponent(attachmentId)}`), {
    schema: downloadUrlSchema,
    signal,
  });
}

export async function searchPosterPeople(q = "", signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.searchPeople(q);
  return apiRequest("/poster/people", {
    schema: peopleListSchema,
    params: { q: q.trim() || undefined },
    signal,
  }).then((data) => data.people);
}

export async function addOptionalReviewers(id: string, userIds: string[]) {
  const body = { user_ids: userIds };
  if (USE_MOCK_API) return mock.addReviewers(id, userIds);
  return apiRequest(path(id, "/reviewer"), { method: "POST", body, schema: posterSchema });
}

export async function removeOptionalReviewer(id: string, userId: string) {
  if (USE_MOCK_API) return mock.removeReviewer(id, userId);
  return apiRequest(path(id, `/reviewer/${encodeURIComponent(userId)}`), {
    method: "DELETE",
    schema: posterSchema,
  });
}

const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();

function invalid(message: string) {
  return new ApiError({ failure: "invalid", status: 400, serverMessage: message });
}

function forbidden(message = "You don't have access to that.") {
  return new ApiError({ failure: "forbidden", status: 403, serverMessage: message });
}

function notFound() {
  return new ApiError({ failure: "not-found", status: 404 });
}

function seedPosters(): Poster[] {
  const lineageA = "poster-lineage-a";
  const lineageB = "poster-lineage-b";
  return [
    {
      id: lineageA,
      version: 2,
      org_id: ORG_IDS.pr,
      venue_id: "venue-hall-1",
      event_id: null,
      title: "Main entrance banner",
      details: "Welcome week · teal + slate, venue name large.",
      poster_type: "BANNER",
      audience_type: null,
      status: "IN_REVIEW",
      venue_name: "Main Hall",
      event_name: null,
      requested_by_user_id: "u-creator",
      requested_by_name: "Design lead",
      assigned_designer: "Ada",
      rejection_reason: null,
      due_at: null,
      attachments: [
        {
          id: "att-a1",
          name: "entrance-v2.png",
          kind: "IMAGE",
          download_url:
            "data:image/svg+xml," +
            encodeURIComponent(
              `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect fill="#0f172a" width="100%" height="100%"/><text x="50%" y="48%" fill="#5eead4" font-family="system-ui" font-size="36" text-anchor="middle">Entrance · v2</text></svg>`,
            ),
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
          size_bytes: 12_000,
          dimensions: "800x450",
          uploaded_by: "u-creator",
          created_at: now(),
        },
      ],
      comments: [
        {
          id: "c1",
          author_user_id: "u-creator",
          author_name: "Design lead",
          author_email: "design@example.com",
          body: "Updated type hierarchy after hall feedback.",
          created_at: now(),
        },
      ],
      timeline: [
        {
          id: "t1",
          version: 1,
          kind: "CREATED",
          message: "Poster created",
          detail: null,
          actor_user_id: "u-creator",
          actor_name: "Design lead",
actor_email: "you@example.com",
          occurred_at: now(),
        },
        {
          id: "t2",
          version: 2,
          kind: "VERSION_UPLOADED",
          message: "Artwork uploaded",
          detail: "entrance-v2.png",
          actor_user_id: "u-creator",
          actor_name: "Design lead",
actor_email: "you@example.com",
          occurred_at: now(),
        },
        {
          id: "t3",
          version: 2,
          kind: "STATUS_CHANGED",
          message: "Submitted for review",
          detail: null,
          actor_user_id: "u-creator",
          actor_name: "Design lead",
actor_email: "you@example.com",
          occurred_at: now(),
        },
      ],
      review_summary: {
        pr_admin_approval_required: true,
        pr_admin_approved: false,
      },
      reviewers: [
        {
          user_id: "opt1",
          name: "Bob",
          email: "bob@example.com",
          kind: "OPTIONAL",
          status: "PENDING",
          reason: null,
          decided_at: null,
        },
      ],
      created_at: now(),
      updated_at: now(),
    },
    {
      id: lineageB,
      version: 1,
      org_id: ORG_IDS.pr,
      venue_id: "venue-hall-1",
      event_id: "event-1",
      title: "Opening night standee",
      details: "Portrait 3×6 · sponsors strip at bottom.",
      poster_type: "STANDEE",
      audience_type: null,
      status: "DRAFT",
      venue_name: "Main Hall",
      event_name: "Opening night",
      requested_by_user_id: "u-creator",
      requested_by_name: "Design lead",
      assigned_designer: null,
      rejection_reason: null,
      due_at: null,
      attachments: [],
      comments: [],
      timeline: [
        {
          id: "t4",
          version: 1,
          kind: "CREATED",
          message: "Poster created",
          detail: null,
          actor_user_id: "u-creator",
          actor_name: "Design lead",
actor_email: "you@example.com",
          occurred_at: now(),
        },
      ],
      review_summary: {
        pr_admin_approval_required: true,
        pr_admin_approved: false,
      },
      reviewers: [],
      created_at: now(),
      updated_at: now(),
    },
  ];
}

let store = seedPosters();
const versionHistory = new Map<string, Poster[]>();

const MOCK_PEOPLE: Person[] = [
  { id: "opt1", name: "Bob", email: "bob@example.com" },
  { id: "u-cara", name: "Cara", email: "cara@example.com" },
  { id: "u-dev", name: "Dev", email: "dev@example.com" },
];

function bump(poster: Poster, patch: Partial<Poster>): Poster {
  const next: Poster = {
    ...poster,
    ...patch,
    version: poster.version + 1,
    attachments: (patch.attachments ?? poster.attachments).map((a) => ({ ...a })),
    updated_at: now(),
  };
  const history = versionHistory.get(poster.id) ?? [];
  history.push({ ...poster });
  versionHistory.set(poster.id, history);
  return next;
}

function replace(poster: Poster) {
  store = store.map((p) => (p.id === poster.id ? poster : p));
  return poster;
}

function requirePoster(id: string) {
  const poster = store.find((p) => p.id === id);
  if (!poster) throw notFound();
  return poster;
}

const mock = {
  list(filters: ListPosterFilters) {
    return store.filter((p) => {
      if (filters.venueId && p.venue_id !== filters.venueId) return false;
      if (filters.eventId && p.event_id !== filters.eventId) return false;
      if (filters.status && p.status !== filters.status) return false;
      if (filters.posterType && p.poster_type !== filters.posterType) return false;
      if (filters.audienceType && p.audience_type !== filters.audienceType) return false;
      if (filters.q?.trim()) {
        const q = filters.q.trim().toLowerCase();
        const hay = [
          p.title,
          p.details,
          p.venue_name,
          p.event_name,
          p.poster_type,
          p.audience_type,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  get(id: string) {
    return structuredClone(requirePoster(id));
  },

  create(body: {
    title: string;
    details: string;
    poster_type: string;
    audience_type?: string | null;
    venue_id: string | null;
    event_id: string | null;
    assigned_designer: string | null;
    due_at: string | null;
  }) {
    const id = uuid();
    const posterType = (body.poster_type as Poster["poster_type"]) || "BANNER";
    const poster: Poster = {
      id,
      version: 1,
      org_id: ORG_IDS.pr,
      venue_id: body.venue_id,
      event_id: body.event_id,
      title: body.title,
      details: body.details,
      poster_type: posterType,
      audience_type:
        posterType === "ID_CARD"
          ? ((body.audience_type as Poster["audience_type"]) ?? null)
          : null,
      status: "DRAFT",
      venue_name: body.venue_id ? "Main Hall" : "",
      event_name: body.event_id ? "Linked event" : null,
      requested_by_user_id: "u-me",
      requested_by_name: "You",
      assigned_designer: body.assigned_designer,
      rejection_reason: null,
      due_at: body.due_at,
      attachments: [],
      comments: [],
      timeline: [
        {
          id: uuid(),
          version: 1,
          kind: "CREATED",
          message: "Poster created",
          detail: null,
          actor_user_id: "u-me",
          actor_name: "You",
actor_email: "you@example.com",
          occurred_at: now(),
        },
      ],
      review_summary: {
        pr_admin_approval_required: true,
        pr_admin_approved: false,
      },
      reviewers: [],
      created_at: now(),
      updated_at: now(),
    };
    store = [poster, ...store];
    return structuredClone(poster);
  },

  update(id: string, body: Record<string, unknown>) {
    const poster = requirePoster(id);
    if (poster.status === "CANCELLED") {
      throw invalid("Cancelled posters can't be edited.");
    }
    const links = body.update_links === true;
    const venueId = links
      ? ((body.venue_id as string | null) ?? null)
      : poster.venue_id;
    const eventId = links
      ? ((body.event_id as string | null) ?? null)
      : poster.event_id;
    const nextType =
      typeof body.poster_type === "string"
        ? (body.poster_type as Poster["poster_type"])
        : poster.poster_type;
    let nextAudience = poster.audience_type;
    if (body.audience_type !== undefined) {
      const raw = body.audience_type;
      nextAudience =
        raw === null || raw === ""
          ? null
          : (raw as Poster["audience_type"]);
    }
    if (nextType !== "ID_CARD") nextAudience = null;
    const next = bump(poster, {
      title: typeof body.title === "string" ? body.title : poster.title,
      details: typeof body.details === "string" ? body.details : poster.details,
      poster_type: nextType,
      audience_type: nextAudience,
      assigned_designer:
        body.assigned_designer === undefined
          ? poster.assigned_designer
          : (body.assigned_designer as string | null),
      due_at: body.due_at === undefined ? poster.due_at : (body.due_at as string | null),
      venue_id: venueId,
      event_id: eventId,
      venue_name: venueId ? poster.venue_name || "Main Hall" : "",
      event_name: eventId ? poster.event_name || "Linked event" : null,
      timeline: [
        ...poster.timeline,
        {
          id: uuid(),
          version: poster.version + 1,
          kind: "EDITED",
          message: "Details updated",
          detail: null,
          actor_user_id: "u-me",
          actor_name: "You",
          actor_email: "you@example.com",
          occurred_at: now(),
        },
      ],
    });
    return structuredClone(replace(next));
  },

  submit(id: string) {
    const poster = requirePoster(id);
    if (poster.status !== "DRAFT" && poster.status !== "REJECTED") {
      throw invalid("Only drafts or rejected posters can be submitted.");
    }
    return structuredClone(
      replace({
        ...poster,
        status: "IN_REVIEW",
        rejection_reason: null,
        reviewers: poster.reviewers.map((r) => ({
          ...r,
          status: "PENDING" as const,
          reason: null,
          decided_at: null,
        })),
        updated_at: now(),
        timeline: [
          ...poster.timeline,
          {
            id: uuid(),
            version: poster.version,
            kind: "STATUS_CHANGED",
            message: "Submitted for review",
            detail: null,
            actor_user_id: "u-me",
            actor_name: "You",
actor_email: "you@example.com",
            occurred_at: now(),
          },
        ],
      }),
    );
  },

  approve(id: string) {
    const poster = requirePoster(id);
    if (poster.status !== "IN_REVIEW") throw invalid("Poster isn't in review.");
    const reviewers: Reviewer[] = [
      ...poster.reviewers.filter((r) => r.kind !== "PR_ADMIN" || r.user_id !== "u-me"),
      {
        user_id: "u-me",
        name: "You",
        email: "you@example.com",
        kind: "PR_ADMIN",
        status: "APPROVED",
        reason: null,
        decided_at: now(),
      },
    ];
    return structuredClone(
      replace({
        ...poster,
        status: "APPROVED",
        reviewers,
        review_summary: {
          pr_admin_approval_required: true,
          pr_admin_approved: true,
        },
        updated_at: now(),
        timeline: [
          ...poster.timeline,
          {
            id: uuid(),
            version: poster.version,
            kind: "STATUS_CHANGED",
            message: "Approved",
            detail: null,
            actor_user_id: "u-me",
            actor_name: "You",
actor_email: "you@example.com",
            occurred_at: now(),
          },
        ],
      }),
    );
  },

  reject(id: string, reason: string) {
    const poster = requirePoster(id);
    if (poster.status !== "IN_REVIEW" && poster.status !== "APPROVED") {
      throw invalid("This poster can't be rejected.");
    }
    if (!reason.trim()) throw invalid("Add a short reason.");
    const reviewers: Reviewer[] = [
      ...poster.reviewers.filter((r) => r.kind !== "PR_ADMIN" || r.user_id !== "u-me"),
      {
        user_id: "u-me",
        name: "You",
        email: "you@example.com",
        kind: "PR_ADMIN",
        status: "REJECTED",
        reason,
        decided_at: now(),
      },
    ];
    return structuredClone(
      replace({
        ...poster,
        status: "REJECTED",
        rejection_reason: reason,
        reviewers,
        review_summary: {
          pr_admin_approval_required: true,
          pr_admin_approved: false,
        },
        updated_at: now(),
        timeline: [
          ...poster.timeline,
          {
            id: uuid(),
            version: poster.version,
            kind: "STATUS_CHANGED",
            message: "Rejected",
            detail: reason,
            actor_user_id: "u-me",
            actor_name: "You",
actor_email: "you@example.com",
            occurred_at: now(),
          },
        ],
      }),
    );
  },

  cancel(id: string) {
    const poster = requirePoster(id);
    if (poster.status === "CANCELLED") {
      throw invalid("Can't cancel this poster.");
    }
    return structuredClone(
      replace({
        ...poster,
        status: "CANCELLED",
        updated_at: now(),
        timeline: [
          ...poster.timeline,
          {
            id: uuid(),
            version: poster.version,
            kind: "STATUS_CHANGED",
            message: "Cancelled",
            detail: null,
            actor_user_id: "u-me",
            actor_name: "You",
actor_email: "you@example.com",
            occurred_at: now(),
          },
        ],
      }),
    );
  },

  addComment(id: string, body: string) {
    const poster = requirePoster(id);
    const comment = {
      id: uuid(),
      author_user_id: "u-me",
      author_name: "You",
      author_email: "you@example.com",
      body,
      created_at: now(),
    };
    replace({
      ...poster,
      comments: [...poster.comments, comment],
      timeline: [
        ...poster.timeline,
        {
          id: uuid(),
          version: poster.version,
          kind: "COMMENT_ADDED",
          message: "Comment added",
          detail: null,
          actor_user_id: "u-me",
          actor_name: "You",
actor_email: "you@example.com",
          occurred_at: now(),
        },
      ],
      updated_at: now(),
    });
    return comment;
  },

  versions(id: string) {
    const poster = requirePoster(id);
    const history = versionHistory.get(id) ?? [];
    return [...history, poster].map((p) => structuredClone(p));
  },

  upload(id: string, draft: ArtworkUpload) {
    const poster = requirePoster(id);
    if (poster.status === "CANCELLED") {
      throw forbidden("Can't upload to a cancelled poster.");
    }
    const kind =
      draft.kind ??
      (draft.file.type.includes("pdf")
        ? "PDF"
        : draft.file.type.includes("svg")
          ? "VECTOR"
          : "IMAGE");
    const attachment: Attachment = {
      id: uuid(),
      name: draft.name?.trim() || draft.file.name,
      kind,
      download_url: kind === "IMAGE" ? URL.createObjectURL(draft.file) : null,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      size_bytes: draft.file.size,
      dimensions: draft.dimensions ?? null,
      uploaded_by: "u-me",
      created_at: now(),
    };
    const reopen = poster.status === "APPROVED" || poster.status === "IN_REVIEW";
    const next = bump(poster, {
      attachments: [...poster.attachments, attachment],
      status: poster.status === "APPROVED" ? "IN_REVIEW" : poster.status,
      rejection_reason: poster.status === "APPROVED" ? null : poster.rejection_reason,
      review_summary:
        poster.status === "APPROVED"
          ? { pr_admin_approval_required: true, pr_admin_approved: false }
          : poster.review_summary,
      reviewers: reopen
        ? poster.reviewers.map((r) => ({
            ...r,
            status: "PENDING" as const,
            reason: null,
            decided_at: null,
          }))
        : poster.reviewers,
      timeline: [
        ...poster.timeline,
        {
          id: uuid(),
          version: poster.version + 1,
          kind: "VERSION_UPLOADED",
          message: "Artwork uploaded",
          detail: attachment.name,
          actor_user_id: "u-me",
          actor_name: "You",
          actor_email: "you@example.com",
          occurred_at: now(),
        },
        ...(poster.status === "APPROVED"
          ? [
              {
                id: uuid(),
                version: poster.version + 1,
                kind: "STATUS_CHANGED" as const,
                message: "Status changed",
                detail: "APPROVED → IN_REVIEW",
                actor_user_id: "u-me",
                actor_name: "You",
                actor_email: "you@example.com",
                occurred_at: now(),
              },
            ]
          : []),
      ],
    });
    return structuredClone(replace(next));
  },

  refreshUrl(posterId: string, attachmentId: string) {
    const poster = requirePoster(posterId);
    const att = poster.attachments.find((a) => a.id === attachmentId);
    if (!att?.download_url) throw notFound();
    return {
      id: att.id,
      name: att.name,
      kind: att.kind,
      download_url: att.download_url,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    };
  },

  searchPeople(q: string): Person[] {
    const needle = q.trim().toLowerCase();
    return MOCK_PEOPLE.filter(
      (p) =>
        !needle ||
        p.name.toLowerCase().includes(needle) ||
        p.email.toLowerCase().includes(needle),
    );
  },

  addReviewers(id: string, userIds: string[]) {
    const poster = requirePoster(id);
    if (poster.status === "CANCELLED") {
      throw invalid("Reviewers can't be changed on a cancelled poster.");
    }
    const existing = new Set(poster.reviewers.map((r) => r.user_id));
    const added: Reviewer[] = userIds
      .filter((uid) => !existing.has(uid))
      .map((uid) => {
        const known = MOCK_PEOPLE.find((p) => p.id === uid);
        return {
          user_id: uid,
          name: known?.name ?? uid.slice(0, 8),
          email: known?.email ?? null,
          kind: "OPTIONAL" as const,
          status: "PENDING" as const,
          reason: null,
          decided_at: null,
        };
      });
    return structuredClone(
      replace({
        ...poster,
        reviewers: [...poster.reviewers, ...added],
        updated_at: now(),
      }),
    );
  },

  removeReviewer(id: string, userId: string) {
    const poster = requirePoster(id);
    const target = poster.reviewers.find((r) => r.user_id === userId);
    if (!target || target.kind !== "OPTIONAL" || target.status !== "PENDING") {
      throw invalid("Only pending optional reviewers can be removed.");
    }
    return structuredClone(
      replace({
        ...poster,
        reviewers: poster.reviewers.filter((r) => r.user_id !== userId),
        updated_at: now(),
      }),
    );
  },
};
