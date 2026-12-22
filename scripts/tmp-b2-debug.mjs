import { chromium } from "playwright";
import path from "node:path";

const OUT = process.env.OUT || "../appatlas-backend/verify-output";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(
  "http://localhost:3000/app-atlas?projectId=a88245fd-828f-419e-a4e5-dd47449e968a",
  { waitUntil: "domcontentloaded", timeout: 90000 },
);
await page.waitForTimeout(3000);
const release = page.getByText("Release 1.2", { exact: true }).first();
console.log("releaseLabel", await release.count());
if (await release.count()) await release.click();
await page.waitForTimeout(4000);
await page.screenshot({ path: path.join(OUT, "b-ui-b2-debug1.png"), fullPage: false });
const nodes = page.locator(".react-flow__node");
console.log("nodes", await nodes.count());
if (await nodes.count()) {
  await nodes.nth(0).click({ force: true });
  await page.waitForTimeout(2500);
}
await page.screenshot({ path: path.join(OUT, "b-ui-b2-debug2.png"), fullPage: false });
const texts = await page.evaluate(() =>
  Array.from(document.querySelectorAll("button"))
    .map((b) => (b.textContent || "").trim())
    .filter(Boolean)
    .slice(0, 100),
);
console.log("buttons", JSON.stringify(texts));
console.log("report", await page.getByRole("button", { name: /Report bug/i }).count());
console.log("requirements", await page.getByText(/Requirements/i).count());
console.log("bodyHasReport", await page.locator("text=Report bug").count());
await browser.close();
