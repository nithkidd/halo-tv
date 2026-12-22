import { blurred, makeBackdrop, newCanvas, release, type Rect } from "../engine/glass";
import { applyOrder, COLUMNS, moveIndex, moveItem } from "../engine/grid";
import { animate } from "../engine/motion";
import { Spring } from "../engine/spring";
import { load, save } from "../engine/store";
import type { AppInfo, Key, Platform } from "../platform/types";
import { el, toast } from "../ui/dom";
import { glassPane } from "../ui/glass-pane";
import { launchView } from "../ui/launch";
import { createTile, type Tile } from "../ui/tile";
import { drawWallpaper } from "../ui/wallpaper";
import { mountLiveTv } from "./live-tv";

const COLUMN = 300; // 260 px tile + 40 px gap
const DOCK: Rect = { x: 40, y: 782, width: 1840, height: 230 };
const DOCK_TILE_Y = DOCK.y + 37;
const GRID_Y = 1060; // the first row peeks in below the dock
const ROW = 260; // 156 px tile + 104 px gap
const GRID_SCROLL = DOCK.y - 60; // takes the dock to the top of the screen
const CLOCK: Rect = { x: 1668, y: 48, width: 172, height: 64 };

const BLOOM_MS = 300;
const LIVE_MS = 220; // lets the tile mostly fill the screen before Live TV fades in

export interface Home {
  /** Replaces the apps, leaving those that stay as they are. */
  setApps(apps: AppInfo[]): void;
}

export function mountHome(stage: HTMLElement, platform: Platform, apps: AppInfo[]): Home {
  // --- Backdrop
  const wallpaper = drawWallpaper();
  const soft = dimmed(blurred(wallpaper, 44, 1.2, 0.25));
  wallpaper.className = "layer";
  soft.className = "layer wallpaper-soft";
  stage.append(wallpaper);
  const blooms = [new Image(), new Image()];
  blooms.forEach((n) => {
    n.className = "layer bloom";
    stage.append(n);
  });
  stage.append(soft);

  // --- Glass, baked for the resting and the scrolled position
  const clear = makeBackdrop(wallpaper);
  const dim = makeBackdrop(soft);
  const dock = glassPane("dock", 58, { rect: DOCK, backdrop: clear }, { rect: { ...DOCK, y: DOCK.y - GRID_SCROLL }, backdrop: dim });
  const clock = glassPane("clock-pane", 32, { rect: CLOCK, backdrop: clear });
  place(dock.node, DOCK);
  place(clock.node, CLOCK);
  release(clear.sharp, clear.frosted, dim.sharp, dim.frosted);
  startClock(clock.node);

  // --- Content
  const scroller = el("layer scroll", stage);
  const shelf = el("layer shelf", scroller);
  scroller.append(dock.node);
  let tiles: Tile[] = applyOrder(apps, load("order", [])).map(createTile);
  tiles.forEach((t) => scroller.append(t.node));
  stage.append(clock.node);
  const launcher = launchView(stage);
  const liveTv = platform.tuner && mountLiveTv(stage, platform.tuner, () => launcher.close());

  let focused = 0;
  let editing = false;
  let launchTimer = 0;
  let bloomTimer = 0;

  const scroll = new Spring(0, 0.36, 1);
  const runScroll = animate([scroll], () => {
    const p = Math.min(1, Math.max(0, scroll.value / GRID_SCROLL));
    // Whole pixels: at a fraction the TV repaints every tile to keep it sharp.
    scroller.style.transform = `translate3d(0, ${-Math.round(scroll.value)}px, 0)`;
    soft.style.opacity = String(p);
    shelf.style.opacity = String(1 - p);
    dock.blend(p);
    clock.node.style.opacity = String(1 - Math.min(1, p * 2)); // gone before the dock gets there
  });

  function layout(instantly = false): void {
    tiles.forEach((t, i) => {
      const { x, y } = position(i);
      t.node.classList.toggle("in-dock", i < COLUMNS);
      t.place(x, y, instantly);
    });
  }

  function focus(index: number, direction?: Key): void {
    tiles[focused]?.focus(false);
    focused = index;
    const tile = tiles[index];
    if (!tile) return;
    tile.focus(true, direction);
    shelf.textContent = tile.app.name;
    bloom(tile.app);
    scroll.target = scrollFor(index, tiles.length);
    runScroll();
  }

  /**
   * Cross-fades a wash of the app's colour over the wallpaper, once the remote has been
   * still for a moment: on the TV it would cost the tiles some of their smoothness.
   */
  function bloom(app: AppInfo): void {
    clearTimeout(bloomTimer);
    bloomTimer = window.setTimeout(() => {
      const [next, previous] = blooms as [HTMLImageElement, HTMLImageElement];
      next.src = glow(app.colors[0]);
      next.classList.add("is-on");
      previous.classList.remove("is-on");
      blooms.reverse();
    }, BLOOM_MS);
  }

  function setEditing(on: boolean): void {
    editing = on;
    stage.classList.toggle("is-editing", on);
    if (!on) save("order", tiles.map((t) => t.app.id));
  }

  function launch(): void {
    const tile = tiles[focused];
    if (!tile) return;
    launcher.open(tile.app, { x: tile.x.target, y: tile.y.target - scroll.target });
    const failed = (e: unknown) => {
      console.error("Launch failed", tile.app.id, e);
      launcher.close();
      toast(stage, `${tile.app.name} couldn’t be opened`);
    };
    if (liveTv && tile.app.id === platform.tuner?.appId) {
      launchTimer = window.setTimeout(() => void liveTv.open().catch(failed), LIVE_MS);
    } else {
      platform.launch(tile.app.id).catch(failed); // at once: other apps take long enough to start
    }
  }

  function onKey(key: Key): void {
    if (liveTv?.isOpen()) return liveTv.onKey(key);
    if (launcher.isOpen()) {
      if (key === "back") {
        clearTimeout(launchTimer);
        launcher.close();
      }
      return;
    }
    if (editing && (key === "ok" || key === "back")) return setEditing(false);
    if (key === "hold") return setEditing(true);
    if (key === "ok") return launch();
    if (key === "back") return focus(0);

    const next = moveIndex(focused, key, tiles.length);
    if (next === focused) return;
    if (editing) {
      tiles = moveItem(tiles, focused, next);
      focused = next; // the held tile kept its focus, only its place changed
      layout();
    }
    focus(next, key);
  }

  layout(true);
  focus(0);
  platform.onKey(onKey);
  platform.onResume(() => {
    if (liveTv?.isOpen()) void liveTv.open();
    else launcher.close();
  });

  return {
    setApps(next) {
      const held = tiles[focused];
      const order = editing ? tiles.map((t) => t.app.id) : load("order", []);
      const old = tiles;
      tiles = applyOrder(next, order).map((app) => old.find((t) => t.app.id === app.id) || createTile(app));
      old.forEach((t) => tiles.indexOf(t) < 0 && t.node.remove());
      tiles.forEach((t) => old.indexOf(t) < 0 && scroller.append(t.node));
      layout(true);
      focused = held ? Math.max(0, tiles.indexOf(held)) : 0;
      focus(focused);
    },
  };
}

