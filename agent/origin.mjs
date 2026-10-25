import { AsyncLocalStorage } from "node:async_hooks";

const store = new AsyncLocalStorage();

const ALLOWED = new Set([
  "https://convene-api-u4i6xemyda-uc.a.run.app",
  "https://convene-api-prod-296465730011.us-central1.run.app",
]);

const FALLBACK = "https://convene-api-u4i6xemyda-uc.a.run.app";

/** Run a request against one Convene API. Dev and prod share this process. */
export function withApiOrigin(origin, fn) {
  return store.run(origin, fn);
}

/** The API for the request in progress, or the process default. */
export function apiOrigin() {
  return normalize(store.getStore() || process.env.CONVENE_API_ORIGIN || FALLBACK);
}

/** Trust the header only when it names a known Convene API. */
export function originFromRequest(req) {
  const header = req.headers["x-convene-api-origin"];
  const value = Array.isArray(header) ? header[0] : header;
  const normalized = normalize(value);
  if (ALLOWED.has(normalized)) return normalized;
  return apiOrigin();
}

function normalize(value) {
  return String(value || "")
    .trim()
    .replace(/\/$/, "");
}
