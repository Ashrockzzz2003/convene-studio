import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { splitAnswer } from "./a2ui.mjs";
import { captionImages, selectImageArtifacts } from "./artifacts.mjs";
import { archiveThread, listThreads, loadConversation, loadOpenThread, rememberTurn, threadTitle } from "./history.mjs";
import { beginRun, failRun, finishRun, listRuns, noteStep, noteText, stopRun } from "./runs.mjs";
import { formatPageContext, parsePageContext } from "./page-context.mjs";
import { apiOrigin, originFromRequest, withApiOrigin } from "./origin.mjs";
import {
  agentModelForCreate,
  configuredModelLabel,
  defaultModelProfile,
  listModelProfilesForClient,
  parseModelProfile,
} from "./cursor-model.mjs";

const PORT = Number(process.env.PORT || process.env.AGENT_PORT || 8787);
const HOST = process.env.AGENT_HOST || "127.0.0.1";
const MAX_BODY = 20 * 1024 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const CURSOR_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const ATTACHMENT_TYPES = new Set([...CURSOR_IMAGE_TYPES, "application/pdf"]);
const TEXT_TYPES = new Set([
  "text/csv",
  "text/tab-separated-values",
  "text/plain",
  "application/json",
  "text/markdown",
]);
const MAX_TEXT_CHARS = 200_000;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,200}$/;

const root = path.dirname(fileURLToPath(import.meta.url));

const PAGE_RULE = [
  "When you name a Convene record, write a markdown link to its page. Use the id the tool returned. Do not invent an id or a path.",
  "Registrant: [Name](/users?q=Name). Staff: [Name](/staff/USER_ID). Duty: [label](/staff/allotments/ALLOTMENT_ID).",
  "Spend: [title](/finance/procurements/PROCUREMENT_ID). Bill: [label](/finance/bills/BILL_ID).",
  "Stay pool: [name](/stay/pools/POOL_ID). Room: [name](/stay/pools/POOL_ID/rooms/ROOM_ID). Transport: [label](/transport/REQUEST_ID).",
  "Poster: [title](/pr/POSTER_ID). Venue: [name](/hub/venues/VENUE_ID). Event: [name](/hub/venues/VENUE_ID/events/EVENT_ID).",
  "AI action approval: [Review & approve](/ai-actions/ACTION_ID) (when a write MCP tool returns an approval id or approval_url, include [Review & approve](/ai-actions/ACTION_ID) for each one, in order. Several writes are allowed when they asked for several changes and every field is already known. A later step that needs an id from an earlier write waits until that write has executed. Do not invent that id. Stop after the links. The chat waits until every approval is decided. Do not include follow-up prompts and do not say a write already happened. When their next message says they decided the batch, confirm each outcome in order. If a later step still needs a created id, propose that next write and stop again. Otherwise end with exactly two follow-up prompts.)",
  "Before any write tool, ask the Studio form's choices in one message and wait. The summary uses desk names, rupees, and people's names. Never put a uuid, an org id, or a field name like org_id in the summary or the reply. When the desk skill or the tool schema names an enum, send only those exact tokens in the tool body — not in user-visible text. User-visible copy is plain and short: no tool names, no leg, no OPEN/SCHEDULED, no AIRPORT token in prose (say airport or train station). cab_type is COLLEGE or PRIVATE, and the vehicle name goes in car_model. Do not rename a key or add a field the skill does not list.",
  "A list of records is a markdown list of those links, not an A2UI surface.",
  "When a tool returns an image download_url for a bill or a poster, put ![label](download_url) on its own line and copy that url exactly. A PDF stays [label](download_url).",
  "An attached CSV or text file is already in the question under its file name. Use those rows. Do not ask them to paste the file again.",
  "When the user asks to turn uploaded tickets into transport requests, use the transport-desk ticket import review contract on the final slice only. First build a checklist of every Attached image/PDF filename across all slices in the thread; headline counts must match that inventory. One review row per filename unless the same email appears on two files. Never invent filenames, emails, or duplicate scans. list_registrations and list_transport claims require tool results on the exact ticket email. Group Ready, Needs confirmation, and Skip; write user-visible tables in plain language (pickup to campus / drop from campus, not leg). No create_transport in the first merged review unless they asked. Large uploads use automatic background batches: never tell the user to send more. Non-final slices: no user-visible reply.",
  "When filing approved ticket rows: list_transport with status OPEN and match guest_email before any write. If an open trip exists for that email, propose update_transport on that request id (per leg schedule), not create_transport. create_transport only when no open trip exists for that email unless the user explicitly wants a second request. Approval summaries say Update pickup/drop or Add trip in desk words, not tool names.",
  "Each uploaded ticket (PNG, JPEG, WebP, GIF, or PDF) is named in the prompt and may include a stored id after Convene dumps it. Cite only those exact names in tables and in notes (Ticket image: or Ticket file:), and add Ticket id: <stored id> from the attached-file line so the desk can open the file later.",
].join(" ");

