// Build / dev-server for Project Halo.
//
// One source tree, separate outputs so they never overwrite each other:
//   dev   -> dist/dev   (live laptop preview, `npm run dev`)
//   web   -> dist/web   (static laptop preview)
//   shots -> dist/shots (what `npm run shots` tests)
//   tv    -> dist/tv    (Tizen .wgt payload; packaged later)
//
// The TV browser is Chromium 85, so we hard-target chrome85 and emit a single
// classic (IIFE) script — a .wgt loads from file://, where ES modules fail.

import * as esbuild from "esbuild";
import { cp, mkdir, rm, readdir, stat, writeFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const serve = args.includes("--serve");
const targetArg = (args.find((a) => a.startsWith("--target=")) ?? "--target=web").split("=")[1];
const target = serve ? "dev" : targetArg;
const outdir = join(root, "dist", target);

/** Optional fonts the owner supplies; see fonts-local/README.md. */
const localFonts = { "SF-Pro.woff2": "SF Pro", "NewYork.woff2": "New York" };

/** Optional tvOS icons; see icons-local/README.md. */
const iconDir = join(root, "icons-local");
const iconList = join(iconDir, "manifest.json");
const icons = existsSync(iconList) ? JSON.parse(readFileSync(iconList, "utf8")) : {};

async function copyStatic() {
  for (const name of Object.keys(icons)) {
    await cp(join(iconDir, name + ".webp"), join(outdir, "icons", name + ".webp"));
  }
  console.log(`tvOS icons: ${Object.keys(icons).length || "none, run npm run icons"}`);
  await cp(join(root, "src", "index.html"), join(outdir, "index.html"));
  let css = "";
  for (const [file, family] of Object.entries(localFonts)) {
    const src = join(root, "fonts-local", file);
    if (!existsSync(src)) continue;
    await cp(src, join(outdir, file));
    css += `@font-face { font-family: "${family}"; src: url("${file}"); font-weight: 1 1000; }\n`;
  }
  await writeFile(join(outdir, "fonts-local.css"), css);
  console.log(css.includes("SF Pro") ? "Font: SF Pro" : "Font: Inter (no SF Pro; see fonts-local/README.md)");
}

/** @type {esbuild.BuildOptions} */
const buildOptions = {
  entryPoints: [join(root, "src", "main.ts")],
  bundle: true,
  format: "iife",
  target: ["chrome85"],
  platform: "browser",
  outfile: join(outdir, "app.js"),
  sourcemap: serve ? "inline" : target !== "tv",
  minify: !serve && target === "tv",
  legalComments: "none",
  logLevel: "info",
  define: {
    __ICONS__: JSON.stringify(icons),
    "import.meta.env.TARGET": JSON.stringify(target),
    "import.meta.env.DEV": JSON.stringify(serve),
  },
  loader: {
    ".png": "file",
    ".jpg": "file",
    ".webp": "file",
    ".svg": "text",
    ".woff2": "file",
  },
};

async function clean() {
  await rm(outdir, { recursive: true, force: true });
  await mkdir(outdir, { recursive: true });
}

async function reportSize() {
  try {
    const files = await readdir(outdir);
    for (const f of files) {
      const s = await stat(join(outdir, f));
      if (s.isFile()) console.log(`  ${f}  ${(s.size / 1024).toFixed(1)} KiB`);
    }
  } catch {
    /* ignore */
  }
}

if (serve) {
  await clean();
  await copyStatic();
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  const { host, port } = await ctx.serve({ servedir: outdir, host: "127.0.0.1", port: 5173 });
  console.log(`\n  Halo preview  →  http://localhost:${port}  (listening on ${host}:${port})`);
  console.log("  Arrow keys = D-pad · Enter = OK · Backspace = Back · hold Enter = rearrange\n");
} else {
  await clean();
  await copyStatic();
  await esbuild.build(buildOptions);
  console.log(`\nBuilt '${target}' → dist/${target}`);
  await reportSize();
}
