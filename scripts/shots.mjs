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
async function openPreview(before) {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("requestfailed", (r) => errors.push("failed: " + r.url()));

  if (before) await page.evaluateOnNewDocument(before);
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

  const small = await page.$$eval("#stage > canvas", (all) => all.filter((n) => n.offsetWidth !== 1920 || n.offsetHeight !== 1080).length);
  if (small) errors.push(`${small} backdrops do not fill the screen`);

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

  const control = () => page.$eval(".control", (n) => n.classList.contains("is-on") && (n.querySelector(n.classList.contains("is-asking") ? ".sheet-option.is-focused" : ".piece-face.is-focused") || n.querySelector(".control-tab.is-on")).textContent.trim());
  const same = (what, got, want) => got !== want && errors.push(`Control Center: ${what}: expected ${want}, got ${got}`);
  await press("ArrowUp");
  await shot("19-control");
  same("starts on the tabs", await page.$eval(".control-bar", (n) => n.classList.contains("is-focused")), true);
  await press("Backspace", "Equal");
  same("volume button", await page.$eval(".hud.is-on .control-level", (n) => n.textContent), "25");
  await shot("21-volume");
  await press("Minus", "ArrowUp", "ArrowDown");
  same("first control", (await control()).endsWith("Halo Settings"), true);
  await press("ArrowRight");
  same("network", (await control()).endsWith("Home"), true);
  await press("Enter");
  same("its signal", (await control()).endsWith("72%"), true);
  await shot("33-control-focus");
  await press("ArrowDown", "Enter");
  same("Sleep Timer opens a list", await control(), "15 minutes");
  await shot("32-control-sleep");
  await press("ArrowDown", "Enter");
  same("timer set", (await control()).includes("Screen\u00a0Offat "), true);
  await press("Enter", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown");
  same("timer can be cancelled", await control(), "Cancel Timer");
  await press("Enter");
  same("timer cancelled", [(await control()).endsWith("Screen\u00a0OffTimer"), await page.evaluate(() => localStorage["halo.sleep"])].join(), "true,0");
  await press("ArrowDown");
  same("below it", (await control()).endsWith("Arrange Apps"), true);
  await press("ArrowDown", "Enter");
  same("Samsung Settings leaves", await control(), false);
  await press("ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight", "ArrowRight");
  const level = () => page.$eval(".control .control-level", (n) => n.textContent);
  same("volume", await level(), "26");
  await press("Enter");
  same("mute", await level(), "Off");
  await shot("34-control-sound");
  await press("Enter", "ArrowUp", "ArrowLeft");
  await wait(200);
  await press("ArrowDown", "ArrowDown");
  await shot("20-control-live");
  const wanted = await control();
  await press("Enter");
  await page.waitForSelector(".live.is-on .banner.is-on");
  same("opens the channel", await page.$eval(".banner:not(.is-info) .banner-channel", (n) => n.textContent.includes("MyTV")), true);
  same("focused channel", wanted, "MyTV2");

  // The sleep timer ends while Live TV is on.
  const night = () => page.$eval(".night", (n) => n.classList.contains("is-on"));
  const comeBack = () => page.evaluate(() => (localStorage["halo.sleep"] = Date.now() + 4000));
  await comeBack();
  await page.reload();
  await page.waitForSelector(".tile.is-focused");
  same("awake until then", await night(), false);
  await press("Enter");
  await page.waitForSelector(".live.is-on");
  await page.waitForSelector(".night.is-on", { timeout: 6000 });
  await wait(1700);
  same("Live TV is off", await page.$eval(".live", (n) => n.classList.contains("is-on")), false);
  await shot("38-night");
  same("the whole screen is black", await page.evaluate(() => [[5, 5], [1915, 1075], [960, 900]].every(([x, y]) => document.elementFromPoint(x, y).closest(".night")) && getComputedStyle(document.querySelector(".night")).opacity), "1");
  await press("ArrowRight");
  same("any button wakes it", [await night(), await page.evaluate(() => localStorage["halo.sleep"])].join(), "false,0");
  await press("Enter");
  await page.waitForSelector(".live.is-on .banner.is-on");
  await press("Backspace");
  if (await page.$eval(".live", (n) => n.classList.contains("is-on"))) await press("Backspace");
  await wait(900);
  await press("ArrowRight", "ArrowRight", "ArrowRight", "ArrowUp");
  await press("Backspace");
  same("Back", await control(), false);
  await expect("Spotify");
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
      if (getComputedStyle(view).opacity > 0.02 || window.seen.length) {
        window.seen.push({
          opacity: Number(getComputedStyle(view).opacity),
          face: off(".launch", ".tile.is-focused .tile-face"),
          icon: off(".launch .tile-glyph svg", ".tile.is-focused .tile-glyph svg"),
        });
      }
      if (performance.now() < until) requestAnimationFrame(look);
    });
  });
  const aligned = async (what, last = false) => {
    const frames = await page.evaluate("window.seen");
    // Closing must end on the tile, so there it is the very last frame that counts.
    const nearest = last ? frames[frames.length - 1] : frames.reduce((a, b) => (b.face < a.face ? b : a));
    const numbers = `${frames.length} frames, ${last ? "last" : "nearest"} is off by ${nearest.face.toFixed(1)} px, icon ${nearest.icon.toFixed(1)} px, opacity ${nearest.opacity.toFixed(2)}`;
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
  const landing = await aligned("Closing", true);
  if (landing.face > 2 || landing.icon > 2 || landing.opacity > 0.1) errors.push("closing app does not land on its tile");

  if (await page.$eval(".launch", (n) => getComputedStyle(n).opacity > 0.02)) errors.push("launch view did not close");

  // Before it moves, i.e. exactly on the tile, opaque for the picture.
  await page.evaluate(() => {
    const view = document.querySelector(".launch");
    view.style.transition = "none";
    view.style.opacity = "1";
  });
  const start = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const [v, t] = [r(".launch"), r(".tile.is-focused .tile-face")];
    return Math.max(Math.abs(v.left - t.left), Math.abs(v.top - t.top), Math.abs(v.width - t.width), Math.abs(v.height - t.height));
  });
  if (start > 1) errors.push(`opening app starts ${start} px off its tile`);
  await page.screenshot({ path: join(out, "14-on-tile.png") });
  await page.evaluate(() => (document.querySelector(".launch").style.cssText += ";opacity:;transition:"));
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
  await shot("8-live-strip");
  await press("Enter");
  check("chosen in the strip", await banner(), "4 Hang Meas HDTV");

  await press("ArrowLeft");
  await page.keyboard.down("Enter");
  await wait(700);
  await page.keyboard.up("Enter");
  await shot("9-live-list");
  await press("ArrowRight");
  check("favourites", await page.$$eval(".list-row", (n) => n.length), 1);
  await press("Backspace");
  check("list closes", await on(".list"), false);

  await press("g");
  check("Guide button opens the list", await on(".list"), true);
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

