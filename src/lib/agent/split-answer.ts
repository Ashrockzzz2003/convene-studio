export type SplitAnswer = {
  text: string;
  a2ui: unknown[];
  followups: string[];
};

/** Pull A2UI v0.9 messages and follow-up prompts out of fenced blocks. Invalid blocks stay in the text. */
export function splitAnswer(text: string): SplitAnswer {
  if (!text.trim()) return { text: "", a2ui: [], followups: [] };
  const a2ui: unknown[] = [];
  const followups: string[] = [];
  const cleaned = text
    .replace(/```a2ui\s*([\s\S]*?)```/gi, (block, body: string) => {
      const parsed = parseA2uiBody(body);
      if (!parsed.length) return block;
      a2ui.push(...parsed);
      return "";
    })
    .replace(/```followups\s*([\s\S]*?)```/gi, (block, body: string) => {
      const parsed = parseFollowups(body);
      if (!parsed.length) return block;
      followups.push(...parsed);
      return "";
    });
  return { text: cleaned.replace(/\n{3,}/g, "\n\n").trim(), a2ui, followups: followups.slice(0, 2) };
}

function parseA2uiBody(body: string) {
  const value = parseLooseJson(body);
  if (!value) return [];
  const list = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.messages)
      ? value.messages
      : [value];
  return list.filter(isA2uiMessage);
}

function parseLooseJson(raw: string) {
  const trimmed = raw.trim();
  const start = trimmed.search(/[[{]/);
  const slice = start > 0 ? trimmed.slice(start) : trimmed;
  const repaired = repairJson(slice);
  const candidates = [slice, repaired, balanceJson(repaired)];
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      // Try the next repair.
    }
  }
  return null;
}

/** Models often wrap a string across a raw newline, or leave a trailing comma. */
function repairJson(input: string) {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const char of input) {
    if (inString) {
      if (escaped) {
        out += char;
        escaped = false;
        continue;
      }
      if (char === "\\") {
        out += char;
        escaped = true;
        continue;
      }
      if (char === '"') {
        inString = false;
        out += char;
        continue;
      }
      if (char === "\n") {
        out += "\\n";
        continue;
      }
      if (char === "\r") continue;
      if (char === "\t") {
        out += "\\t";
        continue;
      }
      out += char;
      continue;
    }
    if (char === '"') inString = true;
    out += char;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

function balanceJson(input: string) {
  let inString = false;
  let escaped = false;
  const stack: string[] = [];
  for (const char of input) {
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === "{" || char === "[") stack.push(char === "{" ? "}" : "]");
    else if ((char === "}" || char === "]") && stack.at(-1) === char) stack.pop();
  }
  return `${input}${stack.toReversed().join("")}`;
}

function parseFollowups(body: string) {
  const value = parseLooseJson(body);
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, 2);
}

function isA2uiMessage(value: unknown) {
  if (!isRecord(value)) return false;
  return (
    "createSurface" in value ||
    "updateComponents" in value ||
    "updateDataModel" in value ||
    "deleteSurface" in value ||
    value.version === "v0.9"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}
