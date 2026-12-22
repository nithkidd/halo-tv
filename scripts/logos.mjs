// Downloads the channel logos listed in src/platform/channels.json to
// icons-local/channels/ (private, see icons-local/README.md).

import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "icons-local", "channels");
mkdirSync(out, { recursive: true });

async function fetchLogo({ id, logo, card = "#fff", keepTop = 1 }) {
  const res = await fetch(logo, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const source = Buffer.from(await res.arrayBuffer());
  const { width, height } = await sharp(source).metadata();
  const part = await sharp(source).extract({ left: 0, top: 0, width, height: Math.round(height * keepTop) }).png().toBuffer();
  // On the colour of the card behind it.
  const trimmed = await sharp(part).flatten({ background: card }).trim({ threshold: 12 }).png().toBuffer();
  await sharp(trimmed).resize(480, 288, { fit: "inside", kernel: "lanczos3" }).webp({ quality: 92 }).toFile(join(out, id + ".webp"));
}

const channels = JSON.parse(readFileSync(join(root, "src", "platform", "channels.json"), "utf8")).filter((c) => c.logo);
const results = await Promise.allSettled(channels.map(fetchLogo));
results.forEach((r, i) => r.status === "rejected" && console.log(`-  ${channels[i].name}: ${r.reason.message}`));
console.log(`${results.filter((r) => r.status === "fulfilled").length} of ${channels.length} channel logos in icons-local/channels/`);