/** What Halo asks of a TV, answered like the real one. */
function pretendTv() {
  const calls = (window.calls = []);
  const later = (f, ...args) => setTimeout(() => f(...args), 30);
  // Tizen objects keep their values on the prototype.
  const app = (id, name, show = true) => Object.create({ id, name, show, iconPath: "" });
  const channel = (major) => Object.create({ major, minor: 0, channelName: "" });
  const sources = { connected: [{ type: "TV", number: 1 }, { type: "HDMI", number: 2 }], disconnected: [{ type: "HDMI", number: 1 }] };
  let source = sources.connected[0];
  let switched = 0;
  let current = 43;
  window.tizen = {
    application: {
      getCurrentApplication: () => ({ appInfo: { id: "HaloTvHome.Halo" } }),
      getAppsInfo: (ok) => setTimeout(ok, 2500, [app("org.tizen.factory", "factory"), app("org.tizen.netflix-app", "Netflix"), app("9Ur5IzDKqV.TizenYouTube", "YouTube"), app("com.samsung.tv.coba.setting", "Setting"), app("IkWsFHtOY9.Stremio", "Stremio")]),
      launch: (id, ok) => later(ok, calls.push("launch " + id)),
      launchAppControl: (request, id, ok) => later(ok, (window.told = window.told || []).push(`${id} ${request.data[0].key} ${request.data[0].value}`)),
    },
    ApplicationControl: function (operation, uri, mime, category, data) { this.data = data; },
    ApplicationControlData: function (key, value) { this.key = key; this.value = value; },
    tvaudiocontrol: { getVolume: () => 10, setVolume() {}, isMute: () => false, setMute() {}, setVolumeChangeListener() {} },
    systeminfo: { getPropertyValue: (name, ok) => later(ok, { BUILD: { model: "UA43BU8100" }, NETWORK: { networkType: "WIFI" }, WIFI_NETWORK: { ssid: "Test", signalStrength: 0.5 } }[name] || sources) },
    tvinputdevice: { registerKeyBatch: (names, ok) => later(ok), unregisterKeyBatch() {} },
    tvwindow: {
      show: (ok, fail, rect) => later(ok, calls.push("show " + rect.join(" "))),
      hide: (ok) => later(ok, calls.push("hide")),
      getSource: () => source,
      getVideoResolution() {
        if (Date.now() - switched < 400) throw new Error("Failed to get video resolution");
        return {};
      },
      setSource(next, ok) {
        if (sources.connected.concat(sources.disconnected).indexOf(next) < 0) throw new TypeError("Cannot convert to SystemInfoVideoSourceInfo");
        later(ok, calls.push("source " + next.type + next.number), (source = next));
        switched = Date.now();
      },
    },
    tvchannel: {
      getChannelList: (ok) => later(ok, Array.from({ length: 81 }, (_, i) => channel(81 - i))),
      getCurrentChannel: () => channel(current),
      tune(option, on, fail) {
        if (Object.keys(option).join() !== "major,minor") return later(fail, new Error("Failed to find channel"));
        current = option.major;
        calls.push("tune " + current);
        later(current === 80 ? on.onnosignal : on.onsuccess);
      },
    },
  };
}

