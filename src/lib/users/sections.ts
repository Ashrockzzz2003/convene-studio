import { receiptsForEmail, taken } from "@/lib/users/money";
import type { Mentee, Registration, RevenueReceipt } from "@/lib/users/types";

export type ZeroFeeBucket = "organizer" | "keynote" | "sponsor";

export type DoneSplit = {
  org: number;
  keynote: number;
  sponsor: number;
  others: number;
};

export type PaidZeroFeeFlag = {
  person: Registration;
  bucket: ZeroFeeBucket;
  amount: number;
  purposes: string[];
};

export function categoryList(value?: string | string[]): string[] {
  if (!value) return [];
  return (Array.isArray(value) ? value : [value]).map((item) => item.trim()).filter(Boolean);
}

export function toggleCategory(selected: string[], name: string): string[] | undefined {
  const next = new Set(selected);
  if (next.has(name)) next.delete(name);
  else next.add(name);
  return next.size ? [...next] : undefined;
}

export function inSelectedCategories(category: string, selected: string[]): boolean {
  if (selected.length === 0) return true;
  return selected.includes(category || "Unknown");
}

export function zeroFeeCategoryBucket(category: string): ZeroFeeBucket | null {
  const normalized = category.trim().toLowerCase();
  if (!normalized) return null;
  if (/organi[sz]er/.test(normalized)) return "organizer";
  if (/keynote/.test(normalized)) return "keynote";
  if (/sponsor/.test(normalized)) return "sponsor";
  return null;
}

export function isZeroFeeCategory(category: string): boolean {
  return zeroFeeCategoryBucket(category) !== null;
}

export function isOrgTeamCategory(category: string) {
  return zeroFeeCategoryBucket(category) === "organizer";
}

export function doneCategorySplit(people: { category: string }[]): DoneSplit {
  let org = 0;
  let keynote = 0;
  let sponsor = 0;
  let others = 0;
  for (const person of people) {
    switch (zeroFeeCategoryBucket(person.category)) {
      case "organizer":
        org += 1;
        break;
      case "keynote":
        keynote += 1;
        break;
      case "sponsor":
        sponsor += 1;
        break;
      default:
        others += 1;
        break;
    }
  }
  return { org, keynote, sponsor, others };
}

export function formatDoneSplit(split: DoneSplit, includeZeroBuckets = true): string {
  const parts: string[] = [];
  if (includeZeroBuckets || split.org > 0) parts.push(`${split.org} org`);
  if (includeZeroBuckets || split.keynote > 0) parts.push(`${split.keynote} keynote`);
  if (includeZeroBuckets || split.sponsor > 0) parts.push(`${split.sponsor} sponsor`);
  if (includeZeroBuckets || split.others > 0) parts.push(`${split.others} others`);
  return parts.join(" + ");
}

export function findPaidZeroFeeRegistrations(
  people: Registration[],
  receipts: RevenueReceipt[],
  withGst: boolean,
): PaidZeroFeeFlag[] {
  const flags: PaidZeroFeeFlag[] = [];
  for (const person of people) {
    const bucket = zeroFeeCategoryBucket(person.category);
    if (!bucket) continue;
    const matched = receiptsForEmail(receipts, person.email).filter(
      (receipt) => receipt.amount > 0 || receipt.amount_with_gst > 0,
    );
    if (matched.length === 0) continue;
    const amount = matched.reduce((sum, receipt) => sum + taken(receipt, withGst), 0);
    if (amount <= 0) continue;
    const purposes = [...new Set(matched.map((receipt) => receipt.purpose.trim() || "other"))];
    flags.push({ person, bucket, amount, purposes });
  }
  return flags.toSorted(
    (a, b) =>
      b.amount - a.amount ||
      a.person.name.localeCompare(b.person.name, undefined, { sensitivity: "base" }),
  );
}

export function hasStay(person: {
  stay?: unknown;
  complimentary_stay?: { check_in_at?: string | null; check_out_at?: string | null } | null;
}) {
  if (person.stay) return true;
  const dates = person.complimentary_stay;
  return Boolean(dates?.check_in_at && dates?.check_out_at);
}

export const GROUP_FILTER_ANY = "grouped";
export const GROUP_FILTER_COORDINATORS = "coordinators";
export const GROUP_FILTER_INDIVIDUAL = "individual";

export type GroupRegistrationOption = {
  id: string;
  coordinatorName: string;
  coordinatorEmail: string;
  affiliation: string;
  memberCount: number;
};

