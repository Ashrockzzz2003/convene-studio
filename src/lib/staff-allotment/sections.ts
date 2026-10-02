import type { Tone } from "@/components/desk/kit";
import { formatDateTime } from "@/lib/format";
import type { StaffUser } from "@/lib/staff/types";
import type { AllotmentStatus, StaffAllotment } from "@/lib/staff-allotment/types";
import {
  isStatusTargetType,
  type StatusTargetType,
} from "@/lib/status/types";

/** Linked desk entity for status updates — null when the API doesn't support that target. */
export function linkedStatusTarget(
  allotment: StaffAllotment,
): { type: StatusTargetType; id: string; orgId: string } | null {
  if (!isStatusTargetType(allotment.target_type)) return null;
  return {
    type: allotment.target_type,
    id: allotment.target_id,
    orgId: allotment.org_id,
  };
}

export function statusLabel(status: string): string {
  switch (status.toLowerCase()) {
    case "upcoming":
      return "Upcoming";
    case "active":
      return "Active";
    case "done":
      return "Done";
    case "cancelled":
      return "Cancelled";
    default:
      return status;
  }
}

export function allotmentTone(status: string): Tone {
  switch (status.toLowerCase()) {
    case "active":
      return "attention";
    case "done":
      return "success";
    case "cancelled":
      return "muted";
    case "upcoming":
    default:
      return "info";
  }
}

export function targetLabel(targetType: string): string {
  switch (targetType) {
    case "venue":
      return "Venue";
    case "event":
      return "Event";
    case "poster":
      return "Poster";
    case "transport_request":
      return "Transport";
    case "accommodation_pool":
      return "Stay pool";
    case "accommodation_room":
      return "Stay room";
    default:
      return targetType;
  }
}

/** Compact schedule window for lists. */
export function allotmentWindowLabel(
  startAt?: string | null,
  endAt?: string | null,
): string | null {
  if (!startAt && !endAt) return null;
  if (startAt && endAt) return `${formatDateTime(startAt)} → ${formatDateTime(endAt)}`;
  if (startAt) return `From ${formatDateTime(startAt)}`;
  return `Until ${formatDateTime(endAt!)}`;
}

export function matchesAllotment(
  item: StaffAllotment,
  query: string,
  peopleByMemberId: Map<string, StaffUser>,
): boolean {
  if (!query.trim()) return true;
  const q = query.trim().toLowerCase();
  const person = peopleByMemberId.get(item.org_member_id);
  return [
    item.title,
    item.description,
    item.status,
    item.target_type,
    person?.name,
    person?.email,
  ]
    .filter(Boolean)
    .some((v) => v!.toLowerCase().includes(q));
}

export function matchesPersonOrAllotments(
  person: StaffUser,
  allotments: StaffAllotment[],
  query: string,
): boolean {
  if (!query.trim()) return true;
  const q = query.trim().toLowerCase();
  if (
    [person.name, person.email, person.phone]
      .filter(Boolean)
      .some((v) => v!.toLowerCase().includes(q))
  ) {
    return true;
  }
  return allotments.some((item) =>
    [item.title, item.description, item.status]
      .filter(Boolean)
      .some((v) => v!.toLowerCase().includes(q)),
  );
}

export function personForAllotment(
  item: StaffAllotment,
  peopleByMemberId: Map<string, StaffUser>,
): StaffUser | undefined {
  return peopleByMemberId.get(item.org_member_id);
}

/** Map org_member_id → staff user using membership member_id when present. */
export function indexPeopleByMemberId(people: StaffUser[]): Map<string, StaffUser> {
  const map = new Map<string, StaffUser>();
  for (const person of people) {
    for (const org of person.orgs) {
      if (org.member_id) map.set(org.member_id, person);
    }
  }
  return map;
}

export function allotmentsForPerson(
  items: StaffAllotment[],
  person: StaffUser,
): StaffAllotment[] {
  const memberIds = new Set(
    person.orgs.map((o) => o.member_id).filter((id): id is string => !!id),
  );
  if (memberIds.size === 0) return [];
  return items.filter((item) => memberIds.has(item.org_member_id));
}

