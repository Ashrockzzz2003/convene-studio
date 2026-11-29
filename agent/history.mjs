import { readFile } from "node:fs/promises";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { apiOrigin } from "./origin.mjs";

let database;

/** Which top-level collection holds this session's threads. */
export function threadCollection(origin) {
  let host = "";
  try {
    host = new URL(origin || "").hostname;
  } catch {
    host = "";
  }
  if (host === "localhost" || host === "127.0.0.1") return "local";
  if (host.startsWith("convene-api-prod")) return "prod";
  return "dev";
}

const THREAD_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** Short label for a conversation, taken from the first thing the person asked. */
export function threadTitle(value) {
  const line = persistText(value).replace(/\s+/g, " ").trim();
  return (line || "New chat").slice(0, 72);
}

/** Drop file URLs before a message is stored. App links stay. */
export function persistText(value) {
  return String(value ?? "")
    .replace(/!\[[^\]]*\]\(https?:\/\/[^)\n]+\)/gi, "")
    .replace(/\[([^\]]*)\]\((https?:\/\/[^)\n]+)\)/gi, "$1")
    .replace(/https?:\/\/\S*(?:X-Amz-|storage\.googleapis|convene-media)\S*/gi, "")
    .slice(0, 100_000);
}

export async function listThreads(userId) {
  const db = await openDatabase();
  if (!db || !userId) return { configured: false, threads: [] };
  const root = userRoot(db, userId);
  const [threadsSnap, archivesSnap, openSnap, openDoc] = await Promise.all([
    root.collection("threads").orderBy("updatedAt", "desc").limit(40).get(),
    root.collection("archives").orderBy("archivedAt", "desc").limit(40).get(),
    root.collection("messages").orderBy("seq").limit(1).get(),
    root.get(),
  ]);
  const threads = threadsSnap.docs.map((doc) => ({
    id: doc.id,
    kind: "threads",
    title: threadTitle(doc.get("title") || ""),
    updatedAt: stamp(doc.get("updatedAt")),
  }));
  const archives = await Promise.all(
    archivesSnap.docs.map(async (doc) => ({
      id: doc.id,
      kind: "archives",
      title: threadTitle(doc.get("title") || (await firstUserText(doc.ref))),
      updatedAt: stamp(doc.get("archivedAt")),
    })),
  );
  const open = openSnap.empty
    ? []
    : [
        {
          id: "current",
          kind: "open",
          title: threadTitle(await firstUserText(root)),
          updatedAt: stamp(openDoc.get("updatedAt")),
        },
      ];
  return {
    configured: true,
    threads: [...threads, ...archives, ...open].toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  };
}

export async function loadConversation(userId, threadId, kind) {
  const db = await openDatabase();
  if (!db || !userId) return { configured: false, chain: { id: "", environmentId: "" }, turns: [] };
  const ref = conversationRef(db, userId, threadId, kind);
  if (!ref) return { configured: true, chain: { id: "", environmentId: "" }, turns: [] };
  const [snap, messages] = await Promise.all([ref.get(), ref.collection("messages").orderBy("seq").get()]);
  const cursorAgentId = snap.get("cursorAgentId");
  return {
    configured: true,
    chain: {
      id: typeof cursorAgentId === "string" && cursorAgentId.startsWith("bc-") ? cursorAgentId : "",
      environmentId: "",
    },
    turns: messages.docs.map(toTurn),
  };
}

export async function loadOpenThread(userId) {
  const db = await openDatabase();
  if (!db || !userId) return { configured: false, chain: { id: "", environmentId: "" }, turns: [] };
  const thread = userRoot(db, userId);
  const [snap, messages] = await Promise.all([
    thread.get(),
    thread.collection("messages").orderBy("seq").get(),
  ]);
  const cursorAgentId = snap.get("cursorAgentId");
  return {
    configured: true,
    chain: {
      id: typeof cursorAgentId === "string" && cursorAgentId.startsWith("bc-") ? cursorAgentId : "",
      environmentId: "",
    },
    turns: messages.docs.map(toTurn),
  };
}

export async function rememberTurn(userId, threadId, kind, turn, result) {
  const db = await openDatabase();
  if (!db || !userId || !threadId || kind === "local") return;
  const thread = conversationRef(db, userId, threadId, kind);
  if (!thread) return;
  const text = [turn?.actionText, turn?.text].filter((part) => typeof part === "string" && part.trim()).join("\n\n");
  const cursorAgentId = typeof result?.id === "string" && result.id.startsWith("bc-") ? result.id : "";
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(thread);
    const seq = snap.exists ? Number(snap.get("nextSeq") || 0) : 0;
    const now = FieldValue.serverTimestamp();
    const messages = thread.collection("messages");
    tx.set(
      thread,
      {
        cursorAgentId: cursorAgentId || snap.get("cursorAgentId") || "",
        nextSeq: seq + 2,
        title: snap.get("title") || threadTitle(text),
        updatedAt: now,
        createdAt: snap.exists && snap.get("createdAt") ? snap.get("createdAt") : now,
      },
      { merge: true },
    );
    tx.set(messages.doc(), storedMessage(seq, "user", text, [], [], [], []));
    tx.set(
      messages.doc(),
      storedMessage(seq + 1, "agent", result?.text || "", result?.a2ui, result?.steps, result?.followups, result?.files),
    );
  });
}