const server = createServer((req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const run = (fn) => void withApiOrigin(originFromRequest(req), fn);
  if (req.method === "GET" && url.pathname === "/healthz") {
    sendJson(res, 200, { ok: true, agent_model: configuredModelLabel() });
    return;
  }
  if (req.method === "GET" && url.pathname === "/agent/config") {
    sendJson(res, 200, {
      model_profiles: listModelProfilesForClient(),
      default_model_profile: defaultModelProfile(),
      server_default_model: configuredModelLabel(),
    });
    return;
  }
  if (req.method === "GET" && url.pathname === "/agent/history") {
    run(() => handleHistory(req, res, url));
    return;
  }
  if (req.method === "GET" && url.pathname === "/agent/thread") {
    run(() => handleThread(req, res));
    return;
  }
  if (req.method === "GET" && url.pathname === "/agent/runs") {
    run(() => handleRuns(req, res));
    return;
  }
  if (req.method === "POST" && url.pathname === "/agent/stop") {
    run(() => handleStop(req, res));
    return;
  }
  if (req.method === "POST" && url.pathname === "/agent/turn") {
    run(() => handleTurn(req, res));
    return;
  }
  if (req.method === "POST" && url.pathname === "/agent/discard") {
    run(() => handleDiscard(req, res));
    return;
  }
  sendJson(res, 404, { message: "We couldn't find that." });
});

server.listen(PORT, HOST, () => {
  console.log(`convene agent listening on ${HOST}:${PORT} (model ${configuredModelLabel()})`);
});

async function handleTurn(req, res) {
  let body;
  try {
    body = JSON.parse(await readBody(req, MAX_BODY));
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === "too-large";
    sendJson(res, tooLarge ? 413 : 400, {
      message: tooLarge ? "That upload is too large." : "Some details look off. Check them and try again.",
    });
    return;
  }

  const session = sessionFrom(req.headers.cookie);
  if (!session) {
    sendJson(res, 401, { message: "Sign in again." });
    return;
  }

  const key = process.env.CURSOR_API_KEY;
  if (!key) {
    sendJson(res, 503, { message: "AI mode isn't configured." });
    return;
  }

  const gate = await allowCaller(session);
  if (!gate.ok) {
    sendJson(res, gate.status, { message: gate.message });
    return;
  }

  const turn = parseTurn(body);
  if (!turn.ok) {
    sendJson(res, 400, { message: turn.message });
    return;
  }

  const question = [turn.value.actionText, turn.value.text].filter(Boolean).join("\n\n");
  const threadId = turn.value.threadId || "";
  const run = beginRun({
    userId: gate.user?.id,
    threadId,
    kind: turn.value.threadKind,
    title: threadTitle(question),
    userText: question,
  });
  if (!run) {
    sendJson(res, 409, { message: "This chat is still working." });
    return;
  }

  startSse(res);
  let detached = false;
  res.on("close", () => {
    detached = true;
  });
  const heartbeat = setInterval(() => {
    if (!detached) writeSse(res, "status", { phase: "working" });
  }, 15_000);
  const active = { agentId: "", runId: "" };
  let lastActivity = "";
  const emit = (kind, payload) => {
    if (kind === "delta" && payload?.text) noteText(run, payload.text);
    if (kind === "step") noteStep(run, payload);
    if (kind === "activity") {
      if (!payload.label || payload.label === lastActivity) return;
      lastActivity = payload.label;
    }
    if (detached) return;
    try {
      writeSse(res, kind, payload);
    } catch {
      detached = true;
    }
  };
  emit("activity", { label: "Starting" });
  const contextLink = buildContextLink(req, turn.value);
  try {
    const result = await runTurn(
      key,
      session,
      gate.user,
      turn.value,
      emit,
      run.controller.signal,
      active,
      contextLink,
    );
    try {
      await rememberTurn(gate.user?.id, turn.value.threadId, turn.value.threadKind, turn.value, result);
    } catch {
      // The answer is already on screen. A missed save should not fail the turn.
    }
    finishRun(run, result);
    const { steps: _steps, ...done } = result;
    if (!detached) writeSse(res, "done", done);
  } catch (error) {
    if (run.controller.signal.aborted) {
      stopRun(gate.user?.id, threadId);
    } else {
      failRun(run, publicError(error));
      if (!detached) writeSse(res, "error", { message: publicError(error) });
    }
  } finally {
    clearInterval(heartbeat);
    if (!detached) {
      try {
        res.end();
      } catch {
        // The page already left. The run is stored for when it comes back.
      }
    }
  }
}