function position(index: number): { x: number; y: number } {
  const row = Math.floor(index / COLUMNS);
  return {
    x: 80 + (index % COLUMNS) * COLUMN,
    y: row === 0 ? DOCK_TILE_Y : GRID_Y + (row - 1) * ROW,
  };
}

/** Centres the focused row, without leaving a gap below the last one. */
function scrollFor(index: number, count: number): number {
  if (index < COLUMNS) return 0;
  const centred = position(index).y + 78 - 540;
  const end = position(count - 1).y + ROW - 1080;
  return Math.max(GRID_SCROLL, Math.min(centred, end));
}

const glows: Record<string, string> = {};

/** Light from the upper left, as a tiny picture to be stretched. */
function glow(color: string): string {
  return (glows[color] ||= (() => {
    const { canvas, ctx } = newCanvas(96, 54);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 96, 54);
    ctx.globalCompositeOperation = "destination-in"; // keeps the colour where the light is
    ctx.setTransform(84, 0, 0, 42, 12, 12);
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, "#000");
    light.addColorStop(1, "transparent");
    ctx.fillStyle = light;
    ctx.fillRect(-1, -1, 3, 3);
    return canvas.toDataURL();
  })());
}

function dimmed(source: HTMLCanvasElement): HTMLCanvasElement {
  const { canvas, ctx } = newCanvas(source.width, source.height);
  ctx.drawImage(source, 0, 0);
  ctx.fillStyle = "rgba(8, 10, 24, 0.3)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function place(node: HTMLElement, rect: Rect): void {
  node.style.left = rect.x + "px";
  node.style.top = rect.y + "px";
}

function startClock(pane: HTMLElement): void {
  const text = el("clock", pane);
  const tick = () => {
    const now = new Date();
    text.textContent = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setTimeout(tick, 60_000 - (now.getTime() % 60_000));
  };
  tick();
}
