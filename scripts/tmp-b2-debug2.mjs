import { chromium } from "playwright";
import path from "node:path";

const OUT = process.env.OUT || "../appatlas-backend/verify-output";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("console", (m) => {
  if (/bypass|Report|jira/i.test(m.text())) console.log("BROWSER:", m.text());
});
await page.goto("http://localhost:3000/app-atlas?projectId=a88245fd-828f-419e-a4e5-dd47449e968a", {
  waitUntil: "domcontentloaded",
  timeout: 90000,
});
await page.waitForTimeout(3000);
await page.getByText("Release 1.2", { exact: true }).first().click();
await page.waitForTimeout(4000);
// Click the node by its path chip text
const loginChip = page.getByText("/login", { exact: true }).first();
console.log("loginChip", await loginChip.count());
if (await loginChip.count()) await loginChip.click({ force: true });
await page.waitForTimeout(2000);
// Also try second node
const nodes = page.locator(".react-flow__node");
console.log("nodes", await nodes.count());
if (await nodes.count() > 1) await nodes.nth(1).click({ force: true });
await page.waitForTimeout(2000);
await page.screenshot({ path: path.join(OUT, "b-ui-b2-debug3.png") });
console.log("requirements", await page.getByText(/Requirements/i).count());
console.log("report", await page.getByText(/Report bug/i).count());
console.log("health", await page.getByText(/^Health$/i).count());
// Probe whether bypass flag is live in the page bundle
const bypass = await page.evaluate(() => {
  return {
    authBypass: (window).process?.env?.NEXT_PUBLIC_AUTH_BYPASS_LOCAL,
    hasReportInDom: document.body.innerHTML.includes("Report bug"),
    panelHtml: document.body.innerText.includes("Requirements"),
  };
});
console.log("probe", bypass);
await browser.close();
