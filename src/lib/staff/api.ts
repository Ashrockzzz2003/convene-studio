import { z } from "zod";
import { ORG_IDS, type OrgSlug } from "@/lib/access";
import { ApiError, apiRequest } from "@/lib/api/client";
import { USE_MOCK_API } from "@/lib/auth/service";
import {
  type StaffCreateDraft,
  type StaffMembershipDraft,
  type StaffRole,
  type StaffSaveResult,
  type StaffUpdateDraft,
  type StaffUser,
  staffListSchema,
  staffUserSchema,
  toApiConferenceRole,
  toApiStaffType,
} from "@/lib/staff/types";

export async function listStaff(params?: {
  q?: string;
  orgId?: string;
  signal?: AbortSignal;
}): Promise<StaffUser[]> {
  if (USE_MOCK_API) return mock.list(params?.q, params?.orgId);
  const data = await apiRequest("/staff", {
    schema: staffListSchema,
    signal: params?.signal,
    params: {
      q: params?.q?.trim() || undefined,
      org_id: params?.orgId || undefined,
    },
  });
  return data.users;
}

export async function getStaff(id: string, signal?: AbortSignal): Promise<StaffUser> {
  if (USE_MOCK_API) return mock.get(id);
  return apiRequest(`/staff/${encodeURIComponent(id)}`, {
    schema: staffUserSchema,
    signal,
  });
}

export async function createStaff(draft: StaffCreateDraft): Promise<StaffSaveResult> {
  if (USE_MOCK_API) return mock.create(draft);
  return createLive(draft);
}

export async function updateStaff(id: string, draft: StaffUpdateDraft): Promise<StaffUser> {
  if (USE_MOCK_API) return mock.update(id, draft);
  return updateLive(id, draft);
}

export async function deleteStaff(id: string): Promise<void> {
  if (USE_MOCK_API) {
    await mock.delete(id);
    return;
  }
  await apiRequest(`/staff/${encodeURIComponent(id)}`, {
    method: "DELETE",
    schema: z.unknown(),
  });
}

function profileFields(draft: Pick<StaffCreateDraft, "conferenceRole" | "affiliation">) {
  const conference_role = toApiConferenceRole(draft.conferenceRole ?? null);
  const affiliation = draft.affiliation?.trim() || null;
  return { conference_role, affiliation };
}

async function createLive(draft: StaffCreateDraft): Promise<StaffSaveResult> {
  const name = draft.name.trim();
  const email = draft.email.trim().toLowerCase();
  const phone = draft.phone?.trim() || null;
  const memberships = uniqueMemberships(draft.memberships);
  const type = toApiStaffType(draft.type ?? "other");
  const profile = profileFields(draft);

  const demoPassword = !!draft.demoPassword;

  if (draft.isGeneralAdmin && memberships.length === 0) {
    const user = await apiRequest("/staff", {
      method: "POST",
      body: {
        name,
        email,
        phone,
        type,
        ...profile,
        org_ids: null,
        org_role: null,
        is_general_admin: true,
        demo_password: demoPassword,
      },
      schema: staffUserSchema,
    });
    return { user, provisionalPassword: user.provisional_password };
  }

  if (!draft.isGeneralAdmin && memberships.length === 0) {
    throw new ApiError({
      failure: "invalid",
      status: 400,
      serverMessage: "Pick at least one org.",
    });
  }

  let provisional: string | null | undefined;
  let first = true;
  let last: StaffUser | null = null;
  for (const [role, group] of groupByRole(memberships)) {
    const orgIds = group.map((m) => m.orgId);
    const user = await apiRequest("/staff", {
      method: "POST",
      body: {
        name,
        email,
        phone,
        type,
        ...profile,
        org_ids: orgIds,
        org_role: role,
        is_general_admin: !!draft.isGeneralAdmin && first,
        demo_password: demoPassword,
      },
      schema: staffUserSchema,
    });
    provisional ??= user.provisional_password;
    last = user;
    first = false;
  }
  if (!last) {
    throw new ApiError({ failure: "invalid", status: 400, serverMessage: "Pick at least one org." });
  }
  return { user: last, provisionalPassword: provisional };
}