export function groupAllotmentsByStatus(items: StaffAllotment[]) {
  const order: AllotmentStatus[] = ["active", "upcoming", "done", "cancelled"];
  const by = new Map<string, StaffAllotment[]>();
  for (const item of items) {
    const key = item.status.toLowerCase();
    const list = by.get(key) ?? [];
    list.push(item);
    by.set(key, list);
  }
  const known = order
    .filter((status) => (by.get(status)?.length ?? 0) > 0)
    .map((status) => ({ status, items: by.get(status)! }));
  const extras = [...by.keys()]
    .filter((status) => !order.includes(status as AllotmentStatus))
    .map((status) => ({ status, items: by.get(status)! }));
  return [...known, ...extras];
}

export type PersonAllotmentGroup = {
  person: StaffUser;
  allotments: StaffAllotment[];
  activeCount: number;
  upcomingCount: number;
};

function statusRank(status: string): number {
  switch (status.toLowerCase()) {
    case "active":
      return 0;
    case "upcoming":
      return 1;
    case "done":
      return 2;
    case "cancelled":
      return 3;
    default:
      return 4;
  }
}

function sortAllotments(items: StaffAllotment[]): StaffAllotment[] {
  return [...items].sort((a, b) => {
    const rank = statusRank(a.status) - statusRank(b.status);
    if (rank !== 0) return rank;
    const aStart = a.start_at ? new Date(a.start_at).getTime() : Number.POSITIVE_INFINITY;
    const bStart = b.start_at ? new Date(b.start_at).getTime() : Number.POSITIVE_INFINITY;
    if (aStart !== bStart) return aStart - bStart;
    return a.title.localeCompare(b.title);
  });
}

/**
 * Desk people with their allotments nested. People with live work float up;
 * unassigned desk members stay visible at the bottom when includeUnassigned.
 */
export function groupPeopleWithAllotments(
  people: StaffUser[],
  allotments: StaffAllotment[],
  orgId: string | undefined,
  options: { includeUnassigned?: boolean; query?: string } = {},
): {
  withWork: PersonAllotmentGroup[];
  unassigned: PersonAllotmentGroup[];
  orphans: StaffAllotment[];
} {
  const includeUnassigned = options.includeUnassigned ?? true;
  const query = options.query ?? "";
  const deskPeople = orgId
    ? people.filter((p) => p.orgs.some((o) => o.org_id === orgId))
    : people;
  const byMember = indexPeopleByMemberId(deskPeople);

  const byPersonId = new Map<string, StaffAllotment[]>();
  const orphans: StaffAllotment[] = [];

  for (const item of allotments) {
    const person = byMember.get(item.org_member_id);
    if (!person) {
      orphans.push(item);
      continue;
    }
    const list = byPersonId.get(person.id) ?? [];
    list.push(item);
    byPersonId.set(person.id, list);
  }

  const withWork: PersonAllotmentGroup[] = [];
  const unassigned: PersonAllotmentGroup[] = [];

  for (const person of deskPeople) {
    const theirs = sortAllotments(byPersonId.get(person.id) ?? []);
    if (!matchesPersonOrAllotments(person, theirs, query)) continue;
    const group: PersonAllotmentGroup = {
      person,
      allotments: theirs,
      activeCount: theirs.filter((i) => i.status.toLowerCase() === "active").length,
      upcomingCount: theirs.filter((i) => i.status.toLowerCase() === "upcoming").length,
    };
    if (theirs.length > 0) withWork.push(group);
    else if (includeUnassigned) unassigned.push(group);
  }

  withWork.sort((a, b) => {
    if (b.activeCount !== a.activeCount) return b.activeCount - a.activeCount;
    if (b.upcomingCount !== a.upcomingCount) return b.upcomingCount - a.upcomingCount;
    return (a.person.name || a.person.email).localeCompare(b.person.name || b.person.email);
  });
  unassigned.sort((a, b) =>
    (a.person.name || a.person.email).localeCompare(b.person.name || b.person.email),
  );

  const orphanFiltered = orphans.filter((item) => matchesAllotment(item, query, byMember));

  return { withWork, unassigned, orphans: sortAllotments(orphanFiltered) };
}

export function deskStats(items: StaffAllotment[], peopleOnDesk = 0) {
  const active = items.filter((i) => i.status.toLowerCase() === "active").length;
  const upcoming = items.filter((i) => i.status.toLowerCase() === "upcoming").length;
  return { total: items.length, active, upcoming, peopleOnDesk };
}