async function runTurn(key, session, user, turn, emit, signal, active, contextLink = "") {
  const { cursorImages, skippedPdfNames } = visionImages(turn.images);
  const storedUploads = await dumpTurnUploads(session, turn.threadId, turn.images);
  const skippedPdfText =
    skippedPdfNames.length > 0
      ? skippedPdfNames
          .map((name, index) => `Attached PDF ${index + 1}: ${name} (re-attach after a hard refresh; PDFs must be rasterized before send).`)
          .join("\n")
      : "";
  const question = [
    turn.actionText,
    turn.text,
    attachedImageText(turn.images, storedUploads),
    attachedFileText(turn.files),
    skippedPdfText,
    turn.guidance,
  ]
    .filter(Boolean)
    .join("\n\n");
  const contextText = formatPageContext(turn.pageContext);
  const threadHint = contextLink
    ? `\n\nConversation URL for context_link when proposing any write action: ${contextLink}`
    : "";
  const contextSection = `${threadHint}${contextText ? `\n\n${contextText}` : ""}`;
  const continuing = typeof turn.previousInteractionId === "string" && turn.previousInteractionId.startsWith("bc-");
  let agentId = continuing ? turn.previousInteractionId : "";
  let runId = "";

  if (agentId) {
    try {
      const follow = await cursorJson(
        key,
        "POST",
        `/v1/agents/${agentId}/runs`,
        {
          prompt: {
            text: `${PAGE_RULE}${contextSection}\n\nQuestion:\n${question}`,
            ...(cursorImages.length ? { images: cursorImages } : {}),
          },
          mcpServers: conveneMcp(session, contextLink),
        },
        signal,
      );
      runId = follow?.run?.id || "";
    } catch (error) {
      if (!/not found|404|agent_not_found/i.test(String(error?.message || ""))) throw error;
      agentId = "";
    }
  }

  if (!agentId) {
    const skills = await skillPrompt();
    const created = await cursorJson(
      key,
      "POST",
      "/v1/agents",
      {
        name: "Convene",
        prompt: {
          text: `${systemInstruction(user)}\n\n${skills}\n\n${PAGE_RULE}${contextSection}\n\nQuestion:\n${question}`,
          ...(cursorImages.length ? { images: cursorImages } : {}),
        },
        model: agentModelForCreate(turn.modelProfile),
        mcpServers: conveneMcp(session, contextLink),
      },
      signal,
    );
    agentId = created?.agent?.id || "";
    runId = created?.run?.id || "";
  }

  active.agentId = agentId;
  active.runId = runId;
  if (signal.aborted) throw new Error("Stopped.");
  if (!agentId || !runId) throw new Error("The agent could not start.");
  const streamed = await streamCursorRun(key, agentId, runId, emit, signal);
  const answer = splitAnswer(streamed.text);
  if (streamed.failed && !answer.text) throw new Error(streamed.failed);
  const generated = await collectImages(key, agentId, signal);
  const presented = captionImages(answer.text, generated);
  for (const file of presented.files) emit("file", file);
  return {
    id: agentId,
    environment_id: "",
    text: presented.text || (/HTTP 401|unauthorized/i.test(streamed.text) ? "Sign in again." : ""),
    a2ui: answer.a2ui,
    followups: answer.followups,
    files: presented.files,
    steps: streamed.steps || [],
  };
}

async function handleDiscard(req, res) {
  let body;
  try {
    body = JSON.parse(await readBody(req, 10_000));
  } catch {
    sendJson(res, 400, { message: "Some details look off. Check them and try again." });
    return;
  }
  const session = sessionFrom(req.headers.cookie);
  if (!session) {
    sendJson(res, 401, { message: "Sign in again." });
    return;
  }
  const gate = await allowCaller(session);
  if (!gate.ok) {
    sendJson(res, gate.status, { message: gate.message });
    return;
  }
  try {
    await archiveThread(gate.user?.id);
  } catch {
    // + New still clears the screen when the archive write fails.
  }
  const id = typeof body?.id === "string" ? body.id : "";
  const key = process.env.CURSOR_API_KEY;
  if (key && id.startsWith("bc-")) {
    try {
      await cursorJson(key, "DELETE", `/v1/agents/${id}`);
    } catch {
      // The thread is already gone on screen. A failed delete should not block + New.
    }
  }
  res.writeHead(204);
  res.end();
}

