import { ORG_IDS } from "@/lib/access";
import { ApiError, apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import { type Venue, type VenueDraft, venueListSchema, venueSchema } from "@/lib/venues/types";

export interface ListVenuesParams {
  orgId?: string;
  includeHidden?: boolean;
}

export async function listVenues({ orgId, includeHidden }: ListVenuesParams, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.list({ orgId, includeHidden });
  const data = await apiRequest("/venue", {
    params: { org_id: orgId, include_hidden: includeHidden ? "true" : undefined },
    schema: venueListSchema,
    signal,
  });
  return data.venues;
}

export async function getVenue(id: string, signal?: AbortSignal) {
  if (USE_MOCK_API) return mock.get(id);
  return apiRequest(`/venue/${encodeURIComponent(id)}`, { schema: venueSchema, signal });
}

export async function createVenue(draft: VenueDraft) {
  const body = {
    org_id: draft.orgId,
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    is_hidden: draft.isHidden,
  };
  if (USE_MOCK_API) return mock.create(body);
  return apiRequest("/venue", { method: "POST", body, schema: venueSchema });
}

export async function updateVenue(
  id: string,
  patch: Partial<Pick<VenueDraft, "name" | "description" | "isHidden">>,
) {
  const body = {
    name: patch.name?.trim(),
    description: patch.description === undefined ? undefined : patch.description.trim(),
    is_hidden: patch.isHidden,
  };
  if (USE_MOCK_API) return mock.update(id, body);
  return apiRequest(`/venue/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body,
    schema: venueSchema,
  });
}

/** The API soft-hides on DELETE; unhide with `updateVenue(id, { isHidden: false })`. */
export async function hideVenue(id: string) {
  if (USE_MOCK_API) return mock.update(id, { is_hidden: true });
  return apiRequest(`/venue/${encodeURIComponent(id)}`, { method: "DELETE", schema: venueSchema });
}

const MOCK_KEY = "convene.mock-venues";
const now = () => new Date().toISOString();
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const wait = () => new Promise((resolve) => setTimeout(resolve, 350));
const notFound = () => new ApiError({ failure: "not-found", status: 404 });
const save = (venues: Venue[]) => sessionStorage.setItem(MOCK_KEY, JSON.stringify(venues));

const mock = (() => {
  const seed: Venue[] = [
    {
      id: "mock-amriteswari",
      org_id: ORG_IDS.hall,
      name: "Amriteswari Hall",
      description: "Main auditorium — keynotes, plenaries and the closing ceremony.",
      is_hidden: false,
      created_at: ago(12),
      updated_at: ago(1),
    },
    {
      id: "mock-ab3-seminar",
      org_id: ORG_IDS.hall,
      name: "AB3 Seminar Hall",
      description: "Parallel tracks and workshops, 180 seats.",
      is_hidden: false,
      created_at: ago(10),
      updated_at: ago(3),
    },
    {
      id: "mock-food-court",
      org_id: ORG_IDS.food,
      name: "Food Court A",
      description: "Breakfast, lunch and dinner counters for delegates.",
      is_hidden: false,
      created_at: ago(9),
      updated_at: ago(0.2),
    },
    {
      id: "mock-pr-desk",
      org_id: ORG_IDS.pr,
      name: "Registration Desk",
      description: "Welcome kits, badges and the media wall.",
      is_hidden: false,
      created_at: ago(8),
      updated_at: ago(2),
    },
    {
      id: "mock-sponsor-lounge",
      org_id: ORG_IDS.sponsor,
      name: "Sponsor Lounge",
      description: null,
      is_hidden: false,
      created_at: ago(6),
      updated_at: ago(6),
    },
    {
      id: "mock-old-annex",
      org_id: ORG_IDS.design,
      name: "Old Design Annex",
      description: "Retired print room.",
      is_hidden: true,
      created_at: ago(30),
      updated_at: ago(20),
    },
  ];

  const load = (): Venue[] => {
    const raw = sessionStorage.getItem(MOCK_KEY);
    return raw ? (JSON.parse(raw) as Venue[]) : seed;
  };
  return {
    async list({ orgId, includeHidden }: ListVenuesParams) {
      await wait();
      return load().filter(
        (v) => (!orgId || v.org_id === orgId) && (includeHidden || !v.is_hidden),
      );
    },
    async get(id: string) {
      await wait();
      const venue = load().find((v) => v.id === id);
      if (!venue) throw notFound();
      return venue;
    },
    async create(body: {
      org_id: string;
      name: string;
      description: string | null;
      is_hidden: boolean;
    }) {
      await wait();
      const venue: Venue = {
        id: crypto.randomUUID(),
        ...body,
        created_at: now(),
        updated_at: now(),
      };
      save([...load(), venue]);
      return venue;
    },
    async update(id: string, body: { name?: string; description?: string; is_hidden?: boolean }) {
      await wait();
      const venues = load();
      const index = venues.findIndex((v) => v.id === id);
      const current = venues[index];
      if (!current) throw notFound();
      const next: Venue = {
        ...current,
        ...(body.name !== undefined && { name: body.name }),
        ...(body.description !== undefined && { description: body.description || null }),
        ...(body.is_hidden !== undefined && { is_hidden: body.is_hidden }),
        updated_at: now(),
      };
      venues[index] = next;
      save(venues);
      return next;
    },
  };
})();
