// Puts Halo on the TV as an ordinary app and opens it: npm run tv -- <the TV's IP address>
// Needs Tizen Studio (TIZEN_STUDIO, or D:/tizen-studio), a certificate profile called
// "Halo" made for this TV, and Developer Mode with this computer's address.
// With --watcher it installs the watcher in watcher/ instead of Halo.
// With --debug it also prints the port of the TV's web inspector.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const studio = process.env.TIZEN_STUDIO || "D:/tizen-studio";
const windows = process.platform === "win32";
const sdb = join(studio, "tools", windows ? "sdb.exe" : "sdb");
const tizen = join(studio, "tools", "ide", "bin", windows ? "tizen.bat" : "tizen");
const debug = process.argv.includes("--debug");
const address = process.argv.slice(2).find((a) => /^\d+(\.\d+){3}$/.test(a));
const watcher = process.argv.includes("--watcher");
const APP = watcher ? "HaloWatch1.Watcher" : "HaloTvHome.Halo";

const run = (file, args) => execFileSync(file, args, { encoding: "utf8", timeout: 90_000 });
/** The tizen command is a batch file, which needs a shell and its own quoting. */
const runTizen = (...args) => execFileSync(`"${tizen}" ${args.map((a) => `"${a}"`).join(" ")}`, { encoding: "utf8", timeout: 90_000, shell: true });

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!existsSync(tizen)) fail(`Tizen Studio is not in ${studio}; set TIZEN_STUDIO`);
if (address) run(sdb, ["connect", address]);
const tv = run(sdb, ["devices"]).match(/^(\S+:\d+)\s+device\b/m)?.[1];
if (!tv) fail("No TV connected. Is it on? Try: npm run tv -- <the TV's IP address>");

const out = join(root, "dist", "package");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const app = join(out, "app");
for (const part of watcher ? ["watcher"] : ["dist/tv", "tizen"]) cpSync(join(root, part), app, { recursive: true });

runTizen("package", "-t", "wgt", "-s", "Halo", "-o", out, "--", app);
const built = readdirSync(out).find((f) => f.endsWith(".wgt"));
if (!built) fail("Packaging failed; is there a certificate profile called Halo?");
renameSync(join(out, built), join(out, "Halo.wgt"));
const result = runTizen("install", "-n", "Halo.wgt", "-s", tv, "--", out);
if (!/successfully installed/.test(result)) fail(result);

const opened = run(sdb, ["-s", tv, "shell", "0", debug ? "debug" : "was_execute", APP]);
if (!/successfully launched|\] (launched|resumed)/.test(opened)) fail(opened);
console.log(`${watcher ? "The watcher" : "Halo"} is on the TV (${tv})`);
if (debug) console.log(opened.trim());