async function handleHistory(req, res, url) {
  const session = sessionFrom(req.headers.cookie);
  if (!session) {
    sendJson(res, 401, { message: "Sign in again." });
    return;
  }
  const gate = await allowCaller(session);
  if (!gate.ok) {
    sendJson(res, gate.status, { message: gate.message });
    return;
  }
  const id = url.searchParams.get("id") || "";
  try {
    if (!id) {
      sendJson(res, 200, await listThreads(gate.user?.id));
      return;
    }
    const kind = url.searchParams.get("kind") || "threads";
    sendJson(res, 200, await loadConversation(gate.user?.id, id, kind));
  } catch {
    sendJson(res, 503, { message: "We couldn't load the thread." });
  }
}

async function handleRuns(req, res) {
  const gate = await gateRequest(req, res);
  if (!gate) return;
  sendJson(res, 200, { runs: listRuns(gate.user?.id) });
}

async function handleStop(req, res) {
  const gate = await gateRequest(req, res);
  if (!gate) return;
  let body;
  try {
    body = JSON.parse(await readBody(req, 10_000));
  } catch {
    sendJson(res, 400, { message: "Some details look off. Check them and try again." });
    return;
  }
  const threadId = typeof body?.thread_id === "string" ? body.thread_id : "";
  stopRun(gate.user?.id, threadId);
  sendJson(res, 200, { ok: true });
}

async function gateRequest(req, res) {
  const session = sessionFrom(req.headers.cookie);
  if (!session) {
    sendJson(res, 401, { message: "Sign in again." });
    return null;
  }
  const gate = await allowCaller(session);
  if (!gate.ok) {
    sendJson(res, gate.status, { message: gate.message });
    return null;
  }
  return gate;
}

async function handleThread(req, res) {
  const session = sessionFrom(req.headers.cookie);
  if (!session) {
    sendJson(res, 401, { message: "Sign in again." });
    return;
  }
  const gate = await allowCaller(session);
  if (!gate.ok) {
    sendJson(res, gate.status, { message: gate.message });
    return;
  }
  try {
    sendJson(res, 200, await loadOpenThread(gate.user?.id));
  } catch {
    sendJson(res, 503, { message: "We couldn't load the thread." });
  }
}

function parseHttpOrigin(raw) {
  if (typeof raw !== "string" || !raw.trim()) return "";
  try {
    const u = new URL(raw.trim());
    if (u.protocol === "http:" || u.protocol === "https:") return u.origin;
  } catch {
    return "";
  }
  return "";
}

function buildContextLink(req, turn) {
  const origin =
    parseHttpOrigin(process.env.STUDIO_BASE_URL) ||
    parseHttpOrigin(req.headers.origin) ||
    parseHttpOrigin(req.headers.referer) ||
    parseHttpOrigin(turn.pageContext?.url);
  if (!origin) return "";
  return turn.threadId ? `${origin}/agent/${encodeURIComponent(turn.threadId)}` : `${origin}/agent`;
}

function conveneMcp(session, contextLink = "") {
  return [
    {
      name: "convene",
      type: "http",
      url: `${apiOrigin()}/mcp`,
      headers: {
        Authorization: `Bearer ${session}`,
        ...(contextLink ? { "X-Convene-Context-Link": contextLink } : {}),
      },
    },
  ];
}

async function cursorJson(key, method, route, body, signal) {
  const response = await fetch(`https://api.cursor.com${route}`, {
    method,
    headers: {
      Authorization: cursorAuth(key),
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(method === "GET" ? {} : { body: body ? JSON.stringify(body) : undefined }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60_000)]) : AbortSignal.timeout(60_000),
  });
  const raw = await response.text();
  let payload = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const message = payload?.error?.message || payload?.message || "The agent could not start.";
    throw new Error(typeof message === "string" ? message : "The agent could not start.");
  }
  return payload;
}

function cursorAuth(key) {
  return `Basic ${Buffer.from(`${key}:`).toString("base64")}`;
}

async function collectImages(key, agentId, signal) {
  const items = await listArtifactItems(key, agentId, signal);
  const selected = selectImageArtifacts(items);
  const downloaded = await Promise.all(selected.map((item) => downloadArtifact(key, agentId, item, signal)));
  return downloaded.filter(Boolean);
}

async function listArtifactItems(key, agentId, signal) {
  try {
    const listed = await cursorJson(key, "GET", `/v1/agents/${agentId}/artifacts`, undefined, signal);
    const items = Array.isArray(listed?.items) ? listed.items : [];
    if (items.length > 0) return items;
  } catch {
    // Older agents list artifacts on the v0 route.
  }
  try {
    const listed = await cursorJson(key, "GET", `/v0/agents/${agentId}/artifacts`, undefined, signal);
    return Array.isArray(listed?.artifacts) ? listed.artifacts : [];
  } catch {
    return [];
  }
}

