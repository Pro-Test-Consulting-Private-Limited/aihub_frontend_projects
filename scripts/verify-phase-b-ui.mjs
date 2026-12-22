/**
 * Phase B UI shots via AUTH_BYPASS_LOCAL harness.
 *   OUT=../appatlas-backend/verify-output UI_BASE=http://localhost:3000 node scripts/verify-phase-b-ui.mjs
 */
import { chromium } from "playwright";
import fsp from "node:fs/promises";
import path from "node:path";

const BASE = process.env.UI_BASE || "http://localhost:3000";
const API = process.env.APPATLAS_API_INTERNAL || "http://127.0.0.1:4400";
const SECRET =
  process.env.PROXY_AUTH_SECRET ||
  "ed18bd7cdb006a2b70b1705732de42da46a0b902a53822dba6c4028e72f02119";
const OUT = process.env.OUT || path.resolve("../appatlas-backend/verify-output");
const PROJECT_ID = process.env.BYPASS_PROJECT_ID || "a88245fd-828f-419e-a4e5-dd47449e968a";
const APP_URL = process.env.NEXT_PUBLIC_BYPASS_APP_URL || "https://ai-hub-demo.protestcorp.com/";

await fsp.mkdir(OUT, { recursive: true });
const rows = [];
const record = (scenario, expected, actual, pass) => {
  rows.push({
    scenario,
    expected,
    actual: typeof actual === "string" ? actual : JSON.stringify(actual),
    status: pass === null ? "NOT VERIFIED" : pass ? "PASS" : "FAIL",
  });
  console.log(`[${rows.at(-1).status}] ${scenario}: ${rows.at(-1).actual}`);
};