export async function archiveThread(userId) {
  const db = await openDatabase();
  if (!db || !userId) return;
  const thread = userRoot(db, userId);
  const snap = await thread.get();
  if (!snap.exists) return;
  const messages = await thread.collection("messages").orderBy("seq").get();
  const archive = thread.collection("archives").doc();
  const now = FieldValue.serverTimestamp();
  const copies = messages.docs.map((message) => ({ id: message.id, data: message.data(), ref: message.ref }));
  const chunks = [];
  for (let index = 0; index < copies.length; index += 200) chunks.push(copies.slice(index, index + 200));
  if (chunks.length === 0) chunks.push([]);
  await chunks.reduce(async (previous, chunk, index) => {
    await previous;
    const batch = db.batch();
    if (index === 0) {
      batch.set(archive, {
        cursorAgentId: snap.get("cursorAgentId") || "",
        archivedAt: now,
      });
    }
    for (const message of chunk) {
      batch.set(archive.collection("messages").doc(message.id), message.data);
      batch.delete(message.ref);
    }
    if (index === chunks.length - 1) {
      batch.set(thread, { cursorAgentId: "", nextSeq: 0, updatedAt: now }, { merge: true });
    }
    await batch.commit();
  }, Promise.resolve());
}

async function openDatabase() {
  if (database) return database;
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const file = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (!inline && !file) return null;
  try {
    const account = inline ? JSON.parse(inline) : JSON.parse(await readFile(file, "utf8"));
    if (!getApps().length) initializeApp({ credential: cert(account) });
    database = getFirestore();
    return database;
  } catch {
    return null;
  }
}

function userRoot(db, userId) {
  return db.collection(threadCollection(apiOrigin())).doc(userId);
}

function conversationRef(db, userId, threadId, kind) {
  const root = userRoot(db, userId);
  if (kind === "open" && threadId === "current") return root;
  if ((kind === "threads" || kind === "archives") && THREAD_ID.test(threadId)) {
    return root.collection(kind).doc(threadId);
  }
  return null;
}

async function firstUserText(ref) {
  const snap = await ref.collection("messages").orderBy("seq").limit(6).get();
  const user = snap.docs.find((doc) => doc.get("role") === "user");
  return typeof user?.get("text") === "string" ? user.get("text") : "";
}

function stamp(value) {
  return value && typeof value.toDate === "function" ? value.toDate().toISOString() : "";
}

function storedMessage(seq, role, text, a2ui, steps, followups, files) {
  return {
    seq,
    role,
    text: persistText(text),
    a2ui: role === "agent" && Array.isArray(a2ui) ? scrub(a2ui) : [],
    steps: Array.isArray(steps) ? steps.flatMap(storedStep) : [],
    followups: Array.isArray(followups)
      ? followups.filter((item) => typeof item === "string" && item.trim()).slice(0, 2)
      : [],
    files: storedFiles(files),
    createdAt: FieldValue.serverTimestamp(),
  };
}

function storedFiles(files) {
  if (!Array.isArray(files)) return [];
  const kept = [];
  for (const file of files) {
    if (kept.length >= 4) break;
    const mime = typeof file?.mime_type === "string" ? file.mime_type : "";
    const data = typeof file?.data === "string" ? file.data : "";
    const visual = mime.startsWith("image/") || mime === "application/pdf";
    if (!visual || !data || data.length > 500_000) continue;
    kept.push({
      mime_type: mime,
      data,
      alt: typeof file?.alt === "string" ? file.alt.slice(0, 200) : "",
    });
  }
  return kept;
}

function storedStep(step) {
  if (!step || typeof step.index !== "number" || typeof step.title !== "string" || !step.title) return [];
  return [
    {
      index: step.index,
      title: step.title.slice(0, 200),
      body: persistText(step.body || "").slice(0, 4000),
      state: "done",
    },
  ];
}

function scrub(value) {
  if (typeof value === "string") return persistText(value);
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === "object") {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if ((key === "download_url" || key === "src" || key === "url") && typeof item === "string" && /^https?:/i.test(item)) {
        continue;
      }
      out[key] = scrub(item);
    }
    return out;
  }
  return value;
}

function toTurn(doc) {
  const data = doc.data() || {};
  const role = data.role === "user" ? "user" : "agent";
  return {
    id: doc.id,
    role,
    text: typeof data.text === "string" ? data.text : "",
    a2ui: role === "agent" && Array.isArray(data.a2ui) ? data.a2ui : [],
    steps: Array.isArray(data.steps) ? data.steps.flatMap(storedStep) : [],
    followups: Array.isArray(data.followups)
      ? data.followups.filter((item) => typeof item === "string" && item.trim()).slice(0, 2)
      : [],
    files: storedFiles(data.files),
  };
}
