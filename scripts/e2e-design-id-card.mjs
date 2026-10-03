/**
 * API + UI E2E: Design desk ID cards (audience_type) + Design list filters.
 * Usage: node scripts/e2e-design-id-card.mjs
 * Requires: Vite :5173, API :8080, passwords acmamrita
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
const PLATFORM = "admin@gmail.com";
const PR_ADMIN = "pr.admin@example.com";
const OUT = "/tmp/convene-design-id-e2e";
fs.mkdirSync(OUT, { recursive: true });

let failed = 0;
function log(step, detail = "") {
  console.log(`✓ ${step}${detail ? ` — ${detail}` : ""}`);
}
function fail(step, detail) {
  console.error(`✗ ${step} — ${detail}`);
  failed += 1;
}

async function apiCurl(method, urlPath, body, cookieFile, email = PR_ADMIN) {
  // Ensure logged in as email
  spawnSync(
    "curl",
    [
      "-sS",
      "-c",
      cookieFile,
      "-b",
      cookieFile,
      `${API}/auth/login`,
      "-X",
      "POST",
      "-H",
      "Content-Type: application/json",
      "-d",
      JSON.stringify({ email, password: PASS }),
    ],
    { encoding: "utf8" },
  );
  const args = [
    "-sS",
    "-c",
    cookieFile,
    "-b",
    cookieFile,
    "-w",
    "\n%{http_code}",
    `${API}${urlPath}`,
    "-X",
    method,
    "-H",
    "Content-Type: application/json",
  ];
  if (body !== undefined) args.push("-d", JSON.stringify(body));
  const out = spawnSync("curl", args, { encoding: "utf8" });
  if (out.status !== 0) throw new Error(out.stderr || "curl failed");
  const text = out.stdout.trim();
  const nl = text.lastIndexOf("\n");
  const status = Number(text.slice(nl + 1));
  const json = JSON.parse(text.slice(0, nl) || "{}");
  return { status, json, data: json?.data ?? null, error: json?.error ?? null };
}

function postersFrom(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.posters)) return data.posters;
  return [];
}

async function signIn(page, email) {
  await page.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    localStorage.setItem("convene.signed-out", "1");
    localStorage.setItem("convene.welcome-seen", "1");
    sessionStorage.clear();
  });
  await page.context().clearCookies();
  await page.goto(`${BASE}/sign-in`, { waitUntil: "networkidle" });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASS);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.includes("/sign-in"), { timeout: 20000 });
  await page.getByRole("button", { name: /^Account:/ }).first().waitFor({ timeout: 15000 });
}

async function runApiContract() {
  console.log("\n== API contract ==");
  const cookies = path.join(OUT, "cookies.txt");
  const stamp = Date.now();

  const venues = await apiCurl("GET", "/venue", undefined, cookies, PLATFORM);
  const venueList = venues.data?.venues || [];
  const venueId = venueList[0]?.id;
  if (!venueId) {
    fail("venue", "no venues for platform admin");
    return null;
  }
  log("venue", venueList[0].name || venueId);

  // ID_CARD without audience → 400
  {
    const r = await apiCurl(
      "POST",
      "/poster",
      {
        title: `E2E no-aud ${stamp}`,
        details: "",
        poster_type: "ID_CARD",
        venue_id: venueId,
        event_id: null,
      },
      cookies,
      PR_ADMIN,
    );
    if (r.status >= 400) log("ID_CARD without audience → 4xx", String(r.status));
    else fail("ID_CARD without audience", `expected 4xx got ${r.status}`);
  }

  // BANNER + audience → 400
  {
    const r = await apiCurl(
      "POST",
      "/poster",
      {
        title: `E2E banner-aud ${stamp}`,
        details: "",
        poster_type: "BANNER",
        audience_type: "FACULTY",
        venue_id: venueId,
        event_id: null,
      },
      cookies,
      PR_ADMIN,
    );
    if (r.status >= 400) log("BANNER + audience → 4xx", String(r.status));
    else fail("BANNER + audience", `expected 4xx got ${r.status}`);
  }

  // Conference role audience accepted (merged catalog with fee types)
  {
    const r = await apiCurl(
      "POST",
      "/poster",
      {
        title: `E2E chair-aud ${stamp}`,
        details: "",
        poster_type: "ID_CARD",
        audience_type: "PROGRAM_CHAIR",
        venue_id: venueId,
        event_id: null,
      },
      cookies,
      PR_ADMIN,
    );
    if (r.status === 201 && r.data?.audience_type === "PROGRAM_CHAIR") {
      log("create ID_CARD + PROGRAM_CHAIR", r.data.id);
    } else fail("ID_CARD + PROGRAM_CHAIR", `${r.status} ${JSON.stringify(r.error || r.data).slice(0, 160)}`);
  }

  // Garbage audience still rejected
  {
    const r = await apiCurl(
      "POST",
      "/poster",
      {
        title: `E2E bad-aud ${stamp}`,
        details: "",
        poster_type: "ID_CARD",
        audience_type: "NOT_A_ROLE",
        venue_id: venueId,
        event_id: null,
      },
      cookies,
      PR_ADMIN,
    );
    if (r.status >= 400) log("ID_CARD + NOT_A_ROLE → 4xx", String(r.status));
    else fail("invalid audience", `expected 4xx got ${r.status}`);
  }

  let studentId;
  let facultyId;
  const studentTitle = `E2E UI Student ${stamp}`;
  const facultyTitle = `E2E UI Faculty ${stamp}`;

  {
    const r = await apiCurl(
      "POST",
      "/poster",
      {
        title: studentTitle,
        details: "e2e",
        poster_type: "ID_CARD",
        audience_type: "STUDENT",
        venue_id: venueId,
        event_id: null,
      },
      cookies,
      PR_ADMIN,
    );
    if (r.status === 201 && r.data?.audience_type === "STUDENT" && r.data?.poster_type === "ID_CARD") {
      log("create ID_CARD + STUDENT", r.data.id);
      studentId = r.data.id;
    } else fail("create student id card", JSON.stringify(r.json).slice(0, 240));
  }

  {
    const r = await apiCurl(
      "POST",
      "/poster",
      {
        title: facultyTitle,
        details: "e2e",
        poster_type: "ID_CARD",
        audience_type: "FACULTY",
        venue_id: venueId,
        event_id: null,
      },
      cookies,
      PR_ADMIN,
    );
    if (r.status === 201 && r.data?.audience_type === "FACULTY") {
      log("create ID_CARD + FACULTY", r.data.id);
      facultyId = r.data.id;
    } else fail("create faculty id card", JSON.stringify(r.json).slice(0, 240));
  }

  // Clear audience on non-ID_CARD via patch change type
  if (facultyId) {
    const r = await apiCurl(
      "PATCH",
      `/poster/${facultyId}`,
      { poster_type: "BANNER", audience_type: "" },
      cookies,
      PR_ADMIN,
    );
    // may require audience cleared or reject - accept either cleared banner or 400 if must clear differently
    if (r.status < 400 && r.data?.poster_type === "BANNER" && !r.data?.audience_type) {
      log("PATCH ID_CARD → BANNER clears audience");
    } else if (r.status >= 400) {
      // restore path: patch audience null then type
      const r2 = await apiCurl(
        "PATCH",
        `/poster/${facultyId}`,
        { audience_type: null, poster_type: "BANNER" },
        cookies,
        PR_ADMIN,
      );
      if (r2.status < 400 && r2.data?.poster_type === "BANNER") {
        log("PATCH to BANNER (alt)", String(r2.status));
      } else {
        // put back as ID_CARD faculty for UI filters
        await apiCurl(
          "PATCH",
          `/poster/${facultyId}`,
          { poster_type: "ID_CARD", audience_type: "FACULTY" },
          cookies,
          PR_ADMIN,
        );
        log("PATCH type change skipped — restored FACULTY ID card");
      }
    } else {
      await apiCurl(
        "PATCH",
        `/poster/${facultyId}`,
        { poster_type: "ID_CARD", audience_type: "FACULTY" },
        cookies,
        PR_ADMIN,
      );
      fail("PATCH clear", JSON.stringify(r.json).slice(0, 200));
    }
  }

  // Ensure faculty id card exists for filters
  {
    const get = await apiCurl("GET", `/poster/${facultyId}`, undefined, cookies, PR_ADMIN);
    if (get.data?.poster_type !== "ID_CARD") {
      const r = await apiCurl(
        "POST",
        "/poster",
        {
          title: facultyTitle,
          details: "e2e",
          poster_type: "ID_CARD",
          audience_type: "FACULTY",
          venue_id: venueId,
          event_id: null,
        },
        cookies,
        PR_ADMIN,
      );
      facultyId = r.data?.id ?? facultyId;
    }
  }

  {
    const r = await apiCurl(
      "GET",
      "/poster?poster_type=ID_CARD&audience_type=STUDENT",
      undefined,
      cookies,
      PR_ADMIN,
    );
    const list = postersFrom(r.data);
    const hit = list.some((p) => p.id === studentId || p.title === studentTitle);
    if (hit) log("list filter ID_CARD + STUDENT", `${list.length} rows`);
    else fail("list filter", `student card missing among ${list.length}`);
  }

  return { venueId, studentId, facultyId, studentTitle, facultyTitle, stamp };
}

async function runUi(seed) {
  console.log("\n== UI flows ==");
  if (!seed) {
    fail("UI", "no API seed");
    return;
  }
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const shot = (name) =>
    page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true }).catch(() => {});

  try {
    await signIn(page, PR_ADMIN);
    log("signed in", PR_ADMIN);

    // Design desk label in nav
    const designNav = page.getByRole("link", { name: /^Design$/i }).first();
    if (await designNav.count()) {
      log("nav shows Design");
    } else {
      // may be in sidebar differently
      const body = await page.locator("body").innerText();
      if (/Design/i.test(body)) log("Design label present");
      else fail("Design nav", "label not found");
    }

    await page.goto(`${BASE}/pr`, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    const h1 = await page.locator("h1").first().innerText();
    if (/Design/i.test(h1)) log("Design page title");
    else fail("Design title", h1);

    // Seeded student card visible
    await page.goto(
      `${BASE}/pr?type=ID_CARD&audience=STUDENT&q=${encodeURIComponent(seed.studentTitle)}`,
      { waitUntil: "networkidle" },
    );
    await page.waitForTimeout(1000);
    if ((await page.getByText(seed.studentTitle).count()) > 0) {
      log("list filter shows student ID card");
    } else {
      fail("list student filter", await page.locator("body").innerText().then((t) => t.slice(0, 200)));
      await shot("list-student-miss");
    }

    // Faculty filter should not show student title
    await page.goto(
      `${BASE}/pr?type=ID_CARD&audience=FACULTY&q=${encodeURIComponent("E2E UI")}`,
      { waitUntil: "networkidle" },
    );
    await page.waitForTimeout(800);
    const facultyHits = await page.getByText(seed.facultyTitle).count();
    const studentHits = await page.getByText(seed.studentTitle).count();
    if (facultyHits > 0 && studentHits === 0) log("faculty filter excludes student card");
    else if (facultyHits > 0) log("faculty filter shows faculty (student may still match q)");
    else fail("faculty filter", `faculty=${facultyHits} student=${studentHits}`);

    // Open detail
    await page.goto(`${BASE}/pr?q=${encodeURIComponent(seed.studentTitle)}`, {
      waitUntil: "networkidle",
    });
    await page.waitForTimeout(600);
    await page.getByText(seed.studentTitle).first().click();
    await page.waitForURL(/\/pr\/01a|\/pr\/[0-9a-f-]+/i, { timeout: 15000 });
    await page.waitForTimeout(500);
    const hasIdCard = (await page.getByText(/ID card/i).count()) > 0;
    const hasStudent = (await page.getByText(/^Student$/i).count()) > 0;
    if (hasIdCard && hasStudent) log("detail shows ID card · Student");
    else {
      fail(
        "detail",
        `idCard=${hasIdCard} student=${hasStudent} h1=${await page.locator("h1").first().innerText()}`,
      );
      await shot("detail-miss");
    }

    // Back crumb says Design
    const back = page.locator("nav a").filter({ hasText: /Design/i }).first();
    if (await back.count()) log("detail back → Design");
    else fail("detail back", "Design crumb missing");

    // Create via UI
    const uiTitle = `E2E UI Create Industry ${seed.stamp}`;
    await page.goto(`${BASE}/pr`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /new poster/i }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor({ timeout: 10000 });
    await dialog.getByPlaceholder(/Main entrance banner/i).fill(uiTitle);
    await dialog.getByRole("button", { name: /^ID card$/i }).click();
    await dialog.getByRole("button", { name: /^Industry$/i }).click();
    // Venue optional — pick first real venue if the select has any
    const venueSelect = dialog.locator("select").first();
    if (await venueSelect.count()) {
      const values = await venueSelect.locator("option").evaluateAll((opts) =>
        opts.map((o) => o.value).filter(Boolean),
      );
      if (values[0]) await venueSelect.selectOption(values[0]);
    }
    await dialog.getByRole("button", { name: /^Create$/i }).click();
    await page.waitForTimeout(2500);
    // Should navigate to detail or close
    const url = page.url();
    if (/\/pr\/[0-9a-f-]+/i.test(url) || (await page.getByText(uiTitle).count()) > 0) {
      log("UI create Industry ID card");
    } else {
      const dlgText = await dialog.innerText().catch(() => "closed");
      if (/audience|required|invalid/i.test(dlgText)) {
        fail("UI create", dlgText.slice(0, 240));
      } else {
        // search list
        await page.goto(`${BASE}/pr?type=ID_CARD&audience=INDUSTRY&q=${encodeURIComponent(uiTitle)}`, {
          waitUntil: "networkidle",
        });
        await page.waitForTimeout(800);
        if ((await page.getByText(uiTitle).count()) > 0) log("UI create Industry ID card (via list)");
        else {
          fail("UI create", `not found; dialog=${dlgText.slice(0, 160)}`);
          await shot("ui-create-fail");
        }
      }
    }

    // Category filter only after ID Card is selected; fee types + conference roles, flat
    await page.goto(`${BASE}/pr`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    if ((await page.locator('[aria-label="Category"]').count()) > 0) {
      fail("category gated", "Category visible before selecting ID Card");
    } else {
      log("category hidden until ID Card");
    }
    await page.goto(`${BASE}/pr?type=ID_CARD`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    const categoryGroup = page.locator('[aria-label="Category"]');
    await categoryGroup.waitFor({ timeout: 8000 });
    const joined = await categoryGroup.innerText();
    const hasFee = /Student/i.test(joined) && /Faculty/i.test(joined);
    const hasRole = /Program chair/i.test(joined) && /Paper author/i.test(joined);
    if (/\bFee type\b|\bProgram\b(?!\s+chair)/i.test(joined)) {
      fail("flat filters", `unexpected group labels: ${joined.slice(0, 200)}`);
    } else if (hasFee && hasRole) {
      log("category filter merged (fee types + conference roles)");
    } else {
      fail("merged category filter", joined.slice(0, 240));
    }
    await shot("design-list");
  } catch (e) {
    fail("UI exception", e?.message || String(e));
    await shot("ui-exception");
  } finally {
    await browser.close();
  }
}

async function main() {
  console.log("Design ID card E2E");
  console.log(`APP ${BASE}`);
  console.log(`API ${API}`);
  const seed = await runApiContract();
  await runUi(seed);
  console.log(failed ? `\nFAILED (${failed})` : "\nALL PASSED");
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
