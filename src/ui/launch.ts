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

const CLOSE_MS = 340; // as in home.css

export function launchView(stage: HTMLElement): LaunchView {
  const node = el("layer launch", stage);
  let onTile = "";
  let hideTimer = 0;

  return {
    isOpen: () => node.classList.contains("is-open"),
    open(app, from) {
      clearTimeout(hideTimer);
      const x = from.x - (WIDTH - TILE.width) / 2;
      const y = from.y - (HEIGHT - TILE.height) / 2;
      onTile = `translate3d(${x}px, ${y}px, 0) scale(${WIDTH / 1920}, ${HEIGHT / 1080})`;
      node.innerHTML = "";
      // The round corners grow along; a square one behind them fills the screen's in the end.
      el("launch-back", node).style.background = `linear-gradient(${app.colors[0]}, ${app.colors[1]})`;
      const glyph = paintFace(el("launch-face", node), app);
      // The screen is a little wider than a tile, so the icon widens on the way: 7 % in the end.
      glyph.querySelector("svg")?.setAttribute("preserveAspectRatio", "none");
      node.style.display = "block";
      node.style.transform = onTile;
      node.offsetWidth; // start from the tile
      node.classList.add("is-open");
      node.style.transform = "translate3d(0, 0, 0) scale(1, 1)";
    },
    close() {
      if (!node.classList.contains("is-open")) return;
      node.classList.remove("is-open");
      node.style.transform = onTile;
      hideTimer = window.setTimeout(() => (node.style.display = "none"), CLOSE_MS + 60);
    },
  };
}
