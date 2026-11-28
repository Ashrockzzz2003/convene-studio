import { receiptsForEmail, taken } from "@/lib/users/money";
import type { Registration, RevenueReceipt } from "@/lib/users/types";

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
