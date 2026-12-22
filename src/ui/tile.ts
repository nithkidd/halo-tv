import { newCanvas } from "../engine/glass";
import type { AppInfo } from "../platform/types";
import { el } from "./dom";

/** Size of a tile at rest, and how much focus adds to it. */
export const TILE = { width: 260, height: 156, radius: 26, focus: 1.16 };

/**
 * All movement on Home is CSS transitions: the script says once where something goes, and
 * the graphics chip takes it there. Setting every frame from here costs the TV 16 ms each.
 */
export interface Tile {
  app: AppInfo;
  node: HTMLElement;
  /** Top-left corner inside the scrolling layer. */
  x: number;
  y: number;
  place(x: number, y: number): void;
  /** `lean` is the direction the focus came in, which the icon gives way to for a moment. */
  focus(on: boolean, lean?: string): void;
  /** Puts it elsewhere at once, for `settle` to bring it back from. */
  displace(dx: number, dy: number, scale: number): void;
  /** Springs to its place after `delay` ms. A button press meanwhile takes it on from where it is. */
  settle(delay: number): void;
}

export function createTile(app: AppInfo): Tile {
  const node = el("tile");
  el("tile-shadow", node);
  const face = el("tile-face", node);
  paintFace(face, app);
  el("tile-edge", face);
  el("tile-sheen", node);
  el("tile-label", node).textContent = app.name;

  let focused = false;
  const at = (dx = 0, dy = 0, scale = 1) => {
    node.style.transform = `translate3d(${tile.x + dx}px, ${tile.y + dy}px, 0) scale(${(focused ? TILE.focus : 1) * scale})`;
  };
  const move = () => {
    node.style.transition = "";
    at();
  };
  const tile: Tile = {
    app,
    node,
    x: 0,
    y: 0,
    place(x, y) {
      tile.x = x;
      tile.y = y;
      move();
    },
    focus(on, lean = "") {
      focused = on;
      node.classList.toggle("is-focused", on);
      node.dataset.lean = lean;
      move();
    },
    displace(dx, dy, scale) {
      node.style.transition = "none";
      at(dx, dy, scale);
    },
    settle(delay) {
      node.style.transition = `transform 0.5s cubic-bezier(0.3, 1.3, 0.45, 1) ${delay}ms`;
      at();
    },
  };
  return tile;
}

/** Fills `parent` with the app's background and icon; returns the icon layer. */
export function paintFace(parent: HTMLElement, app: AppInfo): HTMLElement {
  parent.style.background = `linear-gradient(${app.colors[0]}, ${app.colors[1]})`;
  const glyph = el("tile-glyph", parent);
  const letter = () => {
    glyph.innerHTML = "";
    glyph.appendChild(document.createElement("b")).textContent = app.name.charAt(0);
  };
  if (app.wide) {
    const img = glyph.appendChild(new Image());
    img.className = "is-wide";
    img.src = app.wide;
  } else if (app.svg) {
    glyph.innerHTML = app.svg;
  } else if (app.icon) {
    // Give it the tvOS shape: its own icon, over a blurred copy filling the tile.
    glyph.classList.add("is-adapted");
    const { canvas, ctx } = newCanvas(65, 39); // stretched; a blur needs no more
    const img = new Image();
    glyph.append(canvas, img);
    img.onload = () => {
      const fit = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
      const [w, h] = [img.naturalWidth * fit, img.naturalHeight * fit];
      ctx.filter = "blur(5px) saturate(1.3) brightness(0.8)";
      // Larger than the tile, so the blur has no pale border.
      ctx.drawImage(img, canvas.width / 2 - w * 0.7, canvas.height / 2 - h * 0.7, w * 1.4, h * 1.4);
    };
    img.onerror = () => {
      glyph.classList.remove("is-adapted");
      letter();
    };
    img.src = app.icon;
  } else {
    letter();
  }
  return glyph;
}