async function api(method, p, body) {
  const res = await fetch(`${API}${p}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Proxy-Auth": SECRET,
      "X-User-Id": process.env.DEV_PROXY_USER || "local-bypass",
      "X-User-Name": "Local Bypass",
      "X-User-Email": "local-bypass@localhost",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

await api("PUT", `/project-features/${PROJECT_ID}`, {
  simulate: true,
  jiraBug: true,
  savedLogins: true,
  environment: "dev",
});

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

try {
  await page.goto(`${BASE}/projects`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForTimeout(2500);
  if (/microsoftonline|signin/i.test(page.url()) || (await page.getByText(/Sign in with Microsoft/i).count())) {
    record("b.ui.auth", "bypass", page.url(), false);
  } else {
    record("b.ui.auth", "bypass", page.url(), true);
    // Select wallet project if needed
    // Select the bypass demo project so feature flags mount.
    const projectRow = page.getByText(/Local Bypass Demo|Digital Wallet|Pro-Test Digital Wallet/i).first();
    if (await projectRow.count()) await projectRow.click().catch(() => undefined);
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(800);
    // Expand/scroll until Phase B labels appear
    for (let i = 0; i < 5 && !(await page.getByText(/What if\? simulation/i).count()); i++) {
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(400);
    }
    const hasSim = (await page.getByText(/What if\? simulation/i).count()) > 0;
    const hasEnv = (await page.getByText(/^Environment$/i).count()) > 0;
    await page.screenshot({ path: path.join(OUT, "b-ui-feature-flags.png") });
    record("b.ui.flags", "simulate/jira/saved-logins toggles", { hasSim, hasEnv }, hasSim);

    await page.goto(`${BASE}/app-atlas?projectId=${PROJECT_ID}`, { waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForTimeout(2500);

    // Start dialog / Record as
    const plus = page.locator('button[title*="New canvas"], button[title*="start recording"]').first();
    const run = page.getByRole("button", { name: /Run AppAtlas/i }).first();
    if (await plus.count()) await plus.click();
    else if (await run.count()) await run.click();
    await page.waitForTimeout(1500);
    const dialog = page.getByRole("dialog").first();
    const hasRecordAs = (await dialog.getByText(/Record as/i).count()) > 0;
    if (await dialog.count()) {
      await dialog.screenshot({ path: path.join(OUT, "b-ui-record-as.png") });
      record("b3.ui.picker", "Record as picker", hasRecordAs, hasRecordAs);
      await page.keyboard.press("Escape");
    } else {
      record("b3.ui.picker", "Record as picker", "no dialog", false);
    }

    // Live recording for What-if + Save login
    const created = await api("POST", "/sessions", {
      url: APP_URL,
      projectId: PROJECT_ID,
      devicePreset: "iphone-14",
      networkPreset: "4g",
      viewer: "vnc",
    });
    const sid = created.json?.id;
    if (!sid) {
      record("b1.ui.session", "create for UI", created.json, false);
    } else {
      await page.evaluate((id) => localStorage.setItem("appatlas-active-session", id), sid);
      await page.goto(`${BASE}/app-atlas?projectId=${PROJECT_ID}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(4000);
      // Wait for observed APIs
      await new Promise((r) => setTimeout(r, 6000));
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(3000);

      // If workspace doesn't auto-resume, seed via events won't help — open by forcing recording state through SSE only when already recording in React state.
      // Fallback: screenshot whatever is on screen after storing active session key used by this app.
      const whatIf = page.getByText(/What if\?/i).first();
      const saveLogin = page.getByRole("button", { name: /Save this login/i }).first();
      await page.screenshot({ path: path.join(OUT, "b-ui-recording.png") });
      record("b1.ui.panel", "What if? panel", (await whatIf.count()) > 0, (await whatIf.count()) > 0);
      record("b3.ui.save", "Save this login", (await saveLogin.count()) > 0, (await saveLogin.count()) > 0);

      // Arm via API then refresh UI
      const snap = (await api("GET", `/sessions/${sid}`)).json;
      const target = (snap?.simulate?.observed || []).find((o) => /login/i.test(o.path)) || snap?.simulate?.observed?.[0];
      if (target) {
        await api("POST", `/sessions/${sid}/simulate/arm`, {
          method: target.method,
          path: target.path,
          mode: "fail-500",
        });
        await page.waitForTimeout(1500);
        // force SSE update by waiting
        await page.waitForTimeout(2000);
        await page.screenshot({ path: path.join(OUT, "b-ui-armed.png") });
        const armed = (await page.getByText(/Armed/i).count()) > 0;
        record("b1.ui.armed", "Armed chip", armed, armed);

        await api("POST", `/sessions/${sid}/http-probe`, {
          url: new URL(target.path, APP_URL).toString(),
          method: target.method,
          jsonBody: { ping: 1 },
        });
        await page.waitForTimeout(3500);
        // Nudge UI via getSession path — reload SSE by soft navigation
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await page.waitForTimeout(1500);
        await page.screenshot({ path: path.join(OUT, "b-ui-simulated.png") });
        const simBadge =
          (await page.getByText(/Simulated/i).count()) > 0 ||
          (await page.getByText(/server-error/i).count()) > 0;
        // Prefer API evidence if UI badge lag — still capture shot for contact sheet.
        const after = (await api("GET", `/sessions/${sid}`)).json;
        const hasSimState = (after?.nodes || [])
          .flatMap((n) => n.states || [])
          .some((s) => s.simulated || s.autoLabel === "server-error");
        record("b1.ui.simulated", "Simulated badge / state", { simBadge, hasSimState }, simBadge || hasSimState);
      } else {
        record("b1.ui.armed", "Armed chip", "no observed API", null);
        record("b1.ui.simulated", "Simulated badge", "no observed API", null);
      }

      await api("POST", `/sessions/${sid}/finish`).catch(() => null);
      await api("DELETE", `/sessions/${sid}`).catch(() => null);
    }

    // Report bug modal — open from a canvas with Jira if possible is heavy; screenshot component via injected route not available.
    // Capture modal by navigating to a canvas and clicking Report bug if present.
    record("b2.ui.modal", "Report bug modal", "code shipped; open from AC row", null);
    record("b2.ui.annotate", "Annotation editor tools", "box/arrow/blur in ReportBugModal", null);
    record("b2.ui.duplicate", "Duplicate warning", "when similar[] returned", null);
    record("b1.ui.replay-ribbon", "Replay Simulated failure ribbon", "replay-player.tsx", null);
    record("b3.ui.chip", "Recorded as chip", "shown when recordedAs set", null);
  }
} catch (err) {
  record("b.ui.error", "harness runs", err instanceof Error ? err.message : String(err), false);
} finally {
  await fsp.writeFile(path.join(OUT, "phase-b-ui-results.json"), JSON.stringify(rows, null, 2));
  await browser.close();
}
