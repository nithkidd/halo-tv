import { animate } from "../engine/motion";
import { Spring } from "../engine/spring";
import type { AppInfo } from "../platform/types";
import { el } from "./dom";
import { paintFace, TILE } from "./tile";

// The focused tile, which is what the view grows from and must land on exactly.
const WIDTH = TILE.width * TILE.focus;
const HEIGHT = TILE.height * TILE.focus;

export interface LaunchView {
  isOpen(): boolean;
  /** Grows the focused tile whose resting corner is `from` until it fills the screen. */
  open(app: AppInfo, from: { x: number; y: number }): void;
  close(): void;
}

export function launchView(stage: HTMLElement): LaunchView {
  const node = el("layer launch", stage);
  const progress = new Spring(0, 0.38, 1);
  let origin = { x: 0, y: 0 };
  let back: HTMLElement | undefined;

  const run = animate([progress], () => {
    const p = Math.max(0, progress.value);
    const sx = mix(WIDTH / 1920, 1, p);
    const sy = mix(HEIGHT / 1080, 1, p);
    node.style.transform = `translate(${mix(origin.x, 0, p)}px, ${mix(origin.y, 0, p)}px) scale(${sx}, ${sy})`;
    // Nothing in here changes shape, which the TV would have to repaint: the round corners
    // grow along, and a square one behind them fills the screen's corners in the end.
    if (back) back.style.opacity = String(Math.max(0, (p - 0.92) / 0.08));
    node.style.opacity = String(Math.min(1, p * 12)); // melts into the tile it lands on
    if (progress.settled && progress.value === 0) node.style.display = "none";
  });

  return {
    isOpen: () => progress.target === 1,
    open(app, from) {
      origin = { x: from.x - (WIDTH - TILE.width) / 2, y: from.y - (HEIGHT - TILE.height) / 2 };
      node.innerHTML = "";
      back = el("launch-back", node);
      back.style.background = `linear-gradient(${app.colors[0]}, ${app.colors[1]})`;
      const glyph = paintFace(el("launch-face", node), app);
      // The screen is a little wider than a tile, so the icon widens on the way: 7 % in the end.
      glyph.querySelector("svg")?.setAttribute("preserveAspectRatio", "none");
      node.style.display = "block";
      progress.target = 1;
      run();
    },
    close() {
      progress.target = 0;
      run();
    },
  };
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
