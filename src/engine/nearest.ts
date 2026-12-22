import type { Rect } from "./glass";

/** The rectangle a direction leads to from `from`, by eye; -1 if there is none that way. */
export function nearest(from: Rect, rects: Rect[], direction: "up" | "down" | "left" | "right"): number {
  const upright = direction === "up" || direction === "down";
  const forward = direction === "down" || direction === "right";
  const along = (r: Rect) => (upright ? [r.y, r.y + r.height] : [r.x, r.x + r.width]) as [number, number];
  const across = (r: Rect) => (upright ? [r.x, r.x + r.width] : [r.y, r.y + r.height]) as [number, number];
  let best = -1;
  let least = Infinity;
  rects.forEach((to, i) => {
    const [a, b] = [along(from), along(to)];
    const ahead = forward ? b[0] - a[1] : a[0] - b[1];
    if (ahead < 0) return;
    const [c, d] = [across(from), across(to)];
    const aside = Math.max(0, d[0] - c[1], c[0] - d[1]);
    const middle = Math.abs(c[0] + c[1] - d[0] - d[1]) / 2;
    const cost = ahead + aside * 3 + middle * 0.1;
    if (cost < least) [least, best] = [cost, i];
  });
  return best;
}
