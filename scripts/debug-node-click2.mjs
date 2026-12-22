import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("console", (m) => {
  if (/node|panel|select/i.test(m.text())) console.log("BROWSER", m.text());
});
await page.goto("http://localhost:3000/app-atlas?projectId=local-bypass-project", {
  waitUntil: "domcontentloaded",
});
await page.waitForTimeout(3000);
await page.getByText(/PhaseA-health/i).first().click();
await page.waitForTimeout(3000);
const node = page.locator(".react-flow__node").first();
await node.waitFor();
const box = await node.boundingBox();
console.log("box", box);
await page.mouse.click(box.x + 40, box.y + 12);
await page.waitForTimeout(600);
console.log("header click health", await page.getByRole("button", { name: /^Health$/i }).count());
await page.locator(".react-flow__node").first().click({ position: { x: 20, y: 10 } });
await page.waitForTimeout(600);
console.log("pos click health", await page.getByRole("button", { name: /^Health$/i }).count());
console.log("selected", await page.locator(".react-flow__node.selected").count());
console.log("body has Agile", await page.getByText(/Agile Project/i).count());
await page.screenshot({ path: "c:/code/appatlas-backend/verify-output/debug-header-click.png" });
await browser.close();
