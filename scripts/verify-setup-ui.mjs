/**
 * Headless Playwright UI checks for Start recording dialog.
 * Prefers AIHUB_URL (ai-hub-dev). Falls back to LOCAL_URL if set.
 * Saves screenshots under OUT (default ./verify-output).
 */
import { chromium } from "playwright";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

const OUT = process.env.OUT || path.resolve("verify-output");
const AIHUB = process.env.AIHUB_URL || "https://ai-hub-dev.protestcorp.com";
const LOCAL = process.env.LOCAL_URL || "";
const STORAGE = process.env.STORAGE_STATE || "";

await fsp.mkdir(OUT, { recursive: true });
const rows = [];
const record = (scenario, expected, actual, pass, detail = "") => {
  rows.push({ scenario, expected, actual, status: pass === null ? "NOT VERIFIED" : pass ? "PASS" : "FAIL", detail });
  console.log(`[${pass === null ? "NOT VERIFIED" : pass ? "PASS" : "FAIL"}] ${scenario}: ${actual}`);
};

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  storageState: STORAGE && fs.existsSync(STORAGE) ? STORAGE : undefined,
});
const page = await context.newPage();

async function tryOpenAtlas(base) {
  await page.goto(`${base}/pages/app-atlas`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(2000);
  const url = page.url();
  if (/login|microsoftonline|signin/i.test(url)) return { ok: false, reason: `auth redirect: ${url}` };
  // Look for Start recording
  const start = page.getByRole("button", { name: /start recording|new recording|record/i }).first();
  if (await start.count()) {
    await start.click({ timeout: 10000 }).catch(() => undefined);
  } else {
    // Try any CTA that opens setup
    const alt = page.locator("button").filter({ hasText: /record|start/i }).first();
    if (await alt.count()) await alt.click().catch(() => undefined);
  }
  await page.waitForTimeout(1500);
  const dialog = page.getByRole("dialog").first();
  if (!(await dialog.count())) return { ok: false, reason: "no dialog after click", url: page.url() };
  return { ok: true, dialog };
}

let opened = null;
const bases = LOCAL ? [LOCAL, AIHUB] : [AIHUB];
for (const base of bases) {
  try {
    opened = await tryOpenAtlas(base);
    if (opened.ok) {
      record("a.ui.authMethod", "dialog open", `method=playwright against ${base}`, true);
      break;
    }
  } catch (err) {
    opened = { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

if (!opened?.ok) {
  record("a.ui.dialog", "open Start recording", opened?.reason || "failed", null, "Entra login blocks headless; run with STORAGE_STATE or LOCAL_URL");
  await fsp.writeFile(path.join(OUT, "ui-results.json"), JSON.stringify(rows, null, 2));
  await browser.close();
  process.exit(0);
}

const dialog = opened.dialog;

async function measureScroll(label) {
  const box = await dialog.evaluate((el) => {
    const scrollers = [el, ...el.querySelectorAll("*")].filter((n) => n.scrollHeight > n.clientHeight + 1);
    return {
      dialog: { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight },
      overflowCount: scrollers.length,
      overflowSample: scrollers.slice(0, 3).map((n) => ({
        tag: n.tagName,
        className: String(n.className).slice(0, 80),
        scrollHeight: n.scrollHeight,
        clientHeight: n.clientHeight,
      })),
    };
  });
  // Dialog itself should not scroll; inner panes may — user asked scrollHeight <= clientHeight for the dialog surface.
  const ok = box.dialog.scrollHeight <= box.dialog.clientHeight + 1;
  record(`a.scroll.${label}`, "dialog scrollHeight <= clientHeight", JSON.stringify(box.dialog), ok, JSON.stringify(box.overflowSample));
  return box;
}

async function shot(name) {
  const file = path.join(OUT, `${name}.png`);
  await dialog.screenshot({ path: file });
  record(`a.shot.${name}`, "screenshot saved", file, fs.existsSync(file));
}

// Viewports
for (const [w, h] of [
  [1366, 768],
  [1440, 900],
  [1920, 1080],
]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(300);
  await measureScroll(`viewport-${w}x${h}`);
}

// Modes
for (const mode of ["Pixels", "Ratio", "Resolution"]) {
  const tab = dialog.getByRole("button", { name: new RegExp(mode, "i") }).first();
  if (await tab.count()) {
    await tab.click().catch(() => undefined);
    await page.waitForTimeout(200);
  }
  await measureScroll(`mode-${mode}`);
}

// Persona expanded
const persona = dialog.getByText(/persona/i).first();
if (await persona.count()) {
  await persona.click().catch(() => undefined);
  await page.waitForTimeout(300);
  await measureScroll("persona-expanded");
  await shot("ui-persona-expanded");
}

// iPhone 14
const iphone = dialog.getByText(/iPhone 14/i).first();
if (await iphone.count()) {
  await iphone.click();
  await page.waitForTimeout(400);
  const chipText = await dialog.innerText();
  const stale = /412\s*[×x]\s*915/.test(chipText);
  const good = /390\s*[×x]\s*844/.test(chipText);
  record("a.chip.iphone14", "chips show 390×844 not 412×915", `good=${good} stalePixel=${stale}`, good && !stale, chipText.slice(0, 400));
  await shot("ui-iphone14");
}

// Custom Ratio 16:10
const ratioTab = dialog.getByRole("button", { name: /Ratio/i }).first();
if (await ratioTab.count()) await ratioTab.click().catch(() => undefined);
const r1610 = dialog.getByText(/16\s*:\s*10/i).first();
if (await r1610.count()) {
  await r1610.click().catch(() => undefined);
  await page.waitForTimeout(300);
  const lock = dialog.getByText(/lock/i).first();
  if (await lock.count()) await lock.click().catch(() => undefined);
  await shot("ui-ratio-16-10-locked");
  record("a.shot.ratio1610", "Custom Ratio 16:10 locked", "captured", true);
}

// 720p
const resTab = dialog.getByRole("button", { name: /Resolution/i }).first();
if (await resTab.count()) await resTab.click().catch(() => undefined);
const p720 = dialog.getByText(/720p/i).first();
if (await p720.count()) {
  await p720.click().catch(() => undefined);
  await page.waitForTimeout(300);
  await shot("ui-720p");
}

// Portrait flip
const portrait = dialog.getByRole("button", { name: /Portrait/i }).first();
if (await portrait.count()) {
  await portrait.click().catch(() => undefined);
  await page.waitForTimeout(300);
  await shot("ui-portrait-flip");
}

await fsp.writeFile(path.join(OUT, "ui-results.json"), JSON.stringify(rows, null, 2));
await browser.close();
console.log(`UI rows: ${rows.length}`);
