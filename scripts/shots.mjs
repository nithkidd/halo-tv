// Drives the built preview with real key presses and saves 1920x1080 screenshots
// to dist/shots/png. Fails on any page error. Opens from file://, as the TV does.

import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist", "shots", "png");
const executablePath = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((p) => p && existsSync(p));
if (!executablePath) throw new Error("No Chrome or Edge found; set CHROME_PATH");

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await mkdir(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath, headless: true, defaultViewport: { width: 1920, height: 1080 } });
const errors = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("requestfailed", (r) => errors.push("failed: " + r.url()));

  await page.goto(pathToFileURL(join(root, "dist", "shots", "index.html")).href);
  await page.waitForSelector(".tile.is-focused");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForNetworkIdle({ idleTime: 200 });

  const press = async (...keys) => {
    for (const k of keys) {
      await page.keyboard.press(k);
      await wait(60);
    }
  };
  const focused = () => page.$eval(".tile.is-focused .tile-label", (n) => n.textContent);
  const expect = async (name) => {
    const got = await focused();
    if (got !== name) errors.push(`expected focus on ${name}, got ${got}`);
  };
  const shot = async (name) => {
    await wait(1100);
    await page.screenshot({ path: join(out, name + ".png") });
  };

  // Every tile must show real artwork, not a path or an empty face.
  const blank = await page.$$eval(".tile-glyph", (g) => g.filter((n) => {
    const img = n.querySelector("img");
    return img ? !img.naturalWidth : !n.querySelector("svg, b");
  }).length);
  if (blank) errors.push(`${blank} tiles have no icon`);

  await shot("1-home");
  await press("ArrowRight", "ArrowRight", "ArrowRight");
  await expect("Spotify");
  await shot("2-dock");
  await press("ArrowDown", "ArrowLeft");
  await expect("Samsung TV Plus");
  await shot("3-grid");

  // Hold OK, carry TV Plus one place right, drop it.
  await page.keyboard.down("Enter");
  await wait(700);
  await page.keyboard.up("Enter");
  await press("ArrowRight");
  await shot("4-rearrange");
  await press("Enter");
  await expect("Samsung TV Plus");
  const order = await page.evaluate(() => JSON.parse(localStorage.getItem("halo.order")));
  if (order[9] !== "preview.samsungtvplus") errors.push("new order was not saved: " + order);

  await press("Enter");
  await wait(110);
  await page.screenshot({ path: join(out, "5-launching.png") });
  await shot("6-open");
  await press("Backspace");
  await wait(1200);
  if (await page.$eval(".launch", (n) => getComputedStyle(n).display !== "none")) errors.push("launch view did not close");
  await press("Backspace");
  await expect("Live TV");
} finally {
  await browser.close();
}
if (errors.length) {
  console.error("Problems:\n  " + errors.join("\n  "));
  process.exit(1);
}
console.log("Preview walkthrough passed; screenshots in dist/shots/png");
