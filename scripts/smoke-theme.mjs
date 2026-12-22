import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:3000/app-atlas?projectId=a88245fd-828f-419e-a4e5-dd47449e968a", {
  waitUntil: "domcontentloaded",
  timeout: 90000,
});
await page.waitForTimeout(3000);

const htmlClass = () => page.evaluate(() => document.documentElement.className);

console.log("before", await htmlClass());

const darkBtn = page.locator('[title="Dark"]').first();
await darkBtn.waitFor({ timeout: 15000 });
await darkBtn.click();
await page.waitForTimeout(500);
const afterDark = await htmlClass();
console.log("afterDark", afterDark);
await page.screenshot({ path: "c:/code/appatlas-backend/verify-output/theme-dark.png" });

await page.locator('[title="Light"]').first().click();
await page.waitForTimeout(500);
const afterLight = await htmlClass();
console.log("afterLight", afterLight);
await page.screenshot({ path: "c:/code/appatlas-backend/verify-output/theme-light.png" });

await darkBtn.click();
await page.waitForTimeout(400);
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
const afterReload = await htmlClass();
console.log("afterReloadDark", afterReload);

const pass = afterDark.includes("dark") && afterLight.includes("light") && afterReload.includes("dark");
console.log(pass ? "PASS theme toggle" : "FAIL theme toggle");
await browser.close();
process.exit(pass ? 0 : 1);
