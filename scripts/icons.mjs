// Fetches tvOS app icons into icons-local/ for personal use. Git ignores them.
// Each app listed with a store id in src/platform/app-icons.json gets the wide TV
// icon from its App Store page. Drawn icons in icons-local/drawn/ are left alone.
// Usage: npm run icons

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "icons-local");
const SIZE = { width: 800, height: 480 };

const TESTFLIGHT = 899247664;
const library = JSON.parse(readFileSync(join(root, "src", "platform", "app-icons.json"), "utf8")).filter((a) => a.store);

async function get(url) {
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`${r.status} from ${url}`);
  return Buffer.from(await r.arrayBuffer());
}

/** The icon's most colourful tone, for the glow behind the Home screen. */
async function accent(image) {
  const { data } = await sharp(image).resize(30, 18).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0];
  let total = 0;
  for (let i = 0; i < data.length; i += 3) {
    const rgb = [data[i], data[i + 1], data[i + 2]];
    const weight = (Math.max(...rgb) - Math.min(...rgb)) ** 2 + 1;
    total += weight;
    rgb.forEach((v, c) => (sum[c] += v * weight));
  }
  return `rgb(${sum.map((v) => Math.round(v / total)).join(", ")})`;
}

const manifest = {};
async function keep(key, image) {
  await image.clone().resize({ ...SIZE, fit: "fill", kernel: "lanczos3" }).webp({ quality: 92 }).toFile(join(out, key + ".webp"));
  manifest[key] = await accent(await image.clone().png().toBuffer());
}

async function storePage(id) {
  const page = (await get(`https://apps.apple.com/us/app/id${id}?platform=tv`)).toString();
  return {
    title: page.match(/<title>([^<]*)/)?.[1] ?? "",
    icon: page.match(/https:\/\/is1-ssl\.mzstatic\.com\/image\/thumb\/[^"\s]+?\.lsr\//)?.[0],
  };
}

mkdirSync(out, { recursive: true });
// Pages without a TV icon show TestFlight's instead, so learn that one to reject it.
const standIn = (await storePage(TESTFLIGHT)).icon;
if (!standIn) throw new Error("App Store pages have changed; the icon lookup needs updating");

async function fetchIcon(app) {
  const { title, icon } = await storePage(app.store);
  if (!app.names.some((n) => title.toLowerCase().includes(n.toLowerCase()))) throw new Error(`id belongs to "${title}"`);
  if (!icon || icon === standIn) throw new Error("no TV icon on its App Store page");
  await keep(app.icon, sharp(await get(icon + "800x480bb.png")));
}

// Four at a time, to be polite to the server.
const queue = library.slice();
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let app; (app = queue.shift()); ) {
      try {
        await fetchIcon(app);
        console.log(`ok ${app.names[0]}`);
      } catch (e) {
        console.log(`-  ${app.names[0]}: ${e.message}`);
      }
    }
  }),
);
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`${Object.keys(manifest).length} of ${library.length} icons in icons-local/`);