async function downloadArtifact(key, agentId, item, signal) {
  try {
    const route = item.absolute
      ? `/v0/agents/${agentId}/artifacts/download?path=${encodeURIComponent(item.absolute)}`
      : `/v1/agents/${agentId}/artifacts/download?path=${encodeURIComponent(item.path)}`;
    const ticket = await cursorJson(key, "GET", route, undefined, signal);
    const url = typeof ticket?.url === "string" ? ticket.url : "";
    if (!url.startsWith("https://")) return null;
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 1_500_000) return null;
    return { name: item.name, mime_type: item.mime, data: bytes.toString("base64") };
  } catch {
    return null;
  }
}

async function streamCursorRun(key, agentId, runId, emit, signal) {
  const response = await fetch(`https://api.cursor.com/v1/agents/${agentId}/runs/${runId}/stream`, {
    headers: { Authorization: cursorAuth(key), Accept: "text/event-stream" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(300_000)]),
  });
  if (!response.ok || !response.body) throw new Error("The agent could not start.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let failed = "";
  const steps = new Map();
  const calls = new Map();
  let thoughtIndex = null;
  const publish = (index, patch) => {
    const current = steps.get(index);
    if (!current && !patch.title) return;
    const base = current ?? { index, title: "Step", body: "", state: "running" };
    const next = {
      index,
      title: patch.title || base.title,
      body: patch.replace ? clip(patch.body || "") : mergeBody(base.body, patch.body),
      state: patch.state || base.state,
    };
    steps.set(index, next);
    emit("step", next);
  };
  const finishThought = () => {
    if (thoughtIndex == null) return;
    publish(thoughtIndex, { state: "done" });
    thoughtIndex = null;
  };

  for (;;) {
    // Frames arrive in order. Each one depends on the buffer built so far.
    // oxlint-disable-next-line no-await-in-loop
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      const event = frame.match(/^event: (.+)$/m)?.[1];
      const data = frame.match(/^data: (.*)$/m)?.[1];
      if (!event || !data) continue;
      let payload;
      try {
        payload = JSON.parse(data);
      } catch {
        continue;
      }
      if (event === "assistant" && payload.text) {
        finishThought();
        text += payload.text;
        emit("delta", { text: payload.text });
      } else if (event === "thinking" && payload.text) {
        if (thoughtIndex == null) {
          thoughtIndex = steps.size;
          publish(thoughtIndex, { title: "Thinking", body: payload.text, state: "running" });
        } else {
          publish(thoughtIndex, { body: payload.text });
        }
      } else if (event === "tool_call") {
        finishThought();
        const callId = typeof payload.callId === "string" ? payload.callId : `call-${steps.size}`;
        let index = calls.get(callId);
        if (index == null) {
          index = steps.size;
          calls.set(callId, index);
        }
        const done = payload.status === "completed";
        publish(index, {
          title: cursorToolTitle(payload, done),
          body:
            payload.name === "get_mcp_tools"
              ? ""
              : done
                ? toolResultBody(payload.result) || jsonBody(payload.args)
                : jsonBody(payload.args),
          replace: done,
          state: done ? "done" : "running",
        });
      } else if (event === "result") {
        if (!text && typeof payload.text === "string") text = payload.text;
        if (payload.status === "CANCELLED") {
          failed = "Stopped.";
        } else if (payload.status === "ERROR" || payload.status === "FAILED") {
          failed = typeof payload.text === "string" && payload.text ? payload.text : "Something went wrong. Please try again.";
        }
      } else if (event === "error") {
        failed = typeof payload.message === "string" ? payload.message : "Something went wrong. Please try again.";
      }
    }
  }
  finishThought();
  return { text, failed: failed ? publicError(new Error(failed)) : "", steps: [...steps.values()] };
}

function cursorToolTitle(call, done) {
  const args = call?.args && typeof call.args === "object" ? call.args : {};
  const nested = [args.toolName, args.tool, args.name, args.method].find((value) => typeof value === "string" && value);
  const name = call?.name === "mcp" && nested ? nested : call?.name === "get_mcp_tools" ? "" : call?.name || "";
  if (call?.name === "get_mcp_tools") return done ? "Convene tools loaded" : "Loading Convene tools";
  if (call?.name === "run_terminal_cmd" || call?.name === "shell") return done ? "Code finished" : "Running code";
  if (!name) return done ? "Tool returned" : "Calling a tool";
  return done ? `${name} returned` : `Calling ${name}`;
}

function mergeBody(current, next) {
  const incoming = typeof next === "string" ? next : "";
  if (!incoming) return current || "";
  if (!current || incoming.startsWith(current)) return clip(incoming);
  if (current.endsWith(incoming) || current.includes(incoming)) return current;
  return clip(`${current}${incoming}`);
}

