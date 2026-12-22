import { bakeGlass, type Backdrop, type Rect } from "../engine/glass";
import { el } from "./dom";

export interface GlassPane {
  node: HTMLElement;
  /** 0 shows the glass as baked at the first position, 1 at the second. */
  blend(progress: number): void;
}

/** Glass that moves between two resting places, baked at each and cross-faded. */
export function glassPane(
  className: string,
  radius: number,
  from: { rect: Rect; backdrop: Backdrop },
  to: { rect: Rect; backdrop: Backdrop },
): GlassPane {
  const node = el("glass " + className);
  node.style.width = from.rect.width + "px";
  node.style.height = from.rect.height + "px";
  node.style.borderRadius = radius + "px";

  const settled = bakeGlass(to.backdrop, to.rect, radius);
  const resting = bakeGlass(from.backdrop, from.rect, radius);
  node.append(settled, resting);
  return {
    node,
    blend(progress) {
      resting.style.opacity = String(1 - progress);
    },
  };
}
