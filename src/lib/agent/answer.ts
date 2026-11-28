export type AnswerPerson = {
  name: string;
  email: string;
  phone?: string | null;
  category: string;
  status: "pending" | "done";
};

export type AnswerPart =
  | { kind: "text"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "em"; parts: AnswerPart[] }
  | { kind: "code"; text: string }
  | { kind: "fence"; lang: string; text: string }
  | { kind: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; parts: AnswerPart[] }
  | { kind: "item"; marker: string; parts: AnswerPart[] }
  | { kind: "money"; text: string }
  | { kind: "person"; person: AnswerPerson; label: string; href?: string }
  | { kind: "link"; text: string; href: string }
  | { kind: "external"; text: string; href: string }
  | { kind: "image"; alt: string; src: string };

const MONEY = /₹\s?[\d,]+(?:\.\d+)?/;
const BOLD = /\*\*([^*]+)\*\*/;
const COUNT = /\d[\d,]*(?=\s+(?:registrations|people|registrants|pending|done|payouts|spends|bills)\b)/i;
const MARKDOWN = /(!?)\[([^\]\n]{1,180})\]\(([^)\n]{1,2000})\)/;
const RECORD_ID = /^[A-Za-z0-9_-]{1,80}$/;

const APPROVAL_ID = /(?:^|[\s("'])\/ai-actions\/([A-Za-z0-9_-]{1,80})(?=$|[\s)"'.,;:])/g;

/** Ids of AI actions named in an answer, in first-seen order. */
export function approvalActionIds(text: string): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  const add = (id: string | undefined) => {
    if (!id || !RECORD_ID.test(id) || seen.has(id)) return;
    seen.add(id);
    ids.push(id);
  };
  collectApprovalIds(segmentAnswer(text, []), add);
  APPROVAL_ID.lastIndex = 0;
  for (const match of text.matchAll(APPROVAL_ID)) add(match[1]);
  return ids;
}

function collectApprovalIds(parts: AnswerPart[], add: (id: string | undefined) => void) {
  for (const part of parts) {
    if (part.kind === "link") add(/^\/ai-actions\/([^/]+)$/.exec(part.href)?.[1]);
    else if (part.kind === "em" || part.kind === "heading" || part.kind === "item") collectApprovalIds(part.parts, add);
  }
}

/** Split an answer into text, bold metrics, rupee amounts, and known registrants. */
export function segmentAnswer(text: string, people: AnswerPerson[]): AnswerPart[] {
  const names = [...people]
    .filter((person) => person.name.trim().length >= 3)
    .toSorted((a, b) => b.name.length - a.name.length);
  return mergeText(scan(text, names));
}

export function fallbackFollowups(text: string, activity: { label: string }[]): string[] {
  const chips: string[] = [];
  if (/pending/i.test(text)) chips.push("Draft a reminder for the pending registrants");
  const money = text.match(MONEY);
  if (money) chips.push(`Break down the ${money[0].replace(/\s/g, "")} pool`);
  const labels = activity.map((item) => item.label).join("\n");
  if (chips.length < 2 && /registration/i.test(labels)) chips.push("Who still has not finished registration?");
  if (chips.length < 2 && /procurement|revenue|pool/i.test(labels)) {
    chips.push("What is still waiting to be dispatched?");
  }
  return chips.slice(0, 2);
}

/** Hide a fence that is still streaming in. */
export function hideOpenFence(text: string) {
  return text.replace(/```(?:a2ui|followups)[\s\S]*$/i, "").trimEnd();
}

function scan(text: string, people: AnswerPerson[]): AnswerPart[] {
  const parts: AnswerPart[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const hit = earliest(text, cursor, people);
    if (!hit) {
      parts.push({ kind: "text", text: text.slice(cursor) });
      break;
    }
    if (hit.index > cursor) parts.push({ kind: "text", text: text.slice(cursor, hit.index) });
    if (hit.kind === "bold") parts.push(...scan(hit.inner, people).map(emphasize));
    else parts.push(hit.part);
    cursor = hit.index + hit.length;
  }
  return parts;
}

function earliest(text: string, from: number, people: AnswerPerson[]): Earliest | null {
  const slice = text.slice(from);
  const hits: Earliest[] = [];
  const fence = matchFence(text, from);
  if (fence) hits.push(fence);
  const code = matchInlineCode(text, from);
  if (code) hits.push(code);
  const line = matchLine(text, from, people);
  if (line) hits.push(line);
  const markdown = MARKDOWN.exec(slice);
  if (markdown?.index != null) {
    hits.push({
      kind: "part",
      part: markdownPart(markdown[1] === "!", markdown[2] ?? "", markdown[3] ?? "", people),
      index: from + markdown.index,
      length: markdown[0].length,
    });
  }
  const emphasis = matchEmphasis(text, from, people);
  if (emphasis) hits.push(emphasis);
  const bold = BOLD.exec(slice);
  if (bold?.index != null) {
    hits.push({ kind: "bold", inner: bold[1] ?? "", index: from + bold.index, length: bold[0].length });
  }
  const money = MONEY.exec(slice);
  if (money?.index != null) {
    hits.push({
      kind: "part",
      part: { kind: "money", text: money[0].replace(/\s/g, "") },
      index: from + money.index,
      length: money[0].length,
    });
  }
  const count = COUNT.exec(slice);
  if (count?.index != null) {
    hits.push({
      kind: "part",
      part: { kind: "strong", text: count[0] },
      index: from + count.index,
      length: count[0].length,
    });
  }
  for (const person of people) {
    const found = findName(slice, person.name);
    if (!found) continue;
    hits.push({
      kind: "part",
      part: { kind: "person", person, label: titleCaseShouting(person.name) },
      index: from + found.index,
      length: found.length,
    });
  }
  return hits.toSorted((a, b) => a.index - b.index || b.length - a.length)[0] ?? null;
}

type Earliest = {
  index: number;
  length: number;
} & ({ kind: "bold"; inner: string } | { kind: "part"; part: AnswerPart });

function matchPerson(label: string, people: AnswerPerson[]) {
  const needle = label.trim().toLocaleLowerCase();
  if (needle.length < 3) return null;
  return people.find((person) => person.name.trim().toLocaleLowerCase() === needle) ?? null;
}

function findName(text: string, name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").exec(text);
  if (!match || match.index == null) return null;
  return { index: match.index, length: match[0].length };
}

function matchFence(text: string, from: number): Earliest | null {
  let search = from;
  while (search < text.length) {
    const start = text.indexOf("```", search);
    if (start < 0) return null;
    const atLine = start === 0 || text[start - 1] === "\n";
    if (!atLine) {
      search = start + 1;
      continue;
    }
    let ticks = 0;
    while (text[start + ticks] === "`") ticks += 1;
    const after = start + ticks;
    const lineEnd = text.indexOf("\n", after);
    const info = (lineEnd === -1 ? text.slice(after) : text.slice(after, lineEnd)).trim();
    if (lineEnd === -1) {
      return { kind: "part", part: { kind: "fence", lang: fenceLang(info), text: "" }, index: start, length: text.length - start };
    }
    const contentStart = lineEnd + 1;
    const closing = new RegExp(`(?:^|\\n)(\`{${ticks},})[ \\t]*(?=\\n|$)`).exec(text.slice(contentStart));
    if (!closing || closing.index == null) {
      return {
        kind: "part",
        part: { kind: "fence", lang: fenceLang(info), text: text.slice(contentStart).replace(/\n$/, "") },
        index: start,
        length: text.length - start,
      };
    }
    const end = contentStart + closing.index + closing[0].length;
    const trailing = text[end] === "\n" ? 1 : 0;
    return {
      kind: "part",
      part: { kind: "fence", lang: fenceLang(info), text: text.slice(contentStart, contentStart + closing.index).replace(/\n$/, "") },
      index: start,
      length: end + trailing - start,
    };
  }
  return null;
}

function fenceLang(info: string) {
  const token = info.split(/\s+/)[0] ?? "";
  return /^[A-Za-z0-9_+#.-]{1,24}$/.test(token) ? token : "";
}

function matchInlineCode(text: string, from: number): Earliest | null {
  const slice = text.slice(from);
  let cursor = 0;
  while (cursor < slice.length) {
    const start = slice.indexOf("`", cursor);
    if (start < 0) return null;
    const absolute = from + start;
    let ticks = 0;
    while (slice[start + ticks] === "`") ticks += 1;
    const atLine = absolute === 0 || text[absolute - 1] === "\n";
    if (ticks >= 3 && atLine) {
      cursor = start + ticks;
      continue;
    }
    const contentStart = start + ticks;
    const end = slice.indexOf("`".repeat(ticks), contentStart);
    const raw = end < 0 ? "" : slice.slice(contentStart, end);
    if (end < 0 || !raw || raw.includes("\n")) {
      cursor = start + 1;
      continue;
    }
    return { kind: "part", part: { kind: "code", text: raw }, index: absolute, length: end + ticks - start };
  }
  return null;
}

function matchEmphasis(text: string, from: number, people: AnswerPerson[]): Earliest | null {
  const slice = text.slice(from);
  const regex = /\*([^*\n]+)\*/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(slice))) {
    const index = match.index;
    const before = index === 0 ? text[from - 1] ?? "" : slice[index - 1] ?? "";
    const after = slice[index + match[0].length] ?? "";
    if (before === "*" || after === "*") continue;
    if (before && !/[\s([{"']/.test(before)) continue;
    if (after && !/[\s).,;:!?'"]/.test(after)) continue;
    const inner = match[1] ?? "";
    if (!inner.trim() || inner.startsWith(" ") || inner.endsWith(" ")) continue;
    return {
      kind: "part",
      part: { kind: "em", parts: scan(inner, people) },
      index: from + index,
      length: match[0].length,
    };
  }
  return null;
}

function matchLine(text: string, from: number, people: AnswerPerson[]): Earliest | null {
  let line = from;
  if (line > 0 && text[line - 1] !== "\n") {
    const next = text.indexOf("\n", line);
    if (next === -1) return null;
    line = next + 1;
  }
  while (line < text.length) {
    const rest = text.slice(line);
    const heading = /^(#{1,6})[ \t]+(\S[^\n]*)/.exec(rest);
    if (heading?.[1] && heading[2]) {
      const level = heading[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      const newline = text[line + heading[0].length] === "\n" ? 1 : 0;
      return {
        kind: "part",
        part: { kind: "heading", level, parts: scan(heading[2], people) },
        index: line,
        length: heading[0].length + newline,
      };
    }
    const item = /^((?:\d{1,3}[.)])|[-*+])[ \t]+(\S[^\n]*)/.exec(rest);
    if (item?.[1] && item[2]) {
      const newline = text[line + item[0].length] === "\n" ? 1 : 0;
      return {
        kind: "part",
        part: { kind: "item", marker: item[1], parts: scan(item[2], people) },
        index: line,
        length: item[0].length + newline,
      };
    }
    const next = rest.indexOf("\n");
    if (next === -1) return null;
    line += next + 1;
  }
  return null;
}

function emphasize(part: AnswerPart): AnswerPart {
  if (part.kind === "text") return { kind: "strong", text: part.text };
  if (part.kind === "em" || part.kind === "heading" || part.kind === "item") {
    return { ...part, parts: part.parts.map(emphasize) };
  }
  return part;
}

function mergeText(parts: AnswerPart[]): AnswerPart[] {
  const merged: AnswerPart[] = [];
  for (const part of parts) {
    const previous = merged.at(-1);
    if (part.kind === "text" && previous?.kind === "text") previous.text += part.text;
    else if (part.kind === "strong" && previous?.kind === "strong") previous.text += part.text;
    else if (part.kind === "text" && part.text) merged.push(part);
    else if (part.kind !== "text") merged.push(part);
  }
  return merged;
}

function markdownPart(image: boolean, label: string, rawHref: string, people: AnswerPerson[]): AnswerPart {
  if (image) {
    const src = acceptedRemoteHref(rawHref);
    return src ? { kind: "image", alt: label, src } : { kind: "text", text: label };
  }
  const app = acceptedAppHref(rawHref);
  const person = matchPerson(label, people);
  if (app && person) return { kind: "person", person, label: titleCaseShouting(label), href: app };
  if (app) return { kind: "link", text: titleCaseShouting(label), href: app };
  const external = acceptedRemoteHref(rawHref);
  if (external) return { kind: "external", text: label, href: external };
  return { kind: "text", text: label };
}

/** Keep a same-app record path. Anything else is not a Convene page. */
export function acceptedAppHref(raw: string) {
  const normalized = normalizeAppApprovalUrl(raw) ?? raw;
  if (!normalized.startsWith("/") || normalized.startsWith("//") || normalized.includes("\\")) return null;
  let url: URL;
  try {
    url = new URL(normalized, "https://convene.local");
  } catch {
    return null;
  }
  if (url.origin !== "https://convene.local" || url.username || url.hash) return null;
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const parts = path.split("/").filter(Boolean);
  if (path === "/users") {
    const keys = [...url.searchParams.keys()];
    if (keys.some((key) => key !== "q")) return null;
    const q = url.searchParams.get("q");
    return q ? `/users?q=${encodeURIComponent(q)}` : "/users";
  }
  if (url.search) return null;
  if (
    path === "/finance" ||
    path === "/stay" ||
    path === "/hub" ||
    path === "/pr" ||
    path === "/staff" ||
    path === "/ai-actions"
  ) {
    return path;
  }
  if (parts[0] === "ai-actions" && parts.length === 2 && isRecordId(parts[1])) return path;
  if (parts[0] === "staff" && parts[1] === "allotments" && parts.length === 3 && isRecordId(parts[2])) return path;
  if (parts[0] === "staff" && parts.length === 2 && parts[1] !== "allotments" && parts[1] !== "work" && isRecordId(parts[1])) {
    return path;
  }
  if (parts[0] === "finance" && parts[1] === "procurements" && parts.length === 3 && isRecordId(parts[2])) return path;
  if (parts[0] === "finance" && parts[1] === "bills" && parts.length === 3 && isRecordId(parts[2])) return path;
  if (parts[0] === "stay" && parts[1] === "pools" && parts.length === 3 && isRecordId(parts[2])) return path;
  if (
    parts[0] === "stay" &&
    parts[1] === "pools" &&
    parts[3] === "rooms" &&
    parts.length === 5 &&
    isRecordId(parts[2]) &&
    isRecordId(parts[4])
  ) {
    return path;
  }
  if (parts[0] === "transport" && parts.length === 2 && isRecordId(parts[1])) return path;
  if (parts[0] === "pr" && parts.length === 2 && isRecordId(parts[1])) return path;
  if (parts[0] === "hub" && parts[1] === "venues" && parts.length === 3 && isRecordId(parts[2])) return path;
  if (
    parts[0] === "hub" &&
    parts[1] === "venues" &&
    parts[3] === "events" &&
    parts.length === 5 &&
    isRecordId(parts[2]) &&
    isRecordId(parts[4])
  ) {
    return path;
  }
  if (parts[0] === "status" && parts.length === 3 && /^[a-z][a-z0-9_]{0,40}$/.test(parts[1] ?? "") && isRecordId(parts[2])) {
    return path;
  }
  return null;
}

function acceptedRemoteHref(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || isBlockedHost(url.hostname)) return null;
  return url.toString();
}

function isBlockedHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return host === "::1";
  const a = Number(match[1]);
  const b = Number(match[2]);
  if ([a, b, Number(match[3]), Number(match[4])].some((part) => part > 255)) return true;
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

function isRecordId(value: string | undefined) {
  return typeof value === "string" && RECORD_ID.test(value);
}

/** Converts an absolute Convene Studio approval_url (e.g. from STUDIO_BASE_URL) into a clean in-app path. */
function normalizeAppApprovalUrl(raw: string): string | null {
  if (raw.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const cleanPath = url.pathname.replace(/\/+$/, "");
  if (!/^\/ai-actions(?:\/[A-Za-z0-9_-]{1,80})?$/.test(cleanPath)) return null;
  return cleanPath;
}

function titleCaseShouting(name: string) {
  const letters = name.replace(/[^\p{L}]/gu, "");
  if (!letters || letters !== letters.toUpperCase()) return name;
  return name
    .toLowerCase()
    .replace(/(^|[\s.'’-])(\p{L})/gu, (_match, boundary: string, letter: string) => boundary + letter.toUpperCase());
}
