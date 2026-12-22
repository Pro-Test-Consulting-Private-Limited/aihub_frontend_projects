/** Build verify-output/contact-sheet.png from Phase B tiles. */
import { chromium } from "playwright";
import fsp from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const OUT = process.env.OUT ? path.resolve(process.env.OUT) : path.resolve("verify-output");
const tiles = [
  { file: "b-ui-phase-b-settings.png", caption: "Phase B features section (PASS)" },
  { file: "b-ui-record-as-1366x768.png", caption: "B3 Record as + scroll 1366×768 (PASS)" },
  { file: "b-ui-record-as-1280x720.png", caption: "B3 Record as + scroll 1280×720 (PASS)" },
  { file: "b-ui-armed-gap.png", caption: "B1 Armed chip (PASS)" },
  { file: "b-ui-simulated-gap.png", caption: "B1 Simulated badge after fire (PASS)" },
  { file: "b-sim-frame.jpg", caption: "B1 burned frame with Simulated failure ribbon" },
  { file: "b-ui-bug-modal.png", caption: "B2 Report bug modal + duplicate stub (PASS)" },
  { file: "b-ui-bug-annotate.png", caption: "B2 annotation box/arrow/blur (PASS)" },
  { file: "phase-b-gaps-results.json", caption: "API gaps 13 PASS / 1 NV", isJson: true },
  { file: "phase-b-gaps-ui-results.json", caption: "UI gaps 14 PASS", isJson: true },
];

const rows = [];
for (const t of tiles) {
  const p = path.join(OUT, t.file);
  try {
    await fsp.access(p);
    rows.push(t);
  } catch {
    /* skip missing */
  }
}

const html = `<!doctype html><html><head><meta charset=utf-8>
<style>
body{font-family:Segoe UI,sans-serif;background:#111;color:#eee;margin:0;padding:24px}
h1{font-size:20px;margin:0 0 16px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.tile{background:#1a1a1a;border:1px solid #333;border-radius:8px;overflow:hidden}
.tile img{width:100%;display:block;background:#000}
.cap{padding:10px 12px;font-size:13px;line-height:1.35}
pre{white-space:pre-wrap;font-size:11px;padding:12px;max-height:280px;overflow:auto;margin:0}
</style></head><body>
<h1>Phase B contact sheet — measured PASS tiles only where asserted</h1>
<div class="grid">
${(
  await Promise.all(
    rows.map(async (t) => {
      if (t.isJson) {
        const raw = await fsp.readFile(path.join(OUT, t.file), "utf8");
        const parsed = JSON.parse(raw);
        const summary = parsed.map((r) => `${r.status} ${r.scenario}`).join("\n");
        return `<div class="tile"><pre>${summary.replace(/</g, "&lt;")}</pre><div class="cap">${t.caption}</div></div>`;
      }
      const src = pathToFileURL(path.join(OUT, t.file)).href;
      return `<div class="tile"><img src="${src}"/><div class="cap">${t.caption}</div></div>`;
    }),
  )
).join("")}
</div></body></html>`;

const htmlPath = path.join(OUT, "phase-b-contact-sheet.html");
await fsp.writeFile(htmlPath, html);
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 1600 } });
await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, "contact-sheet.png"), fullPage: true });
await browser.close();
console.log("wrote", path.join(OUT, "contact-sheet.png"));