/** Group roster members by `group.id`, placing the coordinator first. */
export function groupMembersById(people: Registration[]): Map<string, Registration[]> {
  const byId = new Map<string, Registration[]>();
  for (const person of people) {
    const id = person.group?.id?.trim();
    if (!id) continue;
    const list = byId.get(id) ?? [];
    list.push(person);
    byId.set(id, list);
  }
  for (const [id, list] of byId) {
    byId.set(
      id,
      list.toSorted((a, b) => {
        const aLead = a.group?.is_coordinator ? 0 : 1;
        const bLead = b.group?.is_coordinator ? 0 : 1;
        if (aLead !== bLead) return aLead - bLead;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      }),
    );
  }
  return byId;
}

export function isSpecialGroupFilter(value?: string): boolean {
  return (
    value === GROUP_FILTER_ANY ||
    value === GROUP_FILTER_COORDINATORS ||
    value === GROUP_FILTER_INDIVIDUAL
  );
}

/** Client-side roster search (Registrations desk). All tokens must match some field on the row. */
export function matchesRegistrationSearch(
  person: Registration,
  query: string,
): boolean {
  const raw = query.trim();
  if (!raw) return true;
  const tokens = raw
    .toLowerCase()
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!tokens.length) return true;

  const bits: string[] = [
    person.name,
    person.email,
    person.phone ?? "",
    person.category,
    person.affiliation,
    ...(person.registration_transaction_ids ?? []),
    ...(person.papers ?? []).flatMap((paper) => [paper.paper_id, paper.title]),
    person.group?.coordinator_name ?? "",
    person.group?.coordinator_email ?? "",
    person.group?.institution ?? "",
    person.mentee ? "mentee" : "",
  ];
  const hay = bits.join(" ").toLowerCase();
  return tokens.every((token) => hay.includes(token));
}

export function matchesMenteeSearch(person: Mentee, query: string): boolean {
  const raw = query.trim();
  if (!raw) return true;
  const tokens = raw
    .toLowerCase()
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!tokens.length) return true;
  const hay = [
    person.name,
    person.email,
    person.whatsapp,
    person.affiliation,
    person.role,
    person.goal,
    person.city ?? "",
    person.state ?? "",
    person.country ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return tokens.every((token) => hay.includes(token));
}

export function matchesGroupFilter(
  person: Pick<Registration, "group">,
  filter?: string,
): boolean {
  const value = filter?.trim();
  if (!value) return true;
  const groupId = person.group?.id?.trim();
  if (value === GROUP_FILTER_ANY) return Boolean(groupId);
  if (value === GROUP_FILTER_COORDINATORS) return Boolean(groupId && person.group?.is_coordinator);
  if (value === GROUP_FILTER_INDIVIDUAL) return !groupId;
  return groupId === value;
}

/** Distinct group registrations for the filter dropdown, with coordinator name and affiliation. */
export function groupRegistrationOptions(
  byId: Map<string, Registration[]>,
  selectedGroupId?: string,
): GroupRegistrationOption[] {
  const options: GroupRegistrationOption[] = [];
  for (const [id, members] of byId) {
    const sample = members[0]?.group;
    if (!sample) continue;
    const coordinatorEmail = sample.coordinator_email.trim();
    const coordinator =
      members.find((member) => member.group?.is_coordinator) ??
      (coordinatorEmail
        ? members.find(
            (member) =>
              member.email.trim().toLowerCase() === coordinatorEmail.toLowerCase(),
          )
        : undefined);
    const coordinatorName =
      sample.coordinator_name.trim() || coordinator?.name.trim() || coordinatorEmail || id.slice(0, 8);
    const affiliation =
      coordinator?.affiliation.trim() ||
      sample.institution.trim() ||
      members.find((member) => member.affiliation.trim())?.affiliation.trim() ||
      "";
    options.push({
      id,
      coordinatorName,
      coordinatorEmail: coordinatorEmail || coordinator?.email.trim() || "",
      affiliation,
      memberCount: members.length,
    });
  }
  const selected = selectedGroupId?.trim();
  if (selected && !isSpecialGroupFilter(selected) && !byId.has(selected)) {
    options.push({
      id: selected,
      coordinatorName: selected.slice(0, 8),
      coordinatorEmail: "",
      affiliation: "",
      memberCount: 0,
    });
  }
  return options.toSorted(
    (a, b) =>
      a.coordinatorName.localeCompare(b.coordinatorName, undefined, { sensitivity: "base" }) ||
      a.affiliation.localeCompare(b.affiliation, undefined, { sensitivity: "base" }) ||
      a.id.localeCompare(b.id),
  );
}
