import { blurred, makeBackdrop, newCanvas, release, type Rect } from "../engine/glass";
import { applyOrder, COLUMNS, moveIndex, moveItem } from "../engine/grid";
import { load, save } from "../engine/store";
import type { AppInfo, Key, Platform, Volume } from "../platform/types";
import { el, toast } from "../ui/dom";
import { glassPane } from "../ui/glass-pane";
import { launchView } from "../ui/launch";
import { createTile, TILE, type Tile } from "../ui/tile";
import { stepVolume, volumeHud } from "../ui/volume-hud";
import { screenSaver } from "../ui/saver";
import { nightTimer } from "../ui/night";
import { drawWallpaper } from "../ui/wallpaper";
import { controlCenter } from "./control-center";
import { mountInputs } from "./inputs";
import type { Inside } from "./inside";
import { mountLiveTv } from "./live-tv";
import { mountSettings } from "./settings";

const COLUMN = 300; // 260 px tile + 40 px gap
const DOCK: Rect = { x: 40, y: 782, width: 1840, height: 230 };
const DOCK_TILE_Y = DOCK.y + 37;
const GRID_Y = 1060; // the first row peeks in below the dock
const ROW = 260; // 156 px tile + 104 px gap
const GRID_SCROLL = DOCK.y - 60; // takes the dock to the top of the screen
const CLOCK: Rect = { x: 1668, y: 48, width: 172, height: 64 };

const REST_MS = 300; // the remote is still: time for work that would disturb the movement

export interface Home {
  /** Replaces the apps, leaving those that stay as they are. */
  setApps(apps: AppInfo[]): void;
}

