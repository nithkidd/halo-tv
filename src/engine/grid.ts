import type { Key } from "../platform/types";

export const COLUMNS = 6;

/** Where a direction leads from `index` in a grid of `count` items. */
export function moveIndex(index: number, key: Key, count: number): number {
  const column = index % COLUMNS;
  switch (key) {
    case "left":
      return column > 0 ? index - 1 : index;
    case "right":
      return column < COLUMNS - 1 && index + 1 < count ? index + 1 : index;
    case "up":
      return index >= COLUMNS ? index - COLUMNS : index;
    case "down": {
      const lastRow = Math.floor((count - 1) / COLUMNS);
      if (Math.floor(index / COLUMNS) >= lastRow) return index;
      return Math.min(index + COLUMNS, count - 1); // a short last row catches the overhang
    }
    default:
      return index;
  }
}

/** Takes the item at `from` out and puts it back at `to`. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Saved order first, then apps installed since. Uninstalled ones drop out. */
export function applyOrder<T extends { id: string }>(items: T[], saved: string[]): T[] {
  const known: T[] = [];
  saved.forEach((id) => {
    const item = items.find((i) => i.id === id);
    if (item) known.push(item);
  });
  return known.concat(items.filter((i) => known.indexOf(i) < 0));
}