function toolResultBody(value) {
  const text = extractToolText(value);
  if (!text) return jsonBody(value);
  const match = text.match(/^HTTP\s+(\d+)\s*\n?([\s\S]*)$/);
  const body = (match ? match[2] : text).trim();
  try {
    const parsed = JSON.parse(body);
    const pretty = JSON.stringify(parsed, null, 2);
    return clip(match ? `HTTP ${match[1]}\n${pretty}` : pretty);
  } catch {
    return clip(text);
  }
}

function extractToolText(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(extractToolText).filter(Boolean).join("\n");
  if (value && typeof value === "object") {
    if (typeof value.text === "string") return value.text;
    if (value.text && typeof value.text.text === "string") return value.text.text;
    if (typeof value.result === "string") return value.result;
    if (value.success) return extractToolText(value.success);
    if (Array.isArray(value.content)) return extractToolText(value.content);
  }
  return "";
}

function jsonBody(value) {
  if (value == null || value === "") return "";
  if (typeof value === "string") return clip(value);
  try {
    return clip(JSON.stringify(stripPrivate(value), null, 2));
  } catch {
    return "";
  }
}

function stripPrivate(value) {
  if (Array.isArray(value)) return value.map(stripPrivate);
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === "signature" || key === "thought_signature") continue;
    out[key] = stripPrivate(item);
  }
  return out;
}

function normalizeAttachmentMime(mime) {
  const base = String(mime).split(";")[0].trim().toLowerCase();
  if (base === "image/jpg" || base === "image/pjpeg") return "image/jpeg";
  return base;
}

function normalizeAttachmentBase64(data) {
  return String(data).replace(/\s/g, "");
}

function isValidAttachmentBase64(data) {
  return data.length > 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(data);
}

function visionImages(images) {
  const cursorImages = [];
  const skippedPdfNames = [];
  if (!Array.isArray(images)) return { cursorImages, skippedPdfNames };
  for (const image of images) {
    const mime = normalizeAttachmentMime(image?.mime_type);
    const data = normalizeAttachmentBase64(image?.data);
    if (!isValidAttachmentBase64(data)) continue;
    if (CURSOR_IMAGE_TYPES.has(mime)) {
      cursorImages.push({ data, mimeType: mime });
      continue;
    }
    if (mime === "application/pdf") {
      const name = typeof image?.name === "string" && image.name.trim() ? image.name.trim() : "ticket.pdf";
      skippedPdfNames.push(name);
    }
  }
  return { cursorImages, skippedPdfNames };
}

function attachedImageText(images, stored = []) {
  if (!Array.isArray(images) || images.length === 0) return "";
  const byName = new Map(
    (Array.isArray(stored) ? stored : [])
      .filter((item) => item?.name && item?.id)
      .map((item) => [String(item.name).trim().toLowerCase(), String(item.id)]),
  );
  return images
    .map((image, index) => {
      const name = typeof image?.name === "string" && image.name.trim() ? image.name.trim() : `image-${index + 1}`;
      const mime = typeof image?.mime_type === "string" ? image.mime_type : "";
      const kind =
        mime === "application/pdf" || image?.source_format === "pdf"
          ? "PDF ticket"
          : "image";
      const storedId = byName.get(name.toLowerCase());
      const storedBit = storedId ? ` (stored id ${storedId})` : "";
      return `Attached ${kind} ${index + 1}: ${name}${storedBit} (exact filename — cite verbatim in ticket import tables and notes)`;
    })
    .join("\n");
}

async function dumpTurnUploads(session, threadId, images) {
  if (!Array.isArray(images) || images.length === 0) return [];
  const tid = typeof threadId === "string" && threadId.trim() ? threadId.trim() : "unthreaded";
  const results = await Promise.all(
    images.map(async (image) => {
      const mime = normalizeAttachmentMime(image?.mime_type);
      const data = normalizeAttachmentBase64(image?.data);
      const name = typeof image?.name === "string" ? image.name.trim() : "";
      if (!name || !ATTACHMENT_TYPES.has(mime) || !isValidAttachmentBase64(data)) return null;
      try {
        const payload = await conveneJson(session, "POST", "/api/v1/aiaction/uploads", {
          thread_id: tid,
          name,
          content_type: mime,
          data,
        });
        const id = typeof payload?.id === "string" ? payload.id.trim() : "";
        return id ? { name, id } : null;
      } catch {
        return null;
      }
    }),
  );
  return results.filter(Boolean);
}

async function conveneJson(session, method, route, body) {
  const response = await fetch(`${apiOrigin()}${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${session}`,
      Cookie: `convene_session=${session}`,
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const raw = await response.text();
  let payload = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const message =
      payload?.error?.description?.message || payload?.error?.message || payload?.message || "upload failed";
    throw new Error(typeof message === "string" ? message : "upload failed");
  }
  return payload?.data ?? payload;
}

function attachedFileText(files) {
  if (!Array.isArray(files) || files.length === 0) return "";
  return files
    .map((file) => `Attached file ${file.name}:\n${file.text}`)
    .join("\n\n");
}