export function mountHome(stage: HTMLElement, platform: Platform, apps: AppInfo[]): Home {
  // --- Backdrop
  const paint = () => {
    const sharp = drawWallpaper(load("wallpaper", ""));
    const soft = dimmed(blurred(sharp, 44, 1.2, 0.25));
    sharp.className = "layer";
    soft.className = "layer wallpaper-soft";
    return { sharp, soft };
  };
  let { sharp: wallpaper, soft } = paint();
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
  const dock = glassPane("dock", 58, DOCK, { ...DOCK, y: DOCK.y - GRID_SCROLL });
  const clock = glassPane("clock-pane", 32, CLOCK);
  dock.bake(clear, dim);
  clock.bake(clear);
  place(dock.node, DOCK);
  place(clock.node, CLOCK);
  startClock(clock.node);

  // --- Content
  const scroller = el("layer scroll", stage);
  const shelf = el("layer shelf", scroller);
  scroller.append(dock.node);
  const shown = () => {
    const hidden = load("hidden", []);
    return apps.filter((a) => hidden.indexOf(a.id) < 0);
  };
  let tiles: Tile[] = applyOrder(shown(), load("order", [])).map(createTile);
  tiles.forEach((t) => scroller.append(t.node));
  stage.append(clock.node);
  const sweep = el("sweep", scroller);
  const launcher = launchView(stage);
  const inside: Inside[] = [];
  if (platform.tuner) inside.push(mountLiveTv(stage, platform.tuner, () => backHome()));
  if (platform.inputs) inside.push(mountInputs(stage, platform.inputs, () => backHome()));
  inside.push(
    mountSettings(
      stage,
      platform,
      {
        apps: () => apps,
        canHide: (app) => app.id !== platform.settingsId && !inside.some((s) => s.appId === app.id),
        arranged: () => arrangeTiles(load("order", [])),
        arrange: () => setEditing(true),
        look,
        screenSaver: () => saver.start(),
        backdrop(into) {
          const ctx = into.getContext("2d");
          if (!ctx) return;
          ctx.drawImage(wallpaper, 0, 0, into.width, into.height);
          ctx.fillStyle = "rgba(4, 8, 22, 0.42)";
          ctx.fillRect(0, 0, into.width, into.height);
        },
      },
      () => {
        const tile = tiles[focused];
        backHome(tile && corner(tile)); // hiding apps may have moved it
      },
    ),
  );
  const opened = () => inside.find((s) => s.isOpen());

  const has = (id: string) => apps.some((a) => a.id === id);
  const control = controlCenter(
    stage,
    platform,
    {
      inputs: platform.inputs && (() => openTile((a) => a.id === platform.inputs?.appId)),
      settings: has(platform.settingsId) ? () => openTile((a) => a.id === platform.settingsId) : undefined,
      arrange: () => setEditing(true),
      sleepAt: () => night.at(),
      sleepIn: (minutes) => night.set(minutes),
      leave: (name, open) =>
        void open().catch((e) => {
          console.error("Shortcut failed", name, e);
          toast(stage, `${name} couldn’t be opened`);
        }),
      channel: (id) => openTile((a) => a.id === platform.tuner?.appId, id),
    },
    (open) => {
      stage.classList.toggle("is-control", open);
      tiles[focused]?.focus(!open); // only one thing at a time has the focus
      if (!open) arrive(() => [0, 0, 0.9]);
    },
  );
  release(dim.sharp, dim.frosted);
  // Home comes first; nobody opens Control Center this soon.
  setTimeout(() => {
    control.bake(clear);
    release(clear.sharp, clear.frosted);
  }, REST_MS * 5);

  let painted = load("wallpaper", "");
  /** Applies the wallpaper, glass and motion chosen in Settings. */
  function look(): void {
    stage.classList.toggle("is-solid", load("solid", false));
    stage.classList.toggle("is-calm", load("calm", false));
    if (load("wallpaper", "") === painted) return;
    painted = load("wallpaper", "");
    const next = paint();
    stage.replaceChild(next.sharp, wallpaper);
    stage.replaceChild(next.soft, soft);
    release(wallpaper, soft);
    ({ sharp: wallpaper, soft } = next);
    const [bright, dark] = [makeBackdrop(wallpaper), makeBackdrop(soft)];
    dock.bake(bright, dark);
    clock.bake(bright);
    control.bake(bright);
    release(bright.sharp, bright.frosted, dark.sharp, dark.frosted);
  }
  look();

  // Not over Live TV or another input, nor while an app is opening.
  const saver = screenSaver(stage, () => {
    const screen = opened();
    return night.isOn() || (screen ? screen.appId !== platform.settingsId : launcher.isOpen());
  });

  const night = nightTimer(stage, (at) => platform.sleepAt?.(at), () => {
    saver.stop();
    control.close();
    opened()?.close();
  });

  const hud = platform.volume && volumeHud(stage, platform.volume);

  let focused = 0;
  let editing = false;
  let restTimer = 0;

  let scrolled = 0;

  function scrollTo(y: number): void {
    if (y === scrolled) return;
    scrolled = y;
    scroller.style.transform = `translate3d(0, ${-y}px, 0)`;
    dock.moved(y > 0);
    stage.classList.toggle("is-scrolled", y > 0);
  }

  function layout(): void {
    tiles.forEach((t, i) => {
      const { x, y } = position(i);
      t.node.classList.toggle("in-dock", i < COLUMNS);
      t.place(x, y);
    });
  }

  function focus(index: number, lean?: string): void {
    tiles[focused]?.focus(false);
    sweep.classList.remove("is-on");
    focused = index;
    const tile = tiles[index];
    if (!tile) return;
    tile.focus(true, lean);
    shelf.textContent = tile.app.name;
    clearTimeout(restTimer);
    restTimer = window.setTimeout(() => {
      bloom(tile.app);
      if (launcher.isOpen()) return;
      launcher.prepare(tile.app, corner(tile));
      if (control.isOpen() || editing) return;
      sweep.style.left = tile.x + "px";
      sweep.style.top = tile.y + "px";
      sweep.classList.add("is-on");
    }, REST_MS);
    scrollTo(scrollFor(index, tiles.length));
  }

  /** Where a tile rests on the screen. */
  const corner = (tile: Tile) => ({ x: tile.x, y: tile.y - scrolled });

  /**
   * Brings the tiles on screen to their places one after another. `from` says how far away
   * and how large each starts, or nothing for one that stays.
   */
  function arrive(from: (tile: Tile) => [number, number, number] | undefined): void {
    const coming = tiles.filter((tile) => {
      const { y } = corner(tile);
      const start = y > -TILE.height && y < 1080 && from(tile);
      if (start) tile.displace(...start);
      return start;
    });
    scroller.offsetWidth; // be there, then come back
    coming.forEach((tile, i) => tile.settle(i * 18));
  }

  /** Closes an opened app onto its tile, while the others close in around it. */
  function backHome(to?: { x: number; y: number }): void {
    launcher.close(to);
    const held = tiles[focused];
    if (held) arrive((t) => (t === held ? undefined : [(t.x - held.x) * 0.1, (t.y - held.y) * 0.1, 0.86]));
  }

  /** Cross-fades a wash of the app's colour over the wallpaper. */
  function bloom(app: AppInfo): void {
    const [next, previous] = blooms as [HTMLImageElement, HTMLImageElement];
    next.src = glow(app.colors[0]);
    next.classList.add("is-on");
    previous.classList.remove("is-on");
    blooms.reverse();
  }

  function setEditing(on: boolean): void {
    editing = on;
    stage.classList.toggle("is-editing", on);
    if (!on) save("order", tiles.map((t) => t.app.id));
  }

  function launch(target?: string): void {
    const tile = tiles[focused];
    if (!tile) return;
    launcher.open(tile.app, corner(tile));
    const failed = (e: unknown) => {
      console.error("Launch failed", tile.app.id, e);
      launcher.close();
      toast(stage, `${tile.app.name} couldn’t be opened`);
    };
    const own = inside.find((s) => s.appId === tile.app.id);
    // At once: other apps take long enough to start.
    (own ? own.open(target) : platform.launch(tile.app.id)).catch(failed);
  }

  function openTile(is: (app: AppInfo) => boolean, target?: string): void {
    const index = tiles.findIndex((t) => is(t.app));
    if (index < 0) return;
    focus(index);
    launch(target);
  }

  function changeVolume(volume: Volume, key: Key): void {
    if (key === "mute") volume.mute(!volume.get().muted);
    else stepVolume(volume, key === "volume-up" ? 1 : -1);
    if (control.isOpen()) control.refresh();
    else hud?.();
  }

  function onKey(key: Key): void {
    if (saver.isOn()) return saver.stop();
    saver.touch();
    if (night.isOn()) return night.wake();
    if (key === "volume-up" || key === "volume-down" || key === "mute") {
      return platform.volume && changeVolume(platform.volume, key);
    }
    const screen = opened();
    if (screen) {
      // Over a picture the TV's own settings are of more use, and it stays on.
      if (key === "settings" && screen.appId !== platform.settingsId) return void platform.system?.settings().catch((e) => console.error("TV settings did not open", e));
      return screen.onKey(key);
    }
    if (launcher.isOpen()) {
      if (key === "back") launcher.close();
      return;
    }
    if (key === "settings") {
      control.close();
      if (editing) setEditing(false);
      return openTile((a) => a.id === platform.settingsId);
    }
    if (key === "control" && !editing) return control.isOpen() ? control.close() : control.open();
    if (control.isOpen()) return control.onKey(key);
    if (editing && (key === "ok" || key === "back")) return setEditing(false);
    if (key === "hold") return setEditing(true);
    if (key === "ok") return launch();
    if (key === "back") return focus(0);

    const next = moveIndex(focused, key, tiles.length);
    if (key === "up" && next === focused && !editing) return control.open();
    if (next === focused) return;
    if (editing) {
      tiles = moveItem(tiles, focused, next);
      focused = next; // the held tile kept its focus, only its place changed
      layout();
    }
    focus(next, editing ? undefined : key);
  }

  /** Shows the apps that belong on Home, leaving the tiles that stay as they are. */
  function arrangeTiles(order: string[]): void {
    const held = tiles[focused];
    const old = tiles;
    tiles = applyOrder(shown(), order).map((app) => old.find((t) => t.app.id === app.id) || createTile(app));
    old.forEach((t) => tiles.indexOf(t) < 0 && t.node.remove());
    tiles.forEach((t) => old.indexOf(t) < 0 && scroller.append(t.node));
    layout();
    focused = held ? Math.max(0, tiles.indexOf(held)) : 0;
    focus(focused);
  }

  layout();
  focus(0);
  stage.classList.add("is-arriving");
  tiles.forEach((tile) => corner(tile).y < 1080 && tile.displace(0, 240, 0.9));
  // Once the first picture is there; the TV is busy until then.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      stage.classList.remove("is-arriving");
      tiles.forEach((tile, i) => tile.settle(60 + Math.min(i, 12) * 30));
    }),
  );
  platform.onKey(onKey);
  night.check();
  saver.touch();
  platform.onResume(() => {
    saver.stop();
    night.check();
    if (night.isOn()) return;
    const screen = opened();
    if (screen) void screen.open();
    else if (launcher.isOpen()) backHome();
    control.close();
  });

  return {
    setApps(next) {
      apps = next;
      arrangeTiles(editing ? tiles.map((t) => t.app.id) : load("order", []));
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
