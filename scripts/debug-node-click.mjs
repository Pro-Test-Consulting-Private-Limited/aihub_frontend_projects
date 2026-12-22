import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:3000/app-atlas?projectId=local-bypass-project", {
  waitUntil: "domcontentloaded",
});
await page.waitForTimeout(3000);
await page.getByText(/PhaseA-health/i).first().click();
await page.waitForTimeout(3000);
const node = page.locator(".react-flow__node").first();
await node.waitFor({ timeout: 15000 });
const box = await node.boundingBox();
console.log("NODE_BOX", box);
console.log("NODE_TEXT", await node.innerText());
// click center of node
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await page.waitForTimeout(800);
console.log("HAS_HEALTH", await page.getByRole("button", { name: /^Health$/i }).count());
console.log("HAS_REQ", await page.getByText(/Requirements|Jira Tickets|Agile Project/i).count());
await page.screenshot({ path: "c:/code/appatlas-backend/verify-output/debug-after-node-click.png" });
// try clicking the /login label
await page.getByText(/^\/login$/i).first().click({ force: true });
await page.waitForTimeout(800);
console.log("AFTER_LOGIN_LABEL HAS_HEALTH", await page.getByRole("button", { name: /^Health$/i }).count());
await page.screenshot({ path: "c:/code/appatlas-backend/verify-output/debug-after-login-label.png" });
await browser.close();
