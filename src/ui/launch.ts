import type { AppInfo } from "../platform/types";
import { el } from "./dom";
import { paintFace, TILE } from "./tile";

// The focused tile, which is what the view grows from and must land on exactly.
const WIDTH = TILE.width * TILE.focus;
const HEIGHT = TILE.height * TILE.focus;

// It is painted at half size and enlarged on the way: at full size the TV paints a detailed icon
// for a second, and the next button press waits for that.
const PAINTED = { width: 960, height: 540 };

type Corner = { x: number; y: number };

export interface LaunchView {
  isOpen(): boolean;
  /**
   * Paints the view, unseen, on the focused tile whose resting corner is `from`. The TV
   * needs 0.3 s for that, so it is done as soon as the focus rests, not when OK is pressed.
   */
  prepare(app: AppInfo, from: Corner): void;
  /** Grows the tile until it fills the screen. */
  open(app: AppInfo, from: Corner): void;
  /** `to` is where the tile rests, if it has moved since. */
  close(to?: Corner): void;
}

export function launchView(stage: HTMLElement): LaunchView {
  const node = el("layer launch", stage);
  let shown: AppInfo | undefined;
  let onTile = "";

  function over(corner: Corner): string {
    const x = corner.x - (WIDTH - TILE.width) / 2;
    const y = corner.y - (HEIGHT - TILE.height) / 2;
    return `translate3d(${x}px, ${y}px, 0) scale(${WIDTH / PAINTED.width}, ${HEIGHT / PAINTED.height})`;
  }

  function prepare(app: AppInfo, from: Corner): void {
    onTile = over(from);
    node.style.transition = "none";
    node.style.transform = onTile;
    if (app !== shown) {
      shown = app;
      node.innerHTML = "";
      // The round corners grow along; square ones behind them fill the screen's in the end.
      for (const edge of ["top", "bottom"]) {
        el("launch-back is-" + edge, node).style.background = `linear-gradient(${app.colors[0]}, ${app.colors[1]}) ${edge} / 100% ${PAINTED.height}px`;
      }
      const glyph = paintFace(el("launch-face", node), app);
      // The screen is a little wider than a tile, so the icon widens on the way: 7 % in the end.
      glyph.querySelector("svg")?.setAttribute("preserveAspectRatio", "none");
    }
    node.offsetWidth; // be there, instead of moving there
    node.style.transition = "";
  }

  return {
    isOpen: () => node.classList.contains("is-open"),
    prepare,
    open(app, from) {
      prepare(app, from);
      node.classList.add("is-open");
      node.style.transform = "translate3d(0, 0, 0) scale(2, 2)";
    },
    close(to) {
      if (to) onTile = over(to);
      node.classList.remove("is-open");
      node.style.transform = onTile;
    },
  };
}
