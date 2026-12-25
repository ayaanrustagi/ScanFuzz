/* Takes pictures down the page. Usage: node tools/film.mjs <folder> <width>x<height> [reduce|flat] */
import { chromium } from "@playwright/test";
import fs from "node:fs";

const [folder, size = "1440x810", mode = ""] = process.argv.slice(2);
const [width, height] = size.split("x").map(Number);
const flat = mode === "flat";
const stills = mode === "stills";
fs.mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: flat ? ["--disable-gpu", "--disable-webgl", "--disable-webgl2", "--disable-3d-apis"] : ["--enable-gpu", "--use-angle=metal"] });
const page = await browser.newPage({
  viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 700, isMobile: width < 700,
  reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
});
const problems = [];
page.on("console", (m) => ["error", "warning"].includes(m.type()) && problems.push(m.text()));
page.on("pageerror", (e) => problems.push(String(e)));
await page.goto(process.env.URL ?? "http://127.0.0.1:8840/", { waitUntil: "load" });
await page.waitForTimeout(4200);
if (stills) {
  // The sharing picture, then the object alone for browsers without 3D.
  await page.addStyleTag({ content: ".foot{display:none!important}.bar nav{display:none!important}" });
  await page.screenshot({ path: `${folder}/share.png` });
  await page.addStyleTag({ content: "main,.bar,footer{visibility:hidden}.word span{display:none!important}" });
  await page.setViewportSize({ width: 1000, height: 1000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${folder}/still.png` });
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.evaluate(() => scrollTo({ top: document.querySelector("#swap").offsetTop + innerHeight * 0.8, behavior: "instant" }));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${folder}/slices.png`, clip: { x: 0, y: 0, width: 1440, height: 620 } });
  await browser.close();
  process.exit();
}
const stops = await page.evaluate(() => {
  const top = (s) => document.querySelector(s).getBoundingClientRect().top + scrollY;
  const [story, proof, run] = ["#swap", "#proof", "#run"].map(top);
  const h = innerHeight;
  return { hero: 0, "to-story": story - h * 0.4, "beat-1": story + h * 0.35, "beat-2": story + h * 0.8, "beat-3": story + h * 1.2, "beat-4": story + h * 2.05, "to-proof": proof - h * 0.45, proof, "proof-end": run - h, run, end: document.documentElement.scrollHeight - h };
});
for (const [name, y] of Object.entries(stops)) {
  await page.evaluate((to) => scrollTo({ top: to, behavior: "instant" }), y);
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${folder}/${String(Object.keys(stops).indexOf(name)).padStart(2, "0")}-${name}.png` });
}
const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
console.log(JSON.stringify({ sidewaysOverflow: wide, problems }, null, 1));
await browser.close();
