import { slugForOrgId } from "@/lib/access";
import { deskName } from "@/lib/staff/sections";

export type ActionFact = {
  label: string;
  value: string;
  missing?: boolean;
};

/** Venue form keeps PR and Design apart. Other desks use the studio desk name. */
const VENUE_LABEL: Record<string, string> = {
  hall: "Hall",
  food: "Food",
  pr: "PR",
  design: "Design",
  sponsor: "Sponsor",
};

const FIELD_LABEL: Record<string, string> = {
  org_id: "Owned by",
  vertical_org_id: "Desk",
  name: "Name",
  title: "Title",
  description: "Description",
  details: "Details",
  message: "Message",
  note: "Note",
  reason: "Reason",
  is_hidden: "Visibility",
  amount_cents: "Amount",
  email: "Email",
  phone: "Phone",
  venue_id: "Venue",
  event_id: "Event",
  user_id: "Person",
  target_type: "On",
  poster_type: "Type",
  audience_type: "For",
  category: "Category",
  guest_email: "Guest",
  audience: "Who hears it",
  due_at: "Due",
  start_at: "Starts",
  end_at: "Ends",
  status: "Status",
};

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Rows a person can approve. Org ids become desk names. Raw ids stay out of this list. */
export function humanActionFacts(
  toolName: string,
  body: unknown,
  query?: Record<string, unknown> | null,
): ActionFact[] {
  const fields = {
    ...(isRecord(query) ? query : {}),
    ...(isRecord(body) ? body : {}),
  };
  const rows: ActionFact[] = [];
  const seen = new Set<string>();
  for (const key of Object.keys(fields)) {
    const fact = factFor(toolName, key, fields[key]);
    if (!fact || seen.has(fact.label)) continue;
    seen.add(fact.label);
    rows.push(fact);
  }
  return withDeskDefaults(toolName, rows);
}

function withDeskDefaults(toolName: string, rows: ActionFact[]): ActionFact[] {
  const next = [...rows];
  if (toolName === "create_venue") {
    if (!next.some((row) => row.label === "Description")) {
      next.push({ label: "Description", value: "No description", missing: true });
    }
    if (!next.some((row) => row.label === "Visibility")) {
      next.push({ label: "Visibility", value: "Visible on the Hub" });
    }
  }
  if (toolName === "create_procurement") {
    if (!next.some((row) => row.label === "Amount")) {
      next.push({ label: "Amount", value: "Decide later", missing: true });
    }
    if (!next.some((row) => row.label === "Purpose")) {
      next.push({ label: "Purpose", value: "No purpose yet", missing: true });
    }
  }
  return orderFacts(next);
}

const ORDER = [
  "Name",
  "Title",
  "Owned by",
  "Desk",
  "Description",
  "Purpose",
  "Details",
  "Visibility",
  "Amount",
  "Message",
  "Note",
  "Reason",
];

function fieldLabel(toolName: string, key: string): string {
  if (toolName.includes("procurement") && key === "description") return "Purpose";
  return FIELD_LABEL[key] ?? sentenceKey(key);
}

function orderFacts(rows: ActionFact[]): ActionFact[] {
  return rows.toSorted((a, b) => {
    const ai = ORDER.indexOf(a.label);
    const bi = ORDER.indexOf(b.label);
    return (ai === -1 ? ORDER.length : ai) - (bi === -1 ? ORDER.length : bi);
  });
}

function factFor(toolName: string, key: string, value: unknown): ActionFact | null {
  const label = fieldLabel(toolName, key);
  if (value == null || value === "") {
    if (key === "description" || key === "details") {
      return {
        label,
        value: label === "Purpose" ? "No purpose yet" : "No description",
        missing: true,
      };
    }
    return null;
  }
  if ((key === "org_id" || key === "vertical_org_id" || key.endsWith("_org_id")) && typeof value === "string") {
    const name = orgName(value, key);
    return name ? { label, value: name } : null;
  }
  if (key === "is_hidden" && typeof value === "boolean") {
    return { label, value: value ? "Hidden from desk members" : "Visible on the Hub" };
  }
  if (key.endsWith("_cents") && typeof value === "number") {
    const money = rupees.format(value / 100);
    return {
      label: key === "amount_cents" ? "Amount" : sentenceKey(key.replace(/_cents$/, "")),
      value: money,
    };
  }
  if (typeof value === "string") {
    if (UUID.test(value)) {
      const org = orgName(value, key);
      return org ? { label, value: org } : null;
    }
    return { label, value: ENUM_KEYS.has(key) ? plainToken(value) : value };
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return { label, value: String(value) };
  }
  return null;
}

function orgName(id: string, key: string): string | null {
  const slug = slugForOrgId(id);
  if (!slug) return null;
  if (key === "vertical_org_id") return deskName(slug);
  return VENUE_LABEL[slug] ?? deskName(slug);
}

const ENUM_KEYS = new Set([
  "target_type",
  "status",
  "poster_type",
  "audience_type",
  "category",
  "severity",
  "kind",
  "leg",
  "intent",
  "audience",
  "type",
  "org_role",
]);

function plainToken(value: string): string {
  if (!/^[A-Za-z0-9_]+$/.test(value)) return value;
  if (value !== value.toUpperCase() && value !== value.toLowerCase()) return value;
  return value
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function sentenceKey(key: string): string {
  const words = key.replace(/_cents$/, "").split("_").filter(Boolean);
  if (words.length === 0) return key;
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
