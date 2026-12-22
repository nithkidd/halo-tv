import { bakeGlass, release, type Backdrop, type Rect } from "../engine/glass";
import { el } from "./dom";

export interface GlassPane {
  node: HTMLElement;
  /** Fades to the glass baked for the second position, or back. */
  moved(on: boolean): void;
  /** Bakes the glass, again for another wallpaper. */
  bake(from: Backdrop, to?: Backdrop): void;
}

/**
 * Glass baked where it rests, `from`, and, if it moves, where it ends up; then cross-faded.
 * Nothing shows until it is baked. See bakeGlass for `clarity`.
 */
export function glassPane(className: string, radius: number, from: Rect, to?: Rect, clarity = 0): GlassPane {
  const node = el("glass " + className);
  node.style.width = from.width + "px";
  node.style.height = from.height + "px";
  node.style.borderRadius = radius + "px";
  let baked: HTMLCanvasElement[] = [];
  let away = false;
  const cross = () => baked.length && (baked[baked.length - 1]!.style.opacity = away ? "0" : "1");

  return {
    node,
    moved(on) {
      away = on;
      cross();
    },
    bake(behind, moved) {
      const old = baked;
      baked = to && moved ? [bakeGlass(moved, to, radius, clarity)] : [];
      baked.push(bakeGlass(behind, from, radius, clarity));
      cross();
      old.forEach((canvas) => canvas.remove());
      release(...old);
      node.prepend(...baked);
    },
  };
}
