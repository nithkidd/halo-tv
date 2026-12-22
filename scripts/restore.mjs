// Gives the Home button and power-on back to Samsung: npm run restore -- <the TV's IP address>
// It removes the watcher, the small separate app that brings Halo forward. Halo itself stays
// as an ordinary app; --all removes it too. --look only says what would be removed.
// Without this computer: on the TV, Apps > gear icon > Halo Watcher > Delete.

import { execFileSync } from "node:child_process";
import { join } from "node:path";

const studio = process.env.TIZEN_STUDIO || "D:/tizen-studio";
const sdb = join(studio, "tools", process.platform === "win32" ? "sdb.exe" : "sdb");
const args = process.argv.slice(2);
const address = args.find((a) => /^\d+(\.\d+){3}$/.test(a));
const WATCHER = "HaloWatch1.Watcher";
const HALO = "HaloTvHome.Halo";

const run = (...a) => execFileSync(sdb, a, { encoding: "utf8", timeout: 30_000 });

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (address) run("connect", address);
const connected = [...run("devices").matchAll(/^(\S+:\d+)\s+device\b/gm)].map((m) => m[1]);
const tv = address ? connected.find((d) => d.startsWith(address + ":")) : connected[0];
if (!tv) fail("No TV connected. Is it on? Try: npm run restore -- <the TV's IP address>");

function installed() {
  const list = run("-s", tv, "shell", "0", "applist");
  // Every TV lists Samsung's own programs, so without them the answer cannot be trusted.
  if (!list.includes("org.tizen.")) fail("The TV did not say which apps it has; nothing was removed");
  return (id) => list.includes(`'${id}'`);
}

const before = installed();
const remove = (args.includes("--all") ? [WATCHER, HALO] : [WATCHER]).filter(before);
if (!remove.length) {
  console.log("Nothing to remove: Home and power-on are Samsung's already");
} else if (args.includes("--look")) {
  console.log(`Would remove: ${remove.join(", ")}`);
} else {
  for (const id of remove) run("-s", tv, "shell", "0", "vd_appuninstall", id);
  const after = installed();
  const left = remove.filter(after);
  if (left.length) fail(`Still on the TV: ${left.join(", ")}. Delete it there: Apps > gear icon > Delete`);
  console.log(`Removed: ${remove.join(", ")}`);
}
