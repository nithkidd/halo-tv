// Unpacks SF Pro and New York from Apple's .dmg files into fonts-local/.
// Usage: npm run fonts [-- <folder holding the .dmg files>]   (default: Downloads)

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const from = resolve(process.argv[2] ?? join(homedir(), "Downloads"));
const zip = ["C:/Program Files/7-Zip/7z.exe", "C:/Program Files (x86)/7-Zip/7z.exe"].find(existsSync) ?? "7z";
const wanted = { "SF-Pro.dmg": "SF-Pro.ttf", "NY.dmg": "NewYork.ttf" };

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
  if (!existsSync(source)) {
    console.log(`-  ${dmg} is not in ${from}`);
    continue;
  }
  const work = mkdtempSync(join(tmpdir(), "halo-fonts-"));
  try {
    copyFileSync(unpack(source, font, work), join(root, "fonts-local", font));
    console.log(`ok ${font}`);
  } catch (e) {
    console.error(`!  ${e.message}`);
    process.exitCode = 1;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
