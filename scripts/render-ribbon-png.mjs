import { chromium } from "playwright";
import fsp from "node:fs/promises";
import path from "node:path";

const out = process.argv[2] || path.resolve("backend/fonts/simulated-failure-ribbon.png");
await fsp.mkdir(path.dirname(out), { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 260, height: 28 }, deviceScaleFactor: 2 });
await page.setContent(`<!doctype html><html><body style="margin:0;background:#B45309;display:flex;align-items:center;padding:0 12px;font:600 14px/28px 'Segoe UI',Arial,sans-serif;color:#fff;width:260px;height:28px;box-sizing:border-box">Simulated failure</body></html>`);
await page.screenshot({ path: out, omitBackground: false });
await browser.close();
console.log("wrote", out, (await fsp.stat(out)).size);
