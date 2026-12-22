// Unpacks SF Pro and New York from Apple's .dmg files into fonts-local/, keeping
// only Latin letters, punctuation and the symbols Halo shows (src/ui/symbols.json): the full SF Pro is 21 MB, too much for a TV.
// Usage: npm run fonts [-- <folder holding the .dmg or .ttf files>]   (default: Downloads)

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const from = resolve(process.argv[2] ?? join(homedir(), "Downloads"));
const zip = ["C:/Program Files/7-Zip/7z.exe", "C:/Program Files (x86)/7-Zip/7z.exe"].find(existsSync) ?? "7z";
const wanted = { "SF-Pro.dmg": "SF-Pro.ttf", "NY.dmg": "NewYork.ttf" };

const ranges = [
  [0x20, 0x7e], // basic Latin
  [0xa0, 0x24f], // accented Latin
  [0x1e00, 0x1eff], // Vietnamese and more
  [0x2010, 0x2044], // dashes, quotes, bullets
  [0x20a0, 0x20bf], // currencies
  [0x2190, 0x2193], // arrows
  [0x2212, 0x2212], // minus
];
const characters = ranges
  .map(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i)).join(""))
  .join("");
const symbols = Object.values(JSON.parse(readFileSync(join(root, "src", "ui", "symbols.json"), "utf8")))
  .map((code) => String.fromCodePoint(parseInt(code, 16)))
  .join("");

const files = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name));

/** A .dmg holds a .pkg, which holds a Payload, which holds an archive of files. */
function unpack(dmg, font, work) {
  let archive = dmg;
  for (let layer = 1; layer <= 5; layer++) {
    const out = join(work, String(layer));
    try {
      execFileSync(zip, ["x", "-y", `-o${out}`, archive], { stdio: "ignore" });
    } catch (e) {
      if (e.code === "ENOENT") throw new Error("7-Zip is needed: https://www.7-zip.org");
      // 7-Zip also reports harmless warnings this way; the search below decides.
    }
    const found = existsSync(out) ? files(out) : [];
    const hit = found.find((f) => basename(f) === font);
    if (hit) return hit;
    const next =
      found.find((f) => f.endsWith(".pkg")) ??
      found.find((f) => basename(f).startsWith("Payload")) ??
      (found.length === 1 ? found[0] : undefined);
    if (!next) break;
    archive = next;
  }
  throw new Error(`${font} was not found inside ${basename(dmg)}`);
}

for (const [dmg, font] of Object.entries(wanted)) {
  const source = join(from, dmg);
  const ready = join(from, font);
  if (!existsSync(source) && !existsSync(ready)) {
    console.log(`-  ${dmg} is not in ${from}`);
    continue;
  }
  const work = mkdtempSync(join(tmpdir(), "halo-fonts-"));
  try {
    const full = readFileSync(existsSync(ready) ? ready : unpack(source, font, work));
    const small = await subsetFont(full, font === "SF-Pro.ttf" ? characters + symbols : characters, { targetFormat: "woff2" });
    const name = font.replace(".ttf", ".woff2");
    writeFileSync(join(root, "fonts-local", name), small);
    console.log(`ok ${name}  ${Math.round(full.length / 1024)} KB -> ${Math.round(small.length / 1024)} KB`);
  } catch (e) {
    console.error(`!  ${e.message}`);
    process.exitCode = 1;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
