/**
 * UI login matrix: every demo org×role (+ platform + guests) through /sign-in.
 * Usage: bunx playwright test is not used — run with:
 *   node --experimental-strip-types is N/A; use:
 *   npx playwright install chromium && node scripts/e2e-login-matrix.mjs
 * Requires: Vite on :5173, API on :8080, passwords pinned to acmamrita.
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require("playwright-core"));
}

const BASE = process.env.APP_ORIGIN ?? "http://localhost:5173";
const PASS = "acmamrita";

const SLUGS = [
  "hall",
  "transport",
  "accommodation",
  "pr",
  "design",
  "finance",
  "food",
  "sponsor",
];

const VENUE = new Set(["hall", "food", "pr", "design", "sponsor"]);

/** Mirrors `visibleDesks` in src/lib/access.ts */
function expectedDesks(kind, slug, role) {
  if (kind === "platform") return ["Hub", "Transport", "Stay", "Finance", "Design"];
  if (kind === "guest") return [];
  const desks = [];
  // Work is members-only.
  if (role === "member") desks.push("Work");
  if (role === "admin" && VENUE.has(slug)) desks.push("Hub");
  if (slug === "transport") desks.push("Transport");
  if (slug === "accommodation") desks.push("Stay");
  // Any desk membership opens Finance.
  desks.push("Finance");
  // Design nav requires pr vertical membership (or platform); venue desks open Design via Hub filters.
  if (slug === "pr") desks.push("Design");
  return desks;
}

function expectedPath(kind, slug, role) {
  if (kind === "platform") return /^\/hub/;
  if (kind === "guest") return /^\/home/;
  if (role === "member") return /^\/staff\/work/;
  if (slug === "transport") return /^\/transport/;
  if (slug === "accommodation") return /^\/stay/;
  if (slug === "finance") return /^\/finance/;
  if (VENUE.has(slug)) return /^\/hub/;
  // design/food/sponsor already covered by VENUE; leftover verticals
  if (slug === "pr") return /^\/pr/;
  return /^\/home/;
}

const ACCOUNTS = [
  {
    email: "admin@gmail.com",
    kind: "platform",
    expectPath: expectedPath("platform"),
    expectNav: expectedDesks("platform"),
  },
  {
    email: "alice.guest@example.com",
    kind: "guest",
    expectPath: expectedPath("guest"),
    expectNav: expectedDesks("guest"),
  },
  ...SLUGS.flatMap((slug) =>
    ["admin", "member"].map((role) => ({
      email: `${slug}.${role}@example.com`,
      kind: `${slug}:${role}`,
      slug,
      expectPath: expectedPath("vertical", slug, role),
      expectNav: expectedDesks("vertical", slug, role),
    })),
  ),
];

async function clearSession(page) {
  await page.goto(`${BASE}/sign-in`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    localStorage.setItem("convene.signed-out", "1");
    localStorage.setItem("convene.welcome-seen", "1");
    sessionStorage.clear();
  });
  await page.context().clearCookies();
}

async function signIn(page, email) {
  await page.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASS);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.includes("/sign-in") && url.pathname !== "/", {
    timeout: 20000,
  });
  // Shell mounts after session resolves.
  await page.getByRole("button", { name: /^Account:/ }).first().waitFor({ timeout: 10000 });
}

async function deskNavLabels(page) {
  const nav = page.locator('aside nav[aria-label="Desks"]');
  if (!(await nav.count())) return [];
  await nav.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  return (await nav.locator("a").allTextContents())
    .map((t) => t.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((t) => t.replace(/\s*Early access$/i, "").trim());
}

async function signOut(page) {
  const trigger = page.getByRole("button", { name: /^Account:/ });
  if (await trigger.count()) {
    await trigger.first().click();
    await page.getByRole("menuitem", { name: /sign out/i }).click();
    await page.waitForURL(/sign-in/, { timeout: 10000 });
  }
  await clearSession(page);
}

const results = [];
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
});
const page = await context.newPage();

for (const account of ACCOUNTS) {
  const row = { ...account, ok: false, path: "", nav: [], error: "" };
  try {
    await clearSession(page);
    await signIn(page, account.email);
    const path = new URL(page.url()).pathname;
    row.path = path;
    row.nav = await deskNavLabels(page);

    if (!account.expectPath.test(path)) {
      row.error = `path ${path} !~ ${account.expectPath}`;
      row.ok = false;
    } else {
      const missing = account.expectNav.filter(
        (label) => !row.nav.some((n) => n === label || n.startsWith(label)),
      );
      const extra = row.nav.filter(
        (n) => !account.expectNav.some((label) => n === label || n.startsWith(label)),
      );
      if (missing.length || extra.length) {
        row.error = [
          missing.length ? `missing ${missing.join(",")}` : null,
          extra.length ? `extra ${extra.join(",")}` : null,
          `nav=[${row.nav.join("|")}]`,
        ]
          .filter(Boolean)
          .join("; ");
        row.ok = false;
      } else {
        row.ok = true;
      }
    }

    await signOut(page);
  } catch (e) {
    row.error = String(e?.message ?? e).split("\n")[0];
    row.ok = false;
    await clearSession(page).catch(() => {});
  }
  results.push(row);
  console.log(
    `${row.ok ? "PASS" : "FAIL"}  ${account.kind.padEnd(22)}  ${account.email.padEnd(40)}  → ${row.path || "—"}  ${row.error}`,
  );
}

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log("\n── summary ──");
console.log(`total ${results.length}  pass ${results.length - failed.length}  fail ${failed.length}`);
if (failed.length) process.exitCode = 1;