async function updateLive(id: string, draft: StaffUpdateDraft): Promise<StaffUser> {
  const name = draft.name.trim();
  const phone = draft.phone?.trim() || null;
  const desired = uniqueMemberships(draft.memberships);
  const current = await getStaff(id);

  const currentBySlug = new Map(
    current.orgs.map((o) => [o.org_slug.toLowerCase(), (o.role ?? "member").toLowerCase()]),
  );
  const desiredBySlug = new Map(desired.map((m) => [m.orgSlug.toLowerCase(), m.role]));

  const removeSlugs = [...currentBySlug.keys()].filter((slug) => {
    const next = desiredBySlug.get(slug);
    return !next || next !== currentBySlug.get(slug);
  });
  const removeOrgIds = removeSlugs
    .map((slug) => current.orgs.find((o) => o.org_slug.toLowerCase() === slug)?.org_id)
    .filter((id): id is string => !!id);

  const type = draft.type ? toApiStaffType(draft.type) : undefined;
  // Empty string clears conference_role / affiliation when the key is present.
  const conference_role = toApiConferenceRole(draft.conferenceRole ?? null) ?? "";
  const affiliation = draft.affiliation?.trim() || "";
  await apiRequest(`/staff/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: {
      name,
      phone,
      type,
      conference_role,
      affiliation,
      add_org_ids: null,
      remove_org_ids: removeOrgIds.length ? removeOrgIds : null,
    },
    schema: staffUserSchema,
  });

  const toAttach = desired.filter((m) => {
    const existing = currentBySlug.get(m.orgSlug.toLowerCase());
    return !existing || existing !== m.role;
  });

  for (const [role, group] of groupByRole(toAttach)) {
    await apiRequest("/staff", {
      method: "POST",
      body: {
        name,
        email: current.email,
        phone,
        type,
        conference_role: conference_role || null,
        affiliation: affiliation || null,
        org_ids: group.map((m) => m.orgId),
        org_role: role,
        is_general_admin: false,
      },
      schema: staffUserSchema,
    });
  }

  return getStaff(id);
}

function uniqueMemberships(list: StaffMembershipDraft[]) {
  const map = new Map<string, StaffMembershipDraft>();
  for (const m of list) map.set(m.orgSlug.toLowerCase(), m);
  return [...map.values()];
}

function groupByRole(list: StaffMembershipDraft[]): Array<[StaffRole, StaffMembershipDraft[]]> {
  const map = new Map<StaffRole, StaffMembershipDraft[]>();
  for (const m of list) {
    const bucket = map.get(m.role) ?? [];
    bucket.push(m);
    map.set(m.role, bucket);
  }
  return [...map.entries()];
}

const MOCK_KEY = "convene.mock-staff.v4";

function now() {
  return new Date().toISOString();
}

const mock = {
  load(): StaffUser[] {
    const raw = sessionStorage.getItem(MOCK_KEY);
    if (raw) {
      try {
        return z.array(staffUserSchema).parse(JSON.parse(raw));
      } catch {
        /* reseed */
      }
    }
    const seed: StaffUser[] = [
      {
        id: "mock-staff-hall",
        name: "Hall Admin",
        email: "hall.admin@example.com",
        phone: null,
        type: "faculty",
        conference_role: "LOCAL_ORGANIZING_COMMITTEE",
        affiliation: "Amrita Vishwa Vidyapeetham",
        state: "active",
        is_general_admin: false,
        is_platform_administrator: false,
        demo_password: false,
        orgs: [{ org_id: ORG_IDS.hall, org_slug: "hall", role: "admin" }],
        created_at: now(),
        updated_at: now(),
      },
      {
        id: "mock-staff-finance",
        name: "Finance Admin",
        email: "finance.admin@example.com",
        phone: null,
        type: "faculty",
        conference_role: null,
        affiliation: "Amrita Vishwa Vidyapeetham",
        state: "active",
        is_general_admin: false,
        is_platform_administrator: false,
        demo_password: false,
        orgs: [{ org_id: ORG_IDS.finance, org_slug: "finance", role: "admin" }],
        created_at: now(),
        updated_at: now(),
      },
      {
        id: "mock-staff-platform",
        name: "Platform Admin",
        email: "admin@gmail.com",
        phone: null,
        type: "other",
        conference_role: null,
        affiliation: null,
        state: "active",
        is_general_admin: true,
        is_platform_administrator: true,
        demo_password: false,
        orgs: [],
        created_at: now(),
        updated_at: now(),
      },
      {
        id: "mock-guest-alice",
        name: "Alice Guest",
        email: "alice.guest@example.com",
        phone: null,
        type: "student",
        conference_role: "PAPER_AUTHOR",
        affiliation: "Amrita Vishwa Vidyapeetham",
        state: "active",
        is_general_admin: false,
        is_platform_administrator: false,
        demo_password: true,
        orgs: [],
        created_at: now(),
        updated_at: now(),
      },
      {
        id: "mock-guest-bob",
        name: "Bob Guest",
        email: "bob.guest@example.com",
        phone: null,
        type: "faculty",
        conference_role: null,
        affiliation: "IIT Madras",
        state: "active",
        is_general_admin: false,
        is_platform_administrator: false,
        demo_password: true,
        orgs: [],
        created_at: now(),
        updated_at: now(),
      },
      {
        id: "mock-guest-cara",
        name: "Cara Guest",
        email: "cara.guest@example.com",
        phone: null,
        type: "industry",
        conference_role: "KEYNOTE_SPEAKER",
        affiliation: "ACM India",
        state: "active",
        is_general_admin: false,
        is_platform_administrator: false,
        demo_password: true,
        orgs: [],
        created_at: now(),
        updated_at: now(),
      },
    ];
    sessionStorage.setItem(MOCK_KEY, JSON.stringify(seed));
    return seed;
  },
  save(users: StaffUser[]) {
    sessionStorage.setItem(MOCK_KEY, JSON.stringify(users));
  },
  async list(q?: string, orgId?: string) {
    await wait();
    let users = this.load();
    if (orgId) users = users.filter((u) => u.orgs.some((o) => o.org_id === orgId));
    if (q?.trim()) {
      const needle = q.trim().toLowerCase();
      users = users.filter(
        (u) =>
          u.name.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle),
      );
    }
    return users.toSorted((a, b) => a.name.localeCompare(b.name));
  },
  async get(id: string) {
    await wait();
    const found = this.load().find((u) => u.id === id);
    if (!found) throw new ApiError({ failure: "not-found", status: 404 });
    return found;
  },
  async create(draft: StaffCreateDraft): Promise<StaffSaveResult> {
    await wait();
    const users = this.load();
    const email = draft.email.trim().toLowerCase();
    if (users.some((u) => u.email === email)) {
      throw new ApiError({
        failure: "conflict",
        status: 409,
        serverMessage: "A staff member with this email already exists.",
      });
    }
    const demoPassword = !!draft.demoPassword;
    const user: StaffUser = {
      id: crypto.randomUUID(),
      name: draft.name.trim(),
      email,
      phone: draft.phone?.trim() || null,
      type: draft.type ?? "other",
      conference_role: draft.conferenceRole ?? null,
      affiliation: draft.affiliation?.trim() || null,
      state: "active",
      is_general_admin: !!draft.isGeneralAdmin,
      is_platform_administrator: false,
      demo_password: demoPassword,
      orgs: draft.memberships.map((m) => ({
        org_id: m.orgId,
        org_slug: m.orgSlug as OrgSlug,
        role: m.role,
      })),
      created_at: now(),
      updated_at: now(),
    };
    this.save([...users, user]);
    return {
      user,
      provisionalPassword: demoPassword ? "acmamrita" : "mock-staff-pass",
    };
  },
  async update(id: string, draft: StaffUpdateDraft) {
    await wait();
    const users = this.load();
    const index = users.findIndex((u) => u.id === id);
    if (index < 0) throw new ApiError({ failure: "not-found", status: 404 });
    const next: StaffUser = {
      ...users[index]!,
      name: draft.name.trim(),
      phone: draft.phone?.trim() || null,
      type: draft.type ?? users[index]!.type,
      conference_role:
        draft.conferenceRole !== undefined
          ? (draft.conferenceRole ?? null)
          : users[index]!.conference_role,
      affiliation:
        draft.affiliation !== undefined
          ? draft.affiliation?.trim() || null
          : users[index]!.affiliation,
      orgs: draft.memberships.map((m) => ({
        org_id: m.orgId,
        org_slug: m.orgSlug as OrgSlug,
        role: m.role,
      })),
      updated_at: now(),
    };
    users[index] = next;
    this.save(users);
    return next;
  },
  async delete(id: string) {
    await wait();
    const users = this.load();
    const next = users.filter((u) => u.id !== id);
    if (next.length === users.length) {
      throw new ApiError({ failure: "not-found", status: 404 });
    }
    this.save(next);
  },
};

function wait(ms = 180) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
