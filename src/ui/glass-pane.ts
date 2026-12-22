import { bakeGlass, release, type Backdrop, type Rect } from "../engine/glass";
import { el } from "./dom";

export interface GlassPane {
  node: HTMLElement;
  /** Fades to the glass baked for the second position, or back. */
  moved(on: boolean): void;
  /** Bakes the glass again, for another wallpaper. */
  bake(from: Backdrop, to?: Backdrop): void;
}

/** Glass baked where it rests and, if it moves, where it ends up; then cross-faded. */
export function glassPane(
  className: string,
  radius: number,
  from: { rect: Rect; backdrop: Backdrop },
  to?: { rect: Rect; backdrop: Backdrop },
): GlassPane {
  const node = el("glass " + className);
  node.style.width = from.rect.width + "px";
  node.style.height = from.rect.height + "px";
  node.style.borderRadius = radius + "px";

  const make = (behind: Backdrop, moved?: Backdrop) =>
    (to && moved ? [bakeGlass(moved, to.rect, radius)] : []).concat(bakeGlass(behind, from.rect, radius));
  let baked = make(from.backdrop, to?.backdrop);
  node.append(...baked);
  return {
    node,
    moved(on) {
      baked[baked.length - 1]!.style.opacity = on ? "0" : "1";
    },
    bake(behind, moved) {
      const old = baked;
      baked = make(behind, moved);
      baked.forEach((canvas, i) => {
        canvas.style.opacity = old[i]!.style.opacity;
        node.replaceChild(canvas, old[i]!);
      });
      release(...old);
    },
  };
}
