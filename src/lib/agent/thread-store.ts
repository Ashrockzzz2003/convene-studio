const ID_PATTERN = /^[A-Za-z0-9_-]{1,200}$/;

type StoredStep = { index: number; title: string; body: string; state: "done" };

export type StoredChain = { id: string; environmentId: string };

export type StoredTurn = {
  id: string;
  role: "user" | "agent";
  text: string;
  a2ui: unknown[];
  steps: StoredStep[];
  followups: string[];
  files?: { mime_type: string; data: string; alt?: string }[];
};

export type StoredThread = { chain: StoredChain; turns: StoredTurn[] };

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const empty = (): StoredThread => ({ chain: { id: "", environmentId: "" }, turns: [] });

function keyFor(userId: string) {
  return `convene.agent.thread.${userId}`;
}

export function loadThread(userId: string, storage: StorageLike): StoredThread {
  if (!userId) return empty();
  try {
    const raw = storage.getItem(keyFor(userId));
    if (!raw) return empty();
    return parseThread(JSON.parse(raw));
  } catch {
    return empty();
  }
}

export function saveThread(userId: string, thread: StoredThread, storage: StorageLike) {
  if (!userId) return;
  const payload = JSON.stringify(parseThread(thread));
  try {
    storage.setItem(keyFor(userId), payload);
  } catch {
    storage.removeItem(keyFor(userId));
  }
}

export function clearThread(userId: string, storage: StorageLike) {
  if (!userId) return;
  storage.removeItem(keyFor(userId));
}

export type LocalChat = {
  id: string;
  title: string;
  updatedAt: string;
  chain: StoredChain;
  turns: StoredTurn[];
};

function historyKey(userId: string) {
  return `convene.agent.history.${userId}`;
}

export function listLocalHistory(userId: string, storage: StorageLike): LocalChat[] {
  if (!userId) return [];
  const stored = readHistory(userId, storage);
  if (stored.length > 0) return stored;
  const previous = loadThread(userId, storage);
  if (previous.turns.length === 0) return [];
  const chat: LocalChat = {
    id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : "local",
    title: chatTitle(previous.turns.find((turn) => turn.role === "user")?.text || ""),
    updatedAt: new Date().toISOString(),
    chain: previous.chain,
    turns: previous.turns,
  };
  writeHistory(userId, [chat], storage);
  return [chat];
}

export function saveLocalHistory(userId: string, chat: LocalChat, storage: StorageLike) {
  if (!userId || !chat.id) return;
  const stored = readHistory(userId, storage).filter((item) => item.id !== chat.id);
  writeHistory(userId, [{ ...chat, title: chatTitle(chat.title), turns: chat.turns }, ...stored].slice(0, 40), storage);
}

function readHistory(userId: string, storage: StorageLike): LocalChat[] {
  try {
    const raw = storage.getItem(historyKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap(parseLocalChat);
  } catch {
    return [];
  }
}

function writeHistory(userId: string, chats: LocalChat[], storage: StorageLike) {
  try {
    storage.setItem(historyKey(userId), JSON.stringify(chats));
  } catch {
    storage.removeItem(historyKey(userId));
  }
}

function parseLocalChat(value: unknown): LocalChat[] {
  if (!value || typeof value !== "object") return [];
  const record = value as { id?: unknown; title?: unknown; updatedAt?: unknown; chain?: unknown; turns?: unknown };
  const id = parseId(record.id);
  if (!id) return [];
  const thread = parseThread({ chain: record.chain, turns: record.turns });
  return [
    {
      id,
      title: chatTitle(typeof record.title === "string" ? record.title : ""),
      updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : "",
      chain: thread.chain,
      turns: thread.turns,
    },
  ];
}

function chatTitle(value: string) {
  const line = value.replace(/\s+/g, " ").trim();
  return (line || "New chat").slice(0, 72);
}

function parseThread(value: unknown): StoredThread {
  if (!value || typeof value !== "object") return empty();
  const record = value as { chain?: unknown; turns?: unknown };
  return {
    chain: parseChain(record.chain),
    turns: Array.isArray(record.turns) ? record.turns.flatMap(parseTurn) : [],
  };
}

function parseChain(value: unknown): StoredChain {
  if (!value || typeof value !== "object") return { id: "", environmentId: "" };
  const record = value as { id?: unknown; environmentId?: unknown };
  return {
    id: parseId(record.id),
    environmentId: parseId(record.environmentId),
  };
}

function parseId(value: unknown) {
  return typeof value === "string" && ID_PATTERN.test(value) ? value : "";
}

function parseTurn(value: unknown): StoredTurn[] {
  if (!value || typeof value !== "object") return [];
  const record = value as {
    id?: unknown;
    role?: unknown;
    text?: unknown;
    a2ui?: unknown;
    steps?: unknown;
    followups?: unknown;
    files?: unknown;
  };
  if (record.role !== "user" && record.role !== "agent") return [];
  if (typeof record.id !== "string" || !record.id) return [];
  const text = typeof record.text === "string" ? record.text.slice(0, 100_000) : "";
  const steps = Array.isArray(record.steps) ? record.steps.flatMap(parseStep) : [];
  const followups = Array.isArray(record.followups)
    ? record.followups.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 2)
    : [];
  return [
    {
      id: record.id,
      role: record.role,
      text,
      a2ui: record.role === "agent" && Array.isArray(record.a2ui) ? record.a2ui : [],
      steps,
      followups,
      files: parseFiles(record.files),
    },
  ];
}

function parseFiles(value: unknown) {
  if (!Array.isArray(value)) return [];
  const files = [];
  for (const item of value) {
    if (files.length >= 4) break;
    if (!item || typeof item !== "object") continue;
    const file = item as { mime_type?: unknown; data?: unknown; alt?: unknown };
    const mime = typeof file.mime_type === "string" ? file.mime_type : "";
    const data = typeof file.data === "string" ? file.data : "";
    if (!mime.startsWith("image/") || !data || data.length > 500_000) continue;
    files.push({
      mime_type: mime,
      data,
      alt: typeof file.alt === "string" ? file.alt.slice(0, 200) : "",
    });
  }
  return files;
}

function parseStep(value: unknown): StoredStep[] {
  if (!value || typeof value !== "object") return [];
  const record = value as { index?: unknown; title?: unknown; body?: unknown; state?: unknown };
  if (typeof record.index !== "number" || typeof record.title !== "string" || !record.title) return [];
  return [
    {
      index: record.index,
      title: record.title.slice(0, 200),
      body: typeof record.body === "string" ? record.body.slice(0, 4000) : "",
      state: "done",
    },
  ];
}
