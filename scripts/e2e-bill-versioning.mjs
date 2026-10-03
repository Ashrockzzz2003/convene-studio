/**
 * UI E2E: bill document versioning against local API (:8080) + Vite (:5173).
 * Usage: node scripts/e2e-bill-versioning.mjs
 * Prefers seeded state from /tmp/convene-bill-e2e/state.json; syncs live version from API.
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
const COOKIE = path.join(FILES, "ui-cookie.txt");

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

function apiLogin() {
  spawnSync(
    "curl",
    [
      "-s",
      "-c",
      COOKIE,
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
}

function apiGet(urlPath) {
  const r = spawnSync("curl", ["-s", "-b", COOKIE, `${API}${urlPath}`], {
    encoding: "utf8",
  });
  try {
    return JSON.parse(r.stdout || "{}");
  } catch {
    return {};
  }
}

function syncLiveBill(state) {
  apiLogin();
  const wrap = apiGet(`/procurement/bill/${state.versionedLineage}`);
  const bill = wrap.data ?? wrap;
  if (!bill?.id) {
    fail("API sync", `bill ${state.versionedLineage} not found`);
    return null;
  }
  const next = {
    ...state,
    versionedFile: bill.file_name ?? state.versionedFile,
    versionedStatus: bill.status ?? state.versionedStatus,
    version: bill.version ?? state.version ?? 1,
  };
  fs.writeFileSync(STATE_PATH, JSON.stringify(next, null, 2));
  return next;
}

async function main() {
  let state = loadState();
  if (!state?.versionedLineage || !state?.procurementId) {
    fail("seed state", `missing ${STATE_PATH} — run API contract seed first`);
    return;
  }

  state = syncLiveBill(state);
  if (!state) return;

  const currentVersion = Number(state.version) || 1;
  const currentFile = state.versionedFile || `v${currentVersion}-receipt.png`;
  const nextVersion = currentVersion + 1;
  const nextFile = `v${nextVersion}-receipt.png`;
  const nextPath = path.join(FILES, nextFile);
  if (!fs.existsSync(nextPath)) {
    const src = path.join(FILES, "v2-receipt.png");
    fs.copyFileSync(fs.existsSync(src) ? src : path.join(FILES, "v1-receipt.png"), nextPath);
  }

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const shot = (name) =>
    page.screenshot({ path: path.join(FILES, `${name}.png`), fullPage: true }).catch(() => {});

  try {
    await signIn(page);
    log("signed in", EMAIL);
    log("live bill", `${currentFile} · v${currentVersion} · ${state.versionedStatus}`);

    // --- From Bills list: open versioned bill, Back → Bills ---
    await page.goto(`${BASE}/finance?tab=bills`, { waitUntil: "networkidle" });
    const billLink = page.locator(`a[href*="/finance/bills/${state.versionedLineage}"]`).first();
    await billLink.waitFor({ timeout: 15000 });
    const cardText = await billLink.innerText();
    const versionRe = new RegExp(`v${currentVersion}`, "i");
    if (currentVersion > 1 && !versionRe.test(cardText)) {
      fail("list vN chip", `expected v${currentVersion} on card, got: ${cardText.slice(0, 120)}`);
    } else {
      log(`list shows v${currentVersion}`, cardText.replace(/\s+/g, " ").slice(0, 80));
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

    // --- Spend → bills carousel → detail (from=spendBills) ---
    await page.goto(`${BASE}/finance/procurements/${state.procurementId}`, {
      waitUntil: "networkidle",
    });
    const viewBills = page.getByRole("link", { name: /view \d+ bills?/i }).first();
    await viewBills.waitFor({ timeout: 15000 });
    await viewBills.click();
    await page.waitForURL(
      new RegExp(`/finance/procurements/${state.procurementId}/bills`),
      { timeout: 15000 },
    );
    log("opened spend bills carousel");

    const fromSpend = page
      .locator(`a[href*="/finance/bills/${state.versionedLineage}"]`)
      .first();
    await fromSpend.waitFor({ timeout: 15000 });
    await fromSpend.click();
    await page.waitForURL(new RegExp(`/finance/bills/${state.versionedLineage}`), {
      timeout: 15000,
    });
    const urlFromSpend = new URL(page.url());
    if (urlFromSpend.searchParams.get("from") !== "spendBills") {
      fail("from=spendBills search", page.url());
    } else {
      log("opened from carousel with from=spendBills");
    }
    await page.waitForTimeout(500);
    await pageBack().click();
    await page.waitForURL(
      new RegExp(`/finance/procurements/${state.procurementId}/bills`),
      { timeout: 10000 },
    );
    log("Back → spend bills", page.url());

    // --- Bill detail: document stage, versions, peek ---
    await page.goto(
      `${BASE}/finance/bills/${state.versionedLineage}?tab=bills&from=spendBills`,
      { waitUntil: "networkidle" },
    );
    const fileHeading = new RegExp(currentFile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    await page.getByRole("heading", { name: fileHeading }).waitFor({ timeout: 10000 });
    await page.getByText(versionRe).first().waitFor({ timeout: 5000 });
    log("detail shows latest file + version");

    const replaceBtn = page.getByRole("button", { name: /replace file/i });
    await replaceBtn.waitFor({ timeout: 5000 });
    log("Replace file CTA visible");

    const versionsBtn = page.getByRole("button", { name: /^versions$/i });
    await versionsBtn.click();
    await page.getByText(/version history/i).waitFor({ timeout: 10000 });
    await page.getByText(/latest/i).first().waitFor({ timeout: 5000 });
    log("Versions panel open");

    // Peek older version (v1 if still present)
    const older = page.locator("button, a, [role='button']").filter({ hasText: /v1/i }).first();
    const v1Row = page.locator("li, button, a").filter({ hasText: /v1-receipt/i }).first();
    if (await v1Row.count()) {
      await v1Row.click();
    } else {
      await older.click();
    }
    await page.getByText(/viewing an older file/i).waitFor({ timeout: 8000 });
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
    await fileInput.setInputFiles(nextPath);
    await dialog.getByRole("button", { name: /replace/i }).click();
    const nextFileRe = new RegExp(nextFile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    await Promise.race([
      page.getByText(/file replaced/i).waitFor({ timeout: 30000 }),
      page.getByRole("heading", { name: nextFileRe }).waitFor({ timeout: 30000 }),
    ]);
    log("Replace succeeded");
    const body = await page.locator("body").innerText();
    if (!nextFileRe.test(body)) {
      fail("after replace UI", `expected ${nextFile} on detail`);
      await shot("after-replace-fail");
    } else {
      log("detail updated after replace");
    }
    await shot("after-replace");

    // Persist live state for the next run
    fs.writeFileSync(
      STATE_PATH,
      JSON.stringify(
        {
          ...state,
          versionedFile: nextFile,
          versionedStatus: "DRAFT",
          version: nextVersion,
        },
        null,
        2,
      ),
    );

    // Activity: New file uploaded
    if (/new file uploaded/i.test(body)) {
      log("activity VERSION_UPLOADED label");
    } else {
      apiLogin();
      const tl = apiGet(`/procurement/bill/${state.versionedLineage}/timeline`);
      const kinds = JSON.stringify(tl);
      if (/VERSION_UPLOADED/.test(kinds)) log("timeline has VERSION_UPLOADED (API)");
      else fail("VERSION_UPLOADED", kinds.slice(0, 200));
    }

    // --- Multi lineage on spend bills page ---
    await page.goto(`${BASE}/finance/procurements/${state.procurementId}/bills`, {
      waitUntil: "networkidle",
    });
    const billCards = page.locator('a[href*="/finance/bills/"]');
    const n = await billCards.count();
    if (n < 2) fail("multi lineage on spend", `expected ≥2 bill cards, got ${n}`);
    else log("spend bills shows multiple lineages", String(n));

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
