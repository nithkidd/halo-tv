// Tries the TV test app (probe/) on the laptop: once as a plain browser, where every
// TV question must fail politely, and once against a pretend TV, where all must pass.

import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const executablePath = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((p) => p && existsSync(p));

function pretendTv(iconPath) {
  // Tizen objects keep their values on the prototype, which JSON leaves out.
  class Channel {
    get major() { return 7; }
    get channelName() { return "CTN"; }
  }
  window.tizen = {
    application: { getAppsInfo: (ok) => ok([{ id: "a", name: "A", show: true, iconPath }]) },
    tvwindow: { show: (ok) => ok(["1200px"], "MAIN"), getSource: () => ({ type: "TV", number: 1 }) },
    tvchannel: { getCurrentChannel: () => new Channel(), getChannelList: (ok) => ok([new Channel()]), getProgramList: (c, t, ok) => ok([{ title: "News" }]) },
    time: { getCurrentDateTime: () => 1 },
    tvinputdevice: { getSupportedKeys: () => [{ name: "ChannelUp", code: 427 }] },
    tvaudiocontrol: { getVolume: () => 9, isMute: () => false },
    systeminfo: { getPropertyValue: (name, ok) => ok({ connected: [], disconnected: [] }) },
  };
}

const errors = [];
const browser = await puppeteer.launch({ executablePath, headless: true, defaultViewport: { width: 1920, height: 1080 } });

async function run(onTv) {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  if (onTv) await page.evaluateOnNewDocument(pretendTv, "/" + join(root, "probe", "icon.png").replace(/\\/g, "/"));
  await page.goto(pathToFileURL(join(root, "probe", "index.html")).href);
  await page.waitForFunction("window.report.done", { timeout: 30_000, polling: 100 });
  await page.screenshot({ path: join(root, "dist", onTv ? "probe-tv.png" : "probe-laptop.png") });
  return page.evaluate("window.report");
}

try {
  await mkdir(join(root, "dist"), { recursive: true });
  const [laptop, tv] = await Promise.all([run(false), run(true)]);
  for (const [name, r] of Object.entries(tv)) if (name !== "done" && !r.ok) errors.push(`pretend TV: ${name}: ${r.value}`);
  if (laptop["Channel list"].ok || laptop["Antenna picture"].ok) errors.push("claims TV features on a laptop");
  if (tv["Channel list"].value[0]?.channelName !== "CTN") errors.push("loses channel details");
} finally {
  await browser.close();
}
if (errors.length) {
  console.error("Problems:\n  " + errors.join("\n  "));
  process.exit(1);
}
console.log("Probe works; screenshots in dist/");
