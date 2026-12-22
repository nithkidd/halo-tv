import { newCanvas } from "../engine/glass";
import { animate } from "../engine/motion";
import { Spring } from "../engine/spring";
import type { AppInfo, Key } from "../platform/types";
import { el } from "./dom";

/** Size of a tile at rest, and how much focus adds to it and to its icon. */
export const TILE = { width: 260, height: 156, radius: 26, focus: 1.16, glyph: 1.05 };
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
  const glyph = paintFace(face, app);
  const sheen = el("tile-sheen", face);
  el("tile-edge", face);
  el("tile-label", node).textContent = app.name;

  const x = new Spring(0, 0.42, 0.86);
  const y = new Spring(0, 0.42, 0.86);
  const lift = new Spring(0, 0.34, 0.72);
  const tiltX = new Spring(0, 0.5, 0.55);
  const tiltY = new Spring(0, 0.5, 0.55);

  const run = animate([x, y, lift, tiltX, tiltY], () => {
    const scale = 1 + (TILE.focus - 1) * lift.value;
    node.style.transform =
      `translate3d(${x.value}px, ${y.value}px, 0) perspective(900px) ` +
      `rotateX(${tiltX.value}deg) rotateY(${tiltY.value}deg) scale(${scale})`;
    // The glyph floats above the background, so it shifts further than the tile.
    glyph.style.transform = `translate(${tiltY.value * 1.1}px, ${-tiltX.value * 1.1}px) scale(${1 + (TILE.glyph - 1) * lift.value})`;
    sheen.style.transform = `translate(${-tiltY.value * 9}px, ${-45 + tiltX.value * 7}px)`;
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
    const { canvas, ctx } = newCanvas(91, 70); // stretched; a blur needs no more
    const img = new Image();
    glyph.append(canvas, img);
    img.onload = () => {
      const fit = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
      const [w, h] = [img.naturalWidth * fit, img.naturalHeight * fit];
      ctx.filter = "blur(6.5px) saturate(1.3) brightness(0.8)";
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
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
