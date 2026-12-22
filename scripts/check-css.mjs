// Chromium-85 guardrail.
//
// The target TV runs Chromium 85. This scan fails the build if the source uses
// a CSS or JS feature newer than that, so a regression is caught on the laptop
// instead of as a blank screen on the TV. Each rule links the feature to the
// Chromium version that introduced it.

import { readdir, readFile } from "node:fs/promises";
import { join, resolve, extname, relative } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scanRoots = ["src", "probe"];

/** @typedef {{ re: RegExp, feature: string, since: string, hint?: string }} Rule */

/** @type {Rule[]} */
const cssRules = [
  { re: /(^|[{;\s])inset\s*:/m, feature: "`inset` shorthand", since: "Chromium 87", hint: "use top/right/bottom/left" },
  { re: /aspect-ratio\s*:/, feature: "`aspect-ratio`", since: "Chromium 88", hint: "size with padding-top % trick" },
  { re: /:has\s*\(/, feature: "`:has()`", since: "Chromium 105", hint: "toggle a class in JS instead" },
  { re: /:focus-visible/, feature: "`:focus-visible`", since: "Chromium 86", hint: "manage a .is-focused class" },
  { re: /:is\s*\(/, feature: "`:is()`", since: "Chromium 88", hint: "expand the selector list" },
  { re: /:where\s*\(/, feature: "`:where()`", since: "Chromium 88", hint: "expand the selector list" },
  { re: /@container/, feature: "container queries", since: "Chromium 105" },
  { re: /container-type\s*:/, feature: "`container-type`", since: "Chromium 105" },
  { re: /\d(dvh|dvw|dvmin|dvmax|svh|lvh)\b/, feature: "dynamic viewport units (dvh/svh/lvh)", since: "Chromium 108", hint: "use vh" },
  { re: /color-mix\s*\(/, feature: "`color-mix()`", since: "Chromium 111", hint: "precompute the colour" },
  { re: /text-wrap\s*:/, feature: "`text-wrap`", since: "Chromium 114" },
];

/** @type {Rule[]} */
const cssWarnRules = [
  { re: /accent-color\s*:/, feature: "`accent-color`", since: "Chromium 93 (cosmetic)" },
  { re: /scrollbar-(width|color)\s*:/, feature: "`scrollbar-*`", since: "Chromium 121 (cosmetic)" },
  { re: /backdrop-filter\s*:/, feature: "`backdrop-filter` without -webkit- prefix nearby", since: "needs -webkit- on some builds" },
];

/** @type {Rule[]} */
const jsRules = [
  { re: /\.replaceChildren\s*\(/, feature: "`Node.replaceChildren()`", since: "Chromium 86", hint: "clear + append" },
  { re: /navigator\.userAgentData/, feature: "`navigator.userAgentData`", since: "Chromium 90", hint: "parse navigator.userAgent" },
  { re: /\.at\s*\(\s*-/, feature: "`Array/String.prototype.at()`", since: "Chromium 92", hint: "use [len-1]" },
  { re: /structuredClone\s*\(/, feature: "`structuredClone()`", since: "Chromium 98" },
  { re: /Object\.hasOwn\s*\(/, feature: "`Object.hasOwn()`", since: "Chromium 93", hint: "use hasOwnProperty" },
];

async function* walk(dir) {
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "node_modules" || e.name === "dist") continue;
      yield* walk(p);
    } else {
      yield p;
    }
  }
}

function stripCssComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, "");
}

// For the backdrop-filter warning: only warn when no -webkit- form is present at all.
function backdropNeedsPrefix(css) {
  return /backdrop-filter\s*:/.test(css) && !/-webkit-backdrop-filter\s*:/.test(css);
}

const errors = [];
const warnings = [];

for (const r of scanRoots) {
  for await (const file of walk(join(root, r))) {
    const ext = extname(file);
    const rel = relative(root, file);
    let text;
    try {
      text = await readFile(file, "utf8");
    } catch {
      continue;
    }

    if (ext === ".css") {
      const css = stripCssComments(text);
      for (const rule of cssRules) {
        if (rule.re.test(css)) errors.push({ rel, rule });
      }
      for (const rule of cssWarnRules) {
        if (rule.feature.startsWith("`backdrop-filter`")) {
          if (backdropNeedsPrefix(css)) warnings.push({ rel, rule });
        } else if (rule.re.test(css)) {
          warnings.push({ rel, rule });
        }
      }
    } else if (ext === ".ts" || ext === ".js" || ext === ".mjs") {
      for (const rule of jsRules) {
        if (rule.re.test(text)) errors.push({ rel, rule });
      }
    }
  }
}

for (const w of warnings) {
  console.warn(`  warn  ${w.rel}: ${w.rule.feature} — ${w.rule.since}`);
}

if (errors.length) {
  console.error("\nChromium-85 guardrail: blocked features found\n");
  for (const e of errors) {
    const hint = e.rule.hint ? `  (${e.rule.hint})` : "";
    console.error(`  error ${e.rel}: ${e.rule.feature} needs ${e.rule.since}${hint}`);
  }
  console.error(`\n${errors.length} blocked feature(s). The TV runs Chromium 85.\n`);
  process.exit(1);
} else {
  console.log("Chromium-85 guardrail: OK");
}