function clip(value) {
  const text = String(value);
  return text.length > 8000 ? `${text.slice(0, 8000)}\n…` : text;
}

/** Keep this list in sync with AGENT_EMAILS in src/lib/access.ts. */
const AGENT_EMAILS = new Set([
  "ashrockzzz2003@gmail.com",
  "m_ritwik@cb.amrita.edu",
  "md_dhanya@cb.amrita.edu",
  "kv_iswarya@cb.amrita.edu",
  "bagavathi.vlsi@gmail.com",
  "nandgopalrnair@gmail.com",
  "riteshkoushik39@gmail.com",
]);

function agentEmailAllowed(user) {
  const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
  return AGENT_EMAILS.has(email);
}

async function allowCaller(session) {
  let response;
  try {
    response = await fetch(`${apiOrigin()}/api/v1/auth/me`, {
      headers: {
        Accept: "application/json",
        Cookie: `convene_session=${session}`,
      },
    });
  } catch {
    return { ok: false, status: 503, message: "We couldn't reach Convene. Check your connection and try again." };
  }
  if (response.status === 401 || response.status === 500) {
    return { ok: false, status: 401, message: "Sign in again." };
  }
  if (!response.ok) {
    return { ok: false, status: 403, message: "You don't have access to AI mode." };
  }
  const body = await response.json().catch(() => null);
  const user = body?.data?.user ?? body?.user;
  if (!agentEmailAllowed(user)) return { ok: false, status: 403, message: "You don't have access to AI mode." };
  return { ok: true, user };
}

function systemInstruction(user) {
  return [
    "Follow AGENTS.md and the desk skills.",
    "Call the convene MCP before stating a Convene fact about a desk, a pool, a registrant, or a spend.",
    "Do not call whoami first, and do not call it before another tool.",
    `The signed-in person is already known: ${signedInLine(user)}.`,
    "whoami does not change access. Call it only when they ask who they are or which desks they can open.",
    "A desk tool runs as this session and returns 403 when they cannot see that desk.",
    "Keep calling convene tools until the question is answered. A missing field on the first response is not the end of the answer. Who paid and what they paid is list_registrations plus get_revenue receipts. What a person did is the spend list, the poster list, duty allotments, and transport. Do not stop after one list, and do not say a figure is unavailable until the tool that stores it has been read. The desk skills are already loaded, so do not open those files. Do not run code, search, or open a page unless the question needs arithmetic, a chart, or public information that tool did not return.",
    "Use a sentence for one figure. Name each record as a markdown link to its Convene page, and put an image download_url on its own line as a markdown image.",
    "When you draw a chart or another picture, save the PNG at /opt/cursor/artifacts/chart.png. The chat can only display files in /opt/cursor/artifacts/. Do not save a picture anywhere else, and do not put that path in the answer.",
  ].join(" ");
}

function signedInLine(user) {
  const name = typeof user?.name === "string" ? user.name.trim() : "";
  const email = typeof user?.email === "string" ? user.email.trim() : "";
  const id = typeof user?.id === "string" ? user.id.trim() : "";
  const role = user?.is_platform_administrator
    ? "platform administrator"
    : user?.is_general_admin
      ? "general administrator"
      : "staff";
  const memberships = Array.isArray(user?.memberships)
    ? user.memberships
        .map((membership) => {
          const slug = typeof membership?.org_slug === "string" ? membership.org_slug : "";
          const memberRole = typeof membership?.role === "string" ? membership.role : "";
          return [slug, memberRole].filter(Boolean).join(" ");
        })
        .filter(Boolean)
    : [];
  const desks = memberships.length > 0 ? memberships.join(", ") : "no organisation memberships";
  return [name, email, id && `id ${id}`, role, desks].filter(Boolean).join(", ");
}

