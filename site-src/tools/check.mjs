/* Uses the page like a visitor and fails if the swap game misbehaves. Needs `npm run dev` running. */
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--use-angle=metal"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto("http://127.0.0.1:8840/");
await page.waitForSelector("html.ready");
await page.waitForTimeout(2600);

const text = (s) => page.locator(s).textContent();
/** Waits for the ring to finish its check, then compares. */
const links = async (wanted, why) => {
  await page.waitForFunction(() => scan.live.scan === 0, null, { timeout: 15000 });
  await page.waitForTimeout(200);
  assert.equal(await text("#links"), wanted, why);
};
const key = (n) => page.locator(".key").nth(n - 1);
// Pressed from inside the page: the test tool would otherwise scroll to a moving button.
const press = (target) => target.evaluate((el) => el.click());
const jump = async (screens) => {
  await page.evaluate((n) => scrollTo({ top: document.querySelector("#swap").offsetTop + innerHeight * n, behavior: "instant" }), screens);
  await page.waitForTimeout(1500);
};

assert.equal(await page.locator('#scales [aria-pressed="true"]').count(), 1, "one colour is chosen at the start");

await jump(2.05);
await links("2 wrong", "the scripted swap is caught");

for (const n of [1, 2, 1, 2]) await press(key(n));
await links("2 wrong", "two quick swaps cancel out");
await press(page.locator("#reset"));
await links("All 5 match", "Fix all repairs every link");

await press(key(3));
await jump(0.5);
assert.equal(await page.locator('.key[aria-pressed="true"]').count(), 0, "scrolling away drops a half-made choice");
await jump(2.05);
await links("2 wrong", "coming back shows the scripted swap again");
assert.equal(await text("#said"), "", "and no old result is left behind");

await jump(0.5);
await key(1).focus();
await page.waitForTimeout(1500);
assert.equal(await page.locator("#swap").getAttribute("data-beat"), "3", "keyboard focus brings the game into view");

assert.deepEqual(errors, [], "no script errors");
console.log("Page behaves");
await browser.close();
