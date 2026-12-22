import { animate } from "../engine/motion";
import { Spring } from "../engine/spring";
import type { AppInfo } from "../platform/types";
import { el } from "./dom";
import { paintFace, TILE } from "./tile";

// The focused tile, which is what the view grows from and must land on exactly.
const WIDTH = TILE.width * TILE.focus;
const HEIGHT = TILE.height * TILE.focus;
const RADIUS = TILE.radius * TILE.focus;
const ART_WIDTH = 1800; // the icon keeps the tile's 5:3 on a 1080 px high screen

export interface LaunchView {
  isOpen(): boolean;
  /** Grows the focused tile whose resting corner is `from` until it fills the screen. */
  open(app: AppInfo, from: { x: number; y: number }): void;
  close(): void;
}

export function launchView(stage: HTMLElement): LaunchView {
  const node = el("layer launch", stage);
  const progress = new Spring(0, 0.5, 1);
  let origin = { x: 0, y: 0 };
  let glyph: HTMLElement | undefined;

  const run = animate([progress], () => {
    const p = Math.max(0, progress.value);
    const sx = mix(WIDTH / 1920, 1, p);
    const sy = mix(HEIGHT / 1080, 1, p);
    node.style.transform = `translate(${mix(origin.x, 0, p)}px, ${mix(origin.y, 0, p)}px) scale(${sx}, ${sy})`;
    // Divided by the scale to stay as round as the tile. One radius for both directions,
    // on a box that paints nothing itself: the graphics chip can clip that without a repaint.
    node.style.borderRadius = `${(RADIUS * Math.min(1, (1 - p) * 8)) / Math.sqrt(sx * sy)}px`;
    if (glyph) {
      // Undo the uneven scaling above, so the icon fills the width undistorted.
      const zoom = mix(TILE.glyph, 1, p);
      const even = (1920 * sx * 1080) / (ART_WIDTH * 1080 * sy);
      glyph.style.transform = `scale(${(zoom * 1920) / ART_WIDTH}, ${zoom * even})`;
    }
    node.style.opacity = String(Math.min(1, p * 12)); // melts into the tile it lands on
    if (progress.settled && progress.value === 0) node.style.display = "none";
  });

  return {
    isOpen: () => progress.target === 1,
    open(app, from) {
      origin = { x: from.x - (WIDTH - TILE.width) / 2, y: from.y - (HEIGHT - TILE.height) / 2 };
      node.innerHTML = "";
      glyph = paintFace(el("launch-face", node), app);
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
