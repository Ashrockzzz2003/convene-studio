const KEEP_MS = 10 * 60 * 1000;
const runs = new Map();

export function beginRun({ userId, threadId, kind, title, userText }) {
  if (!userId || !threadId) return null;
  const key = runKey(userId, threadId);
  const existing = runs.get(key);
  if (existing?.phase === "running") return null;
  const controller = new AbortController();
  const run = {
    key,
    userId,
    threadId,
    kind: kind || "threads",
    title: title || "New chat",
    userText: userText || "",
    phase: "running",
    text: "",
    steps: [],
    a2ui: [],
    followups: [],
    chainId: "",
    error: "",
    updatedAt: Date.now(),
    controller,
  };
  runs.set(key, run);
  return run;
}

export function noteText(run, chunk) {
  if (!run || !chunk) return;
  run.text += chunk;
  run.updatedAt = Date.now();
}

export function noteStep(run, step) {
  if (!run || typeof step?.index !== "number") return;
  const index = run.steps.findIndex((item) => item.index === step.index);
  if (index === -1) run.steps.push(step);
  else run.steps[index] = step;
  run.steps.sort((a, b) => a.index - b.index);
  run.updatedAt = Date.now();
}

export function finishRun(run, result) {
  if (!run) return;
  run.phase = "done";
  run.text = result?.text || run.text;
  run.a2ui = Array.isArray(result?.a2ui) ? result.a2ui : [];
  run.followups = Array.isArray(result?.followups) ? result.followups : [];
  run.steps = Array.isArray(result?.steps) ? result.steps : run.steps;
  run.chainId = typeof result?.id === "string" ? result.id : run.chainId;
  run.updatedAt = Date.now();
}

export function failRun(run, message) {
  if (!run) return;
  run.phase = "error";
  run.error = message || "Something went wrong. Please try again.";
  run.updatedAt = Date.now();
}

export function stopRun(userId, threadId) {
  const run = runs.get(runKey(userId, threadId));
  if (!run || run.phase !== "running") return false;
  run.controller.abort();
  runs.delete(run.key);
  return true;
}

export function listRuns(userId, now = Date.now()) {
  const visible = [];
  for (const run of runs.values()) {
    if (run.userId !== userId) continue;
    if (run.phase !== "running" && now - run.updatedAt > KEEP_MS) {
      runs.delete(run.key);
      continue;
    }
    visible.push(publicRun(run));
  }
  return visible;
}

function publicRun(run) {
  return {
    id: run.threadId,
    kind: run.kind,
    title: run.title,
    phase: run.phase,
    userText: run.userText,
    text: run.text,
    steps: run.steps,
    a2ui: run.phase === "running" ? [] : run.a2ui,
    followups: run.phase === "running" ? [] : run.followups,
    chainId: run.chainId,
    error: run.error,
    updatedAt: run.updatedAt,
  };
}

function runKey(userId, threadId) {
  return `${userId}:${threadId}`;
}
