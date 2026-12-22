import { bakeGlass, type Backdrop, type Rect } from "../engine/glass";
import { el } from "./dom";

export interface GlassPane {
  node: HTMLElement;
  /** Fades to the glass baked for the second position, or back. */
  moved(on: boolean): void;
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

  if (to) node.append(bakeGlass(to.backdrop, to.rect, radius));
  const resting = bakeGlass(from.backdrop, from.rect, radius);
  node.append(resting);
  return {
    node,
    moved(on) {
      resting.style.opacity = on ? "0" : "1";
    },
  };
}
