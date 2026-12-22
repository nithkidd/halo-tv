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

/** A fresh preview with its own storage, and helpers to drive it. */
async function openPreview() {
  const page = await (await browser.createBrowserContext()).newPage();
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

  return { page, press, focused, expect, shot };
}

async function walkHome() {
  const { page, press, expect, shot } = await openPreview();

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

  // Where the app grows out of its tile, and where it shrinks back into it, the two
  // must line up; otherwise a second, smaller tile shows inside the real one.
  const watch = () => page.evaluate(() => {
    const box = (selector) => {
      const r = document.querySelector(selector).getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    };
    const off = (a, b) => Math.max(...box(a).map((v, i) => Math.abs(v - box(b)[i])));
    const view = document.querySelector(".launch");
    const until = performance.now() + 1100;
    window.seen = [];
    requestAnimationFrame(function look() {
      if (getComputedStyle(view).display !== "none") {
        window.seen.push({
          opacity: Number(view.style.opacity),
          face: off(".launch", ".tile.is-focused .tile-face"),
          icon: off(".launch .tile-glyph svg", ".tile.is-focused .tile-glyph svg"),
        });
      }
      if (performance.now() < until) requestAnimationFrame(look);
    });
  });
  const aligned = async (what) => {
    const frames = await page.evaluate("window.seen");
    const nearest = frames.reduce((a, b) => (b.face < a.face ? b : a));
    const numbers = `${frames.length} frames, nearest is off by ${nearest.face.toFixed(1)} px, icon ${nearest.icon.toFixed(1)} px, opacity ${nearest.opacity.toFixed(2)}`;
    console.log(`${what}: ${numbers}`);
    return nearest;
  };

  await watch();
  await press("Enter");
  await wait(50);
  await page.screenshot({ path: join(out, "5-launching.png") });
  await shot("6-open");
  await aligned("Opening");
  await watch();
  await press("Backspace");
  await wait(1200);
  const landing = await aligned("Closing");
  if (landing.face > 2 || landing.icon > 2 || landing.opacity > 0.1) errors.push("closing app does not land on its tile");

  // At the very start of the spring, i.e. exactly on the tile, opaque for the picture.
  await page.evaluate(() => {
    const view = document.querySelector(".launch");
    view.style.display = "block";
    view.style.opacity = "1";
  });
  const start = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const [v, t] = [r(".launch"), r(".tile.is-focused .tile-face")];
    return Math.max(Math.abs(v.left - t.left), Math.abs(v.top - t.top), Math.abs(v.width - t.width), Math.abs(v.height - t.height));
  });
  if (start > 1) errors.push(`opening app starts ${start} px off its tile`);
  await page.screenshot({ path: join(out, "14-on-tile.png") });
  await page.evaluate(() => (document.querySelector(".launch").style.display = "none"));
  if (await page.$eval(".launch", (n) => getComputedStyle(n).display !== "none")) errors.push("launch view did not close");
  await press("Backspace");
  await expect("Live TV");
}

async function walkLiveTv() {
  const { page, press, shot } = await openPreview();
  const on = (selector) => page.$eval(selector, (n) => n.classList.contains("is-on"));
  const banner = () => page.$eval(".banner:not(.is-info) .banner-channel", (n) => n.textContent.replace(/\s+/g, " "));
  const check = (what, got, want) => got !== want && errors.push(`Live TV: ${what}: expected ${want}, got ${got}`);

  await press("Enter");
  await page.waitForSelector(".live.is-on .banner.is-on");
  await shot("7-live-banner");
  check("first channel", await banner(), "1 CTN");
  await press("PageUp", "PageUp");
  check("CH up twice", await banner(), "3 CNC");

  await press("Enter", "ArrowRight");
  await shot("8-live-mini-guide");
  await press("Enter");
  check("chosen in mini guide", await banner(), "4 Hang Meas HDTV");

  await press("ArrowLeft");
  await page.keyboard.down("Enter");
  await wait(700);
  await page.keyboard.up("Enter");
  await shot("9-live-list");
  await press("ArrowRight");
  check("favourites", await page.$$eval(".list-row", (n) => n.length), 1);
  await press("Backspace");
  check("list closes", await on(".list"), false);

  await press("ArrowUp", "ArrowDown", "ArrowDown", "ArrowRight");
  await shot("10-live-guide");
  check("one block focused", await page.$$eval(".guide-block.is-focused", (n) => n.length), 1);
  for (let i = 0; i < 12; i++) await press("ArrowRight", i % 2 ? "ArrowUp" : "ArrowDown");
  check("still one after moving ahead", await page.$$eval(".guide-block.is-focused", (n) => n.length), 1);
  await press("Backspace", "ArrowDown");
  await shot("11-live-info");
  await press("Backspace");

  await press("9", "9");
  await shot("12-live-digits");
  await page.waitForSelector(".live.is-lost", { timeout: 4000 });
  await shot("13-live-no-signal");
  await press("5", "Enter");
  check("typed number", await banner(), "5 Rasmey Hang Meas HDTV");
  await wait(400);
  check("signal is back", await page.$eval(".live", (n) => n.classList.contains("is-lost")), false);

  const blank = await page.$$eval(".list .logo-card img", (all) => all.filter((n) => !n.naturalWidth).length);
  if (blank) errors.push(`${blank} channel logos are missing`);
  await press("Backspace");
  await wait(900);
  check("closes to Home", await on(".live"), false);
}

try {
  await Promise.all([walkHome(), walkLiveTv()]);
} finally {
  await browser.close();
}
if (errors.length) {
  console.error("Problems:\n  " + errors.join("\n  "));
  process.exit(1);
}
console.log("Preview walkthrough passed; screenshots in dist/shots/png");
