// Fetches tvOS app icons into icons-local/ for personal use. Git ignores them.
//   Apple's own apps: cut from the Home Screen picture in the Apple TV User Guide
//   Other apps:       the wide TV icon on their App Store page
// Usage: npm run icons

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const out = join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "icons-local");
const SIZE = { width: 604, height: 362 }; // twice a tile, a little over its focused size

const GUIDE = "https://support.apple.com/guide/tv/change-appearance-settings-";
const GUIDE_INDEX = "https://support.apple.com/guide/tv/toc";
const PICTURE = { alt: "Home Screen shown in light mode", width: 1147, height: 644 };
// In reading order on that picture.
const onPicture = [
  "tv", "arcade", "photos", "facetime", "music", "fitness",
  "sing", "appstore", "podcasts", "search", "computers", "settings",
];

const TESTFLIGHT = 899247664;
const store = {
  netflix: 363590051,
  youtube: 544007664,
  primevideo: 545519333,
  disneyplus: 1446075923,
  spotify: 324684580,
  plex: 383457673,
  viki: 445553058,
  ted: 376183339,
  twitch: 460177396,
  hbomax: 1666653815,
  vlc: 650377962,
  crunchyroll: 329913454,
};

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

async function fromGuide() {
  const index = (await get(GUIDE_INDEX)).toString();
  const id = index.match(/change-appearance-settings-(atvb?[0-9a-z]+)/)?.[1];
  if (!id) throw new Error("the guide page has moved");
  const page = (await get(`${GUIDE}${id}/tvos`)).toString();
  const tag = page.match(new RegExp(`<img[^>]*alt="${PICTURE.alt}"[^>]*>`))?.[0];
  const src = tag?.match(/src="([^"]+)"/)?.[1];
  if (!src) throw new Error("the Home Screen picture is gone");
  const picture = await get(new URL(src, "https://support.apple.com").href);
  const { width, height } = await sharp(picture).metadata();
  if (width !== PICTURE.width || height !== PICTURE.height) throw new Error("the Home Screen picture changed; positions need updating");
  for (const [i, key] of onPicture.entries()) {
    const left = Math.round(54.6 + (i % 6) * 177.7);
    const top = Math.round(60.3 + Math.floor(i / 6) * 155);
    await keep(key, sharp(picture).removeAlpha().extract({ left, top, width: 147, height: 88 }));
  }
}

async function storeIcon(id) {
  const page = (await get(`https://apps.apple.com/us/app/id${id}?platform=tv`)).toString();
  return page.match(/https:\/\/is1-ssl\.mzstatic\.com\/image\/thumb\/[^"\s]+?\.lsr\//)?.[0];
}

mkdirSync(out, { recursive: true });
// Pages without a TV icon show TestFlight's instead, so learn that one to reject it.
const stand_in = await storeIcon(TESTFLIGHT);
const jobs = [
  ["Apple's apps", fromGuide],
  ...Object.entries(store).map(([key, id]) => [
    key,
    async () => {
      const url = await storeIcon(id);
      if (!url || url === stand_in) throw new Error("no TV icon on its App Store page");
      await keep(key, sharp(await get(url + "800x480bb.png")));
    },
  ]),
];
const results = await Promise.allSettled(jobs.map(([, job]) => job()));
results.forEach((r, i) => {
  console.log(r.status === "fulfilled" ? `ok ${jobs[i][0]}` : `!  ${jobs[i][0]}: ${r.reason.message}`);
  if (r.status === "rejected") process.exitCode = 1;
});
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`${Object.keys(manifest).length} icons in icons-local/`);
