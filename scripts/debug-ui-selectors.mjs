import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:3000/app-atlas?projectId=local-bypass-project", {
  waitUntil: "domcontentloaded",
});
await page.waitForTimeout(2500);
await page.getByRole("button", { name: /^Run AppAtlas$/i }).click();
await page.waitForTimeout(1000);
const dialog = page.getByRole("dialog").first();
const cats = await dialog.locator('[role=tablist][aria-label="Device category"] button').allTextContents();
console.log("CATS", cats);
const cat = (name) => dialog.locator('[role=tablist][aria-label="Device category"] button', { hasText: name });
await cat("Phone").click();
await page.waitForTimeout(500);
await dialog.screenshot({ path: "c:/code/appatlas-backend/verify-output/debug-phone.png" });
console.log("HAS_IPHONE", await dialog.getByText(/iPhone 14/i).count());
console.log("BODY_SLICE", (await dialog.innerText()).slice(0, 900));

await cat("Custom").click();
await page.waitForTimeout(300);
const sizeBy = dialog.locator('[role=tablist][aria-label="Size by"] button');
console.log("SIZE_BY", await sizeBy.allTextContents());
await sizeBy.filter({ hasText: /^Resolution$/i }).click();
await page.waitForTimeout(300);
await dialog.screenshot({ path: "c:/code/appatlas-backend/verify-output/debug-resolution.png" });
console.log("RES_MATCH", (await dialog.innerText()).match(/720p|1080p|1440p|1280/g));
const b720 = dialog.getByRole("button", { name: /720p/i });
console.log("720_COUNT", await b720.count());
if (await b720.count()) {
  await b720.first().click();
  await page.waitForTimeout(400);
}
console.log("AFTER720", (await dialog.innerText()).match(/720p|1280\s*[×x]\s*720|1280 x 720/g));
await dialog.screenshot({ path: "c:/code/appatlas-backend/verify-output/debug-720.png" });

await page.keyboard.press("Escape");
await page.waitForTimeout(500);
await page.getByText(/PhaseA-health/i).first().click();
await page.waitForTimeout(2500);
await page.locator(".react-flow__node").first().click({ force: true });
await page.waitForTimeout(1000);
await page.screenshot({ path: "c:/code/appatlas-backend/verify-output/debug-node-click.png" });
console.log("HAS_HEALTH_BTN", await page.getByRole("button", { name: /^Health$/i }).count());
console.log("HAS_HEALTH_TEXT", await page.getByText(/^Health$/i).count());
console.log("HAS_REQ", await page.getByText(/Requirements/i).count());
console.log("PAGE_SLICE", (await page.locator("body").innerText()).slice(0, 1500));
await browser.close();
