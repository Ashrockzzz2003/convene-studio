#!/usr/bin/env node
/**
 * Export done registrations from the hosted Convene API.
 * Usage:
 *   CONVENE_SESSION=<cookie value> node scripts/export-registrations.mjs --limit 50
 *   node scripts/export-registrations.mjs --cookie <value> --out fixtures/registrations.json
 *
 * Reads CONVENE_API_ORIGIN from .env.local when present.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function readEnvLocal() {
  try {
    const raw = readFileSync(join(root, ".env.local"), "utf8");
    const env = {};
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
      const index = trimmed.indexOf("=");
      env[trimmed.slice(0, index).trim()] = trimmed
        .slice(index + 1)
        .trim()
        .replace(/^["']|["']$/g, "");
    }
    return env;
  } catch {
    return {};
  }
}

function parseArgs(argv) {
  const options = { limit: 50, out: join(root, "fixtures/registrations.json"), status: "done", cookie: "" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--limit" && argv[index + 1]) options.limit = Number(argv[++index]);
    else if (arg === "--out" && argv[index + 1]) options.out = argv[++index];
    else if (arg === "--status" && argv[index + 1]) options.status = argv[++index];
    else if (arg === "--cookie" && argv[index + 1]) options.cookie = argv[++index];
    else if (arg === "--help" || arg === "-h") {
      console.log(`Usage: CONVENE_SESSION=… node scripts/export-registrations.mjs [--limit 50] [--out fixtures/registrations.json]`);
      process.exit(0);
    }
  }
  return options;
}

const env = readEnvLocal();
const options = parseArgs(process.argv.slice(2));
const origin = process.env.CONVENE_API_ORIGIN || env.CONVENE_API_ORIGIN;
const session = options.cookie || process.env.CONVENE_SESSION || "";

if (!origin) {
  console.error("CONVENE_API_ORIGIN is missing (.env.local or env).");
  process.exit(1);
}
if (!session) {
  console.error("Set CONVENE_SESSION or pass --cookie with the convene_session cookie value.");
  process.exit(1);
}

const url = new URL("/api/v1/users/registrations", origin);
if (options.status) url.searchParams.set("status", options.status);

const response = await fetch(url, {
  headers: {
    Accept: "application/json",
    Cookie: `convene_session=${session}`,
  },
});

if (!response.ok) {
  console.error(`Export failed: HTTP ${response.status}`);
  process.exit(1);
}

const body = await response.json();
const list = body?.data?.registrations ?? body?.registrations ?? [];
const picked = list.slice(0, Math.max(1, options.limit));

mkdirSync(dirname(options.out), { recursive: true });
writeFileSync(options.out, `${JSON.stringify(picked, null, 2)}\n`);

console.log(`Wrote ${picked.length} registrations to ${options.out}`);