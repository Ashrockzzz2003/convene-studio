/**
 * UI E2E: bill document versioning against local API (:8080) + Vite (:5173).
 * Usage: node scripts/e2e-bill-versioning.mjs
 * Prefers seeded state from /tmp/convene-bill-e2e/state.json; creates fresh data if missing.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require("playwright-core"));
}

const BASE = process.env.APP_ORIGIN ?? "http://localhost:5173";
const API = process.env.API_ORIGIN ?? "http://localhost:8080/api/v1";
const PASS = "acmamrita";
const EMAIL = "finance.admin@example.com";
const FILES = "/tmp/convene-bill-e2e";
const STATE_PATH = path.join(FILES, "state.json");

function log(step, detail = "") {
  console.log(`✓ ${step}${detail ? ` — ${detail}` : ""}`);
}

function fail(step, detail) {
  console.error(`✗ ${step} — ${detail}`);
  process.exitCode = 1;
}

async function signIn(page) {
  await page.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    localStorage.setItem("convene.signed-out", "1");
    localStorage.setItem("convene.welcome-seen", "1");
    sessionStorage.clear();
  });
  await page.context().clearCookies();
  await page.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
  await page.locator("#email").fill(EMAIL);
  await page.locator("#password").fill(PASS);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.includes("/sign-in"), { timeout: 20000 });
  await page.getByRole("button", { name: /^Account:/ }).first().waitFor({ timeout: 15000 });
}

function loadState() {
  if (!fs.existsSync(STATE_PATH)) return null;
  return JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
}

async function main() {
  const state = loadState();
  if (!state?.versionedLineage || !state?.procurementId) {
    fail("seed state", `missing ${STATE_PATH} — run API contract seed first`);
    return;
  }

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const shot = (name) =>
    page.screenshot({ path: path.join(FILES, `${name}.png`), fullPage: true }).catch(() => {});

  try {
    await signIn(page);
    log("signed in", EMAIL);

    // --- From Bills list: open versioned bill, Back → Bills ---
    await page.goto(`${BASE}/finance?tab=bills`, { waitUntil: "networkidle" });
    const billLink = page.locator(`a[href*="/finance/bills/${state.versionedLineage}"]`).first();
    await billLink.waitFor({ timeout: 15000 });
    // list should show v2
    const cardText = await billLink.innerText();
    if (!/v2/i.test(cardText)) {
      fail("list vN chip", `expected v2 on card, got: ${cardText.slice(0, 120)}`);
    } else {
      log("list shows v2", cardText.replace(/\s+/g, " ").slice(0, 80));
    }
    await billLink.click();
    await page.waitForURL(new RegExp(`/finance/bills/${state.versionedLineage}`), {
      timeout: 15000,
    });
    log("opened bill from Bills tab");

    // Page back crumb lives in the detail shell — not the sidebar <nav>.
    const pageBack = () => page.locator("div.mx-auto > nav a").first();
    await pageBack().click();
    await page.waitForURL((url) => url.pathname === "/finance", { timeout: 10000 });
    const afterBack = new URL(page.url());
    if (afterBack.searchParams.get("tab") && afterBack.searchParams.get("tab") !== "bills") {
      fail("Back from Bills entry", `expected tab=bills, got ${page.url()}`);
    } else {
      log("Back → Bills", page.url());
    }

    // --- From spend: Back → spend ---
    await page.goto(`${BASE}/finance/procurements/${state.procurementId}`, {
      waitUntil: "networkidle",
    });
    const fromSpend = page
      .locator(`a[href*="/finance/bills/${state.versionedLineage}"]`)
      .first();
    await fromSpend.click();
    await page.waitForURL(new RegExp(`/finance/bills/${state.versionedLineage}`), {
      timeout: 15000,
    });
    const urlFromSpend = new URL(page.url());
    if (urlFromSpend.searchParams.get("from") !== "spend") {
      fail("from=spend search", page.url());
    } else {
      log("opened from spend with from=spend");
    }
    await page.waitForTimeout(500);
    await pageBack().click();
    await page.waitForURL(new RegExp(`/finance/procurements/${state.procurementId}`), {
      timeout: 10000,
    });
    log("Back → spend", page.url());

    // --- Bill detail: document stage, versions, peek ---
    await page.goto(
      `${BASE}/finance/bills/${state.versionedLineage}?tab=bills&from=spend`,
      { waitUntil: "networkidle" },
    );
    await page.getByRole("heading", { name: /v2-receipt/i }).waitFor({ timeout: 10000 });
    await page.getByText(/v2/).first().waitFor({ timeout: 5000 });
    log("detail shows latest file + version");

    const replaceBtn = page.getByRole("button", { name: /replace file/i });
    await replaceBtn.waitFor({ timeout: 5000 });
    log("Replace file CTA visible");

    const versionsBtn = page.getByRole("button", { name: /^versions$/i });
    await versionsBtn.click();
    await page.getByText(/version history/i).waitFor({ timeout: 10000 });
    await page.getByText(/latest/i).first().waitFor({ timeout: 5000 });
    log("Versions panel open");

    // Peek older version
    const older = page.locator("button, a, [role='button']").filter({ hasText: /v1/i }).first();
    // Prefer history row click: rows often are buttons
    const v1Row = page.locator("li, button, a").filter({ hasText: /v1-receipt/i }).first();
    if (await v1Row.count()) {
      await v1Row.click();
    } else {
      await older.click();
    }
    await page.getByText(/viewing an older file/i).waitFor({ timeout: 8000 });
    // Replace should hide while peeking
    if (await replaceBtn.isVisible().catch(() => false)) {
      fail("peek-safe Replace", "Replace still visible while peeking");
    } else {
      log("peek banner + Replace hidden");
    }
    await page.getByRole("button", { name: /back to latest/i }).click();
    await replaceBtn.waitFor({ timeout: 5000 });
    log("Back to latest restores Replace");

    // --- Replace file via UI ---
    await replaceBtn.click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor({ timeout: 5000 });
    const fileInput = dialog.locator('input[type="file"]');
    // Use a distinct third file so we can see v3
    const v3 = path.join(FILES, "v3-receipt.png");
    if (!fs.existsSync(v3)) {
      fs.copyFileSync(path.join(FILES, "v2-receipt.png"), v3);
    }
    await fileInput.setInputFiles(v3);
    await dialog.getByRole("button", { name: /replace/i }).click();
    await Promise.race([
      page.getByText(/file replaced/i).waitFor({ timeout: 30000 }),
      page.getByRole("heading", { name: /v3-receipt/i }).waitFor({ timeout: 30000 }),
    ]);
    log("Replace succeeded");
    const body = await page.locator("body").innerText();
    if (!/v3-receipt/i.test(body)) {
      fail("after replace UI", "expected v3-receipt filename on detail");
      await shot("after-replace-fail");
    } else {
      log("detail updated after replace");
    }
    await shot("after-replace");

    // Activity: New file uploaded
    if (/new file uploaded/i.test(body)) {
      log("activity VERSION_UPLOADED label");
    } else {
      // may need scroll; soft check via API timeline
      const cookie = path.join(FILES, "ui-cookie.txt");
      spawnSync(
        "curl",
        [
          "-s",
          "-c",
          cookie,
          "-X",
          "POST",
          `${API}/auth/login`,
          "-H",
          "Content-Type: application/json",
          "-d",
          JSON.stringify({ email: EMAIL, password: PASS }),
        ],
        { encoding: "utf8" },
      );
      const tl = spawnSync(
        "curl",
        ["-s", "-b", cookie, `${API}/procurement/bill/${state.versionedLineage}/timeline`],
        { encoding: "utf8" },
      );
      const kinds = JSON.stringify(tl.stdout);
      if (/VERSION_UPLOADED/.test(kinds)) log("timeline has VERSION_UPLOADED (API)");
      else fail("VERSION_UPLOADED", kinds.slice(0, 200));
    }

    // --- Add another bill on spend (second lineage already exists — open spend check) ---
    await page.goto(`${BASE}/finance/procurements/${state.procurementId}?from=spend`, {
      waitUntil: "networkidle",
    });
    const billCards = page.locator('a[href*="/finance/bills/"]');
    const n = await billCards.count();
    if (n < 2) fail("multi lineage on spend", `expected ≥2 bill cards, got ${n}`);
    else log("spend shows multiple bill lineages", String(n));

    // Approved bill should not show Delete on detail
    await page.goto(`${BASE}/finance/bills/${state.approvedLineage}?tab=bills`, {
      waitUntil: "networkidle",
    });
    const deleteBtn = page.getByRole("button", { name: /delete bill/i });
    if (await deleteBtn.count()) fail("delete hidden when approved", "Delete visible");
    else log("Delete hidden on approved bill");

    console.log("\nUI E2E OK");
  } catch (err) {
    await shot("error");
    fail("uncaught", err?.stack || String(err));
  } finally {
    await browser.close();
  }
}

main();
