import { newCanvas } from "../engine/glass";
import { animate } from "../engine/motion";
import { Spring } from "../engine/spring";
import type { AppInfo, Key } from "../platform/types";
import { el } from "./dom";

/** Size of a tile at rest, and how much focus adds to it. */
export const TILE = { width: 260, height: 156, radius: 26, focus: 1.16 };
const KICK = 95; // degrees per second given to the tilt by a button press

export interface Tile {
  app: AppInfo;
  node: HTMLElement;
  /** Top-left corner inside the scrolling layer. */
  x: Spring;
  y: Spring;
  place(x: number, y: number, instantly?: boolean): void;
  focus(on: boolean, direction?: Key): void;
}

export function createTile(app: AppInfo): Tile {
  const node = el("tile");
  const shadow = el("tile-shadow", node);
  const face = el("tile-face", node);
  paintFace(face, app);
  el("tile-edge", face);
  const sheen = el("tile-sheen", node);
  el("tile-label", node).textContent = app.name;

  const x = new Spring(0, 0.42, 0.86);
  const y = new Spring(0, 0.42, 0.86);
  const lift = new Spring(0, 0.24, 0.8);
  const tiltX = new Spring(0, 0.36, 0.6);
  const tiltY = new Spring(0, 0.36, 0.6);

  const run = animate([x, y, lift, tiltX, tiltY], () => {
    const scale = 1 + (TILE.focus - 1) * lift.value;
    node.style.transform =
      `translate3d(${x.value}px, ${y.value}px, 0) perspective(900px) ` +
      `rotateX(${tiltX.value}deg) rotateY(${tiltY.value}deg) scale(${scale})`;
    const shown = Math.min(1, Math.max(0, lift.value));
    sheen.style.opacity = String(shown);
    shadow.style.opacity = String(shown);
  });

  return {
    app,
    node,
    x,
    y,
    place(nx, ny, instantly) {
      if (instantly) {
        x.jump(nx);
        y.jump(ny);
      }
      x.target = nx;
      y.target = ny;
      run();
    },
    focus(on, direction) {
      node.classList.toggle("is-focused", on);
      lift.target = on ? 1 : 0;
      if (on) {
        // Lean towards the press, then swing back to flat.
        if (direction === "right") tiltY.velocity = KICK;
        if (direction === "left") tiltY.velocity = -KICK;
        if (direction === "up") tiltX.velocity = KICK;
        if (direction === "down") tiltX.velocity = -KICK;
      }
      run();
    },
  };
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
