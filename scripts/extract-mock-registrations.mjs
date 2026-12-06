#!/usr/bin/env node
/** Fallback fixture: scrape done registrants from src/lib/users/api.ts (mock API only). */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "src/lib/users/api.ts"), "utf8");

const objects = [...source.matchAll(/\{\s*email:\s*"([^"]+)"[\s\S]*?name:\s*"([^"]+)"[\s\S]*?category:\s*"([^"]*)"[\s\S]*?affiliation:\s*"([^"]*)"[\s\S]*?status:\s*"([^"]+)"/g)];

const done = [];
for (const match of objects) {
  const [, email, name, category, affiliation, status] = match;
  if (status !== "done") continue;
  done.push({ name, email, category, affiliation, status });
}

if (done.length === 0) {
  console.error("No done mock registrations found.");
  process.exit(1);
}

const out = join(root, "fixtures/registrations.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(done, null, 2)}\n`);
console.log(`Wrote ${done.length} mock registrations to ${out}`);