async function walkPretendTv() {
  const { page, press, shot } = await openPreview(pretendTv);
  const check = (what, got, want) => String(got) !== String(want) && errors.push(`TV: ${what}: expected ${want}, got ${got}`);
  const last = () => page.evaluate("calls[calls.length - 1]");
  /** In the order seen on screen. */
  const labels = () =>
    page.$$eval(".tile", (n) => {
      const at = n.map((t) => ({ name: t.querySelector(".tile-label").textContent, x: parseFloat(t.style.transform.split("(")[1]), y: parseFloat(t.style.transform.split(",")[1]) }));
      return at.sort((a, b) => a.y - b.y || a.x - b.x).map((t) => t.name);
    });
  const banner = () => page.$eval(".banner:not(.is-info)", (n) => [n.querySelector(".banner-channel").textContent, n.querySelector(".banner-title").textContent]);
  check("before the TV lists its apps", await page.$$eval(".tile", (n) => n.length), 2);
  await page.waitForFunction(() => document.querySelectorAll(".tile").length > 2);
  check("apps", await labels(), "Live TV,YouTube,Netflix,Settings,Stremio,Inputs");

  await press("Enter");
  await page.waitForSelector(".live.is-on .banner.is-on");
  await wait(700);
  check("starts on the TV's channel", await last(), "tune 43");
  // Nothing may cover the picture, which is behind the page.
  const covers = () => page.evaluate(() => {
    const solid = [];
    for (const n of document.querySelectorAll("html, body, #stage *")) {
      const s = getComputedStyle(n);
      const r = n.getBoundingClientRect();
      const paints = s.backgroundColor !== "rgba(0, 0, 0, 0)" || s.backgroundImage !== "none" || n.tagName === "CANVAS";
      if (paints && s.visibility === "visible" && s.display !== "none" && r.width >= 1900 && r.height >= 1000 && r.right > 0 && r.left < 1920) solid.push(n.className || n.tagName);
    }
    return solid;
  });
  check("layers over the picture", await covers(), "");

  await press("PageUp");
  await wait(400);
  check("CH up", await last(), "tune 44");
  check("unnamed channel", await banner(), "Live TV,Channel 44");

  await press("ArrowLeft", "ArrowRight", "ArrowRight", "ArrowRight");
  await shot("15-tv-rename");
  await press("Enter");
  await shot("15-tv-rename-ask");
  await press("Enter", "Backspace", "PageDown", "PageUp");
  await wait(400);
  check("a stray OK renames nothing", await banner(), "Live TV,Channel 44");
  await press("ArrowLeft", "ArrowRight", "ArrowRight", "ArrowRight", "Enter", "ArrowUp", "Enter", "Backspace", "PageDown", "PageUp");
  await wait(400);
  check("named by hand", await banner(), "Channel 44,CTN");
  await shot("16-tv-named");

  await wait(4000); // the banner goes away
  await press("Enter");
  await shot("17-tv-strip");
  check("strip names the channel", await page.$eval(".strip-heading", (n) => n.textContent), "CTN");
  await press("Backspace", "ArrowLeft", "ArrowRight", "ArrowRight", "ArrowRight");
  await shot("18-tv-original-name");
  await press("Enter", "Backspace", "PageDown", "PageUp");
  await wait(400);
  check("original name", await banner(), "Live TV,Channel 44");
  await press("8", "0", "Enter");
  await page.waitForSelector(".live.is-lost", { timeout: 4000 });
  await press("Backspace");
  if (await page.$eval(".live", (n) => n.classList.contains("is-on"))) await press("Backspace");
  await wait(900);
  check("picture closes", await last(), "hide");
  // One device is plugged in: straight to it, with nothing in front of its picture.
  await press("ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "Enter");
  await wait(700);
  check("shows HDMI", await last(), "source HDMI2");
  check("no choices with one device", await page.evaluate(() => !document.querySelector(".is-on.is-lost")), true);
  await page.waitForSelector(".is-live");
  check("the watcher lets go", await page.evaluate(() => window.told.pop()), "HaloWatch1.Service opened halo.inputs");
  check("layers over HDMI", await covers(), "");
  await press("Enter");
  await wait(300);
  await shot("18-tv-inputs");
  await press("Enter");
  await wait(900);
  // The TV shows its own HDMI screen, and later a button brings Halo back: to Home.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await wait(900);
  check("HDMI closes", await last(), "hide");
  check("Home is back", await page.evaluate(() => document.querySelectorAll(".live.is-on, .is-live, .launch.is-open").length), 0);
  await press("Backspace", "Enter");
  await wait(900);
  check("Live TV after HDMI", await page.evaluate("calls.slice(-3).join()"), "source TV1,show 0px 0px 1920px 1080px,tune 80");
  await press("Backspace");
  if (await page.$eval(".live", (n) => n.classList.contains("is-on"))) await press("Backspace");
  await wait(900);

  await press("ArrowRight", "Enter");
  await wait(700);
  check("opens an app", await last(), "launch 9Ur5IzDKqV.TizenYouTube");
  check("tells the watcher", await page.evaluate(() => window.told.pop()), "HaloWatch1.Service opened 9Ur5IzDKqV.TizenYouTube");

  await page.reload();
  await page.waitForSelector(".tile.is-focused");
  check("apps at once the next time", await labels(), "Live TV,YouTube,Netflix,Settings,Stremio,Inputs");

  // Settings, on a TV with 81 channels without names.
  const row = () => page.$eval(".menu-row.is-focused", (n) => n.textContent);
  await press("ArrowRight", "ArrowRight", "ArrowRight", "Enter");
  await page.waitForSelector(".settings.is-on");
  await press("ArrowDown", "ArrowDown", "ArrowDown", "Enter");
  await wait(200);
  await press("Enter", "4", "4", "Enter");
  check("typed row", await row(), "44Channel 44Channel 44");
  check("only the rows on screen exist", (await page.$$(".menu-row")).length <= 11, true);
  await press("Enter", "Enter", "ArrowDown");
  await press("1", "2", "Enter", "Enter");
  check("moved to 12", await row(), "12Channel 12Channel 12");
  check("says so", await page.$eval(".toast", (n) => n.textContent), "Channel 44 is now channel 12");
  await shot("30-tv-settings-channels");
  await press("Backspace", "Backspace", "ArrowDown", "Enter");
  check("TV settings", await last(), "launch org.tizen.menu");
  await press("ArrowDown", "Enter");
  await wait(200);
  check("about", await page.$$eval(".menu-row", (n) => n.map((r) => r.textContent).join()), "TVUA43BU8100");
  await press("Backspace", "Backspace");
  await wait(900);
  check("Settings close", await page.$eval(".settings", (n) => n.classList.contains("is-on")), false);
  await press("Backspace", "Enter");
  await page.waitForSelector(".live.is-on .banner.is-on");
  await press("1", "2", "Enter");
  await wait(500);
  check("12 now tunes to what was 44", await last(), "tune 44");
  await press("PageUp");
  await wait(500);
  check("then what was 12", await last(), "tune 12");
}

async function walkSettings() {
  const { page, press, expect, shot } = await openPreview();
  const check = (what, got, want) => String(got) !== String(want) && errors.push(`Settings: ${what}: expected ${want}, got ${got}`);
  const row = () => page.$eval(".menu-row.is-focused", (n) => n.textContent);
  const title = () => page.$eval(".settings-title", (n) => n.textContent);
  const saved = (key) => page.evaluate((k) => localStorage.getItem("halo." + k), key);
  const stage = (name) => page.$eval("#stage", (n, c) => n.classList.contains(c), name);
  const hold = async () => {
    await page.keyboard.down("Enter");
    await wait(700);
    await page.keyboard.up("Enter");
  };
  await press("ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "Enter");
  await page.waitForSelector(".settings.is-on");
  check("opens", await title(), "Settings");
  await press("Backspace");
  await wait(900);
  const controlOpen = () => page.$eval(".control", (n) => n.classList.contains("is-on"));
  await press("KeyC");
  check("play/pause opens Control Center", await controlOpen(), true);
  await press("KeyC");
  check("and closes it", await controlOpen(), false);
  await press("KeyC", "KeyS");
  await page.waitForSelector(".settings.is-on");
  check("SETTINGS opens Settings", [await controlOpen(), await title()], "false,Settings");
  await shot("22-settings");

  await press("Enter");
  await shot("23-settings-appearance");
  await press("Enter", "ArrowDown", "ArrowDown", "ArrowDown", "Enter");
  await shot("24-settings-wallpaper");
  check("wallpaper", await saved("wallpaper"), '"Forest"');
  check("tick", await row(), "Forest✓");
  await press("Backspace", "ArrowDown", "Enter");
  check("transparency", [await row(), await stage("is-solid")], "Reduce TransparencyOn,true");
  await press("Enter", "ArrowDown", "Enter");
  check("motion", [await row(), await stage("is-solid"), await stage("is-calm")], "Reduce MotionOn,false,true");
  await press("Enter", "Backspace");

  await press("ArrowDown", "Enter");
  await shot("40-settings-saver");
  await press("ArrowDown", "Enter");
  check("screen saver off", [await row(), await saved("saver")], "Never✓,0");
  await press("Backspace");

  await press("ArrowDown", "Enter", "ArrowDown", "Enter");
  check("Halo's own screens cannot be hidden", await page.$$eval(".menu-row", (n) => n.filter((r) => /^(Settings|Live TV|Inputs)/.test(r.textContent)).length), 0);
  await press("Enter");
  check("hides an app", await row(), "YouTubeHidden");
  await shot("25-settings-apps");
  await press("Backspace", "Backspace");

  await press("ArrowDown", "Enter");
  await wait(100);
  await press("Enter");
  await shot("26-settings-channels");
  await hold();
  await press("ArrowDown", "ArrowDown");
  await shot("27-settings-move");
  await press("Backspace");
  check("Back leaves it", await row(), "1CTN");
  await hold();
  await press("ArrowDown", "ArrowDown", "Enter");
  check("moves a channel", await row(), "3CTN");
  await press("Enter", "ArrowDown", "Enter");
  check("favourite", await saved("favourites"), '["ctn"]');
  await shot("28-settings-channel");
  await press("ArrowDown", "Enter", "ArrowDown", "Enter");
  await shot("29-settings-rename");
  check("Cancel comes first", await row(), "Cancel");
  await press("Enter", "Backspace", "Backspace", "Backspace", "ArrowDown", "Enter", "ArrowDown", "Enter", "ArrowUp", "Enter");
  check("order reset", await row(), "1CTN★");

  await press("Backspace", "Backspace", "Backspace");
  await wait(900);
  await expect("Settings");
  const off = await page.evaluate(() => {
    const [a, b] = [".launch", ".tile.is-focused .tile-face"].map((s) => document.querySelector(s).getBoundingClientRect());
    return Math.round(Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top)));
  });
  check("closes onto its tile, which has moved", off, 0);
  check("YouTube is gone from Home", await page.$$eval(".tile-label", (n) => n.some((t) => t.textContent === "YouTube")), false);
  await shot("31-home-forest");
  await press("ArrowUp");
  await shot("35-control-forest");

  // The screen saver: by itself, after a while.
  const saver = () => page.$eval(".saver", (n) => [n.classList.contains("is-on"), n.querySelectorAll("img.is-on").length].join());
  await press("Backspace");
  await page.evaluate(() => (localStorage["halo.saver"] = "0.02"));
  await press("ArrowLeft");
  await page.waitForSelector(".saver.is-on img.is-on");
  await wait(1500);
  await shot("39-saver");
  check("screen saver covers everything", await page.evaluate(() => [[5, 5], [1915, 1075]].every(([x, y]) => !!document.elementFromPoint(x, y).closest(".saver"))), true);
  const before = await title();
  await page.evaluate(() => (localStorage["halo.saver"] = "0"));
  await press("Enter");
  check("a button only ends it", [(await saver()).split(",")[0], await title() === before, await page.$eval(".launch", (n) => n.classList.contains("is-open"))], "false,true,false");
  await wait(700);
  check("and its pictures are let go", await saver(), "false,0");

  // A photo, from the start; the first tile is Home's own.
  await page.evaluate(() => localStorage.setItem("halo.wallpaper", '"Autumn"'));
  await page.reload();
  await page.waitForSelector(".tile.is-focused");
  await wait(1200); // Control Center's glass comes after Home
  await shot("36-home-photo");
  await press("ArrowUp");
  await shot("37-control-photo");
}

try {
  await Promise.all([walkHome(), walkLiveTv(), walkPretendTv(), walkSettings()]);
} finally {
  await browser.close();
}
if (errors.length) {
  console.error("Problems:\n  " + errors.join("\n  "));
  process.exit(1);
}
console.log("Preview walkthrough passed; screenshots in dist/shots/png");