function parseTurn(body) {
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const guidance = typeof body?.guidance === "string" ? body.guidance.trim().slice(0, 2000) : "";
  const images = [];
  if (body?.images != null) {
    if (!Array.isArray(body.images)) {
      return { ok: false, message: "Attach up to four files." };
    }
    for (const image of body.images) {
      const mime = normalizeAttachmentMime(typeof image?.mime_type === "string" ? image.mime_type : "");
      const data = normalizeAttachmentBase64(typeof image?.data === "string" ? image.data : "");
      if (!ATTACHMENT_TYPES.has(mime)) {
        return {
          ok: false,
          message: "Attach an image, PDF, CSV, TSV, text, JSON, or Markdown file.",
        };
      }
      if (!isValidAttachmentBase64(data)) {
        return { ok: false, message: "That attachment could not be read. Try attaching it again." };
      }
      if (Math.floor((data.length * 3) / 4) > MAX_IMAGE_BYTES) {
        return { ok: false, message: "That image is too large." };
      }
      const name = typeof image?.name === "string" ? image.name.trim().slice(0, 120) : "";
      const sourceFormat = image?.source_format === "pdf" ? "pdf" : undefined;
      images.push({ data, mime_type: mime, ...(name ? { name } : {}), ...(sourceFormat ? { source_format: sourceFormat } : {}) });
    }
  }

  const files = [];
  if (body?.files != null) {
    if (!Array.isArray(body.files)) {
      return { ok: false, message: "Attach up to four files." };
    }
    for (const file of body.files) {
      const name = typeof file?.name === "string" ? file.name.trim().slice(0, 120) : "";
      const mime = typeof file?.mime_type === "string" ? file.mime_type : "";
      const contents = typeof file?.text === "string" ? file.text.replace(/^\uFEFF/, "") : "";
      if (!name || !TEXT_TYPES.has(mime) || !contents.trim()) {
        return { ok: false, message: "Attach an image, CSV, TSV, text, JSON, or Markdown file." };
      }
      if (contents.length > MAX_TEXT_CHARS) {
        return { ok: false, message: "That file is too large." };
      }
      files.push({ name, mime_type: mime, text: contents });
    }
  }
  if (images.length + files.length > 4) {
    return { ok: false, message: "Attach up to four files." };
  }

  let actionText = "";
  if (body?.action != null) {
    const name = typeof body.action.name === "string" ? body.action.name.trim() : "";
    if (!name) return { ok: false, message: "Some details look off. Check them and try again." };
    const userMessage = typeof body.action.userMessage === "string" ? body.action.userMessage.trim() : "";
    const context = body.action.context && typeof body.action.context === "object" ? body.action.context : {};
    actionText = `The user used the on-screen control "${name}".${userMessage ? ` ${userMessage}` : ""} Context: ${JSON.stringify(context)}`;
  }

  if (!text && !actionText && images.length === 0 && files.length === 0) {
    return { ok: false, message: "Ask something first." };
  }

  const previousInteractionId = optionalId(body?.previous_interaction_id);
  const environmentId = optionalId(body?.environment_id);
  const threadId = optionalId(body?.thread_id);
  const threadKind = body?.thread_kind === "archives" || body?.thread_kind === "open" || body?.thread_kind === "local"
    ? body.thread_kind
    : "threads";
  if (previousInteractionId === false || environmentId === false || threadId === false) {
    return { ok: false, message: "Some details look off. Check them and try again." };
  }

  const pageContext = parsePageContext(body?.page_context);
  const modelProfile = parseModelProfile(body?.model_profile);

  return {
    ok: true,
    value: {
      text,
      guidance,
      images,
      files,
      actionText,
      previousInteractionId: previousInteractionId || undefined,
      environmentId: environmentId || undefined,
      threadId: threadId || "",
      threadKind,
      pageContext,
      modelProfile,
    },
  };
}

function optionalId(value) {
  if (value == null || value === "") return undefined;
  if (typeof value !== "string" || !ID_PATTERN.test(value)) return false;
  return value;
}


let cachedSkills;
async function skillPrompt() {
  if (cachedSkills) return cachedSkills;
  const parts = ["# AGENTS.md\n", await readFile(path.join(root, "AGENTS.md"), "utf8")];
  const skillsDir = path.join(root, "skills");
  const desks = (await readdir(skillsDir)).toSorted();
  for (const desk of desks) {
    parts.push(`\n# skills/${desk}/SKILL.md\n`);
    parts.push(await readFile(path.join(skillsDir, desk, "SKILL.md"), "utf8"));
  }
  cachedSkills = parts.join("\n");
  return cachedSkills;
}

function sessionFrom(cookieHeader) {
  if (!cookieHeader) return "";
  const match = /(?:^|;\s*)convene_session=([^;]*)/.exec(cookieHeader);
  if (!match?.[1]) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function publicError(error) {
  const raw = error instanceof Error ? error.message : "Something went wrong. Please try again.";
  return raw
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/convene_session=\S+/gi, "convene_session=[redacted]")
    .replace(/\bAQ\.[A-Za-z0-9_-]+/g, "[redacted]")
    .replace(/\bAIza[0-9A-Za-z_-]+/g, "[redacted]")
    .replace(/\bcrsr_[A-Za-z0-9]+/g, "[redacted]")
    .slice(0, 300);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("too-large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

function startSse(res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders?.();
  res.socket?.setNoDelay(true);
}

function writeSse(res, event, data) {
  if (res.writableEnded || res.destroyed) return;
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    res.flush?.();
    res.socket?.uncork?.();
  } catch {
    // The page left. The run keeps going for when it comes back.
  }
}
