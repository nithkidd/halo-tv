// Build / dev-server for Project Halo.
//
// One source tree, two outputs:
//   web  -> dist/web  (laptop preview; served by `npm run dev`)
//   tv   -> dist/tv   (Tizen .wgt payload; packaged later)
//
// The TV browser is Chromium 85, so we hard-target chrome85 and emit a single
// classic (IIFE) script — a .wgt loads from file://, where ES modules fail.

import * as esbuild from "esbuild";
import { cp, mkdir, rm, readdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const serve = args.includes("--serve");
const targetArg = (args.find((a) => a.startsWith("--target=")) ?? "--target=web").split("=")[1];
const target = serve ? "web" : targetArg;
const outdir = join(root, "dist", target);

/** Static files copied verbatim into the output, if present. */
const staticDirs = ["styles", "assets", "fonts"];
const staticFiles = ["index.html"];

async function copyStatic() {
  for (const f of staticFiles) {
    const src = join(root, "src", f);
    if (existsSync(src)) await cp(src, join(outdir, f));
  }
  for (const d of staticDirs) {
    const src = join(root, "src", d);
    if (existsSync(src)) await cp(src, join(outdir, d), { recursive: true });
  }
}

/** @type {esbuild.BuildOptions} */
const buildOptions = {
  entryPoints: [join(root, "src", "main.ts")],
  bundle: true,
  format: "iife",
  target: ["chrome85"],
  platform: "browser",
  outfile: join(outdir, "app.js"),
  sourcemap: serve ? "inline" : target === "web",
  minify: !serve && target === "tv",
  legalComments: "none",
  logLevel: "info",
  define: {
    "import.meta.env.TARGET": JSON.stringify(target),
    "import.meta.env.DEV": JSON.stringify(serve),
  },
  loader: {
    ".png": "file",
    ".jpg": "file",
    ".webp": "file",
    ".svg": "file",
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
  console.log("  Arrow keys = D-pad · Enter = OK · Backspace = Back · F = fullscreen\n");
} else {
  await clean();
  await copyStatic();
  await esbuild.build(buildOptions);
  console.log(`\nBuilt '${target}' → dist/${target}`);
  await reportSize();
}
