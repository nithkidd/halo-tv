import { moveItem } from "../engine/grid";
import { logoCard, text } from "../live/parts";
import type { Channel } from "../platform/types";
import { el } from "./dom";

const ROW = 92;
const VISIBLE = 9;

export interface Row {
  name: string;
  /** At the right: the setting as it is. */
  value?: string;
  /** Leads to another page. */
  more?: boolean;
  /** Explains the row while it has the focus. */
  note?: string;
  /** Shown with its logo, and with the number of its place in the list. */
  channel?: Channel;
  /** Draws what stands beside the list while the row has the focus. */
  picture?(box: HTMLElement): void;
  press?(): void;
  hold?(): void;
}

export interface Menu {
  readonly index: number;
  readonly count: number;
  /** `numbers` are those of the places, for a list of channels. */
  show(rows: Row[], index: number, numbers?: number[]): void;
  focus(index: number): void;
  /** Takes the focused row along to another place. */
  carry(to: number): void;
  current(): Row | undefined;
}

/** A list of settings. Only the rows on screen exist, however long it is. */
export function menu(parent: HTMLElement): Menu {
  const node = el("menu", parent);
  const track = el("menu-rows", node);
  let rows: Row[] = [];
  let numbers: number[] = [];
  let index = 0;
  let built = new Map<Row, HTMLElement>();

  function build(row: Row): HTMLElement {
    const line = el("menu-row");
    if (row.channel) {
      text("menu-number", "", line);
      logoCard(row.channel, line);
    }
    text("menu-name", row.name, line);
    if (row.value) text("menu-value dimmed", row.value, line);
    if (row.more) text("menu-more dimmed", "›", line);
    return line;
  }

  function layout(): void {
    const first = Math.max(0, Math.min(index - Math.floor(VISIBLE / 2), rows.length - VISIBLE));
    const near = new Map<Row, HTMLElement>();
    for (let i = Math.max(0, first - 1); i <= Math.min(rows.length - 1, first + VISIBLE); i++) {
      const row = rows[i]!;
      const line = built.get(row) || build(row);
      line.style.transform = `translate3d(0, ${i * ROW}px, 0)`;
      line.classList.toggle("is-focused", i === index);
      if (row.channel) line.firstChild!.textContent = String(numbers[i]);
      if (!line.parentNode) track.append(line);
      near.set(row, line);
    }
    built.forEach((line, row) => near.has(row) || line.remove());
    built = near;
    track.style.transform = `translate3d(0, ${-first * ROW}px, 0)`;
  }

  return {
    get index() {
      return index;
    },
    get count() {
      return rows.length;
    },
    show(next, at, places = []) {
      built.forEach((line) => line.remove());
      built.clear();
      rows = next;
      numbers = places;
      index = Math.max(0, Math.min(rows.length - 1, at));
      track.style.transition = "none"; // another list: be there, instead of scrolling there
      layout();
      track.offsetWidth;
      track.style.transition = "";
    },
    focus(next) {
      index = Math.max(0, Math.min(rows.length - 1, next));
      layout();
    },
    carry(to) {
      const place = Math.max(0, Math.min(rows.length - 1, to));
      rows = moveItem(rows, index, place);
      index = place;
      layout();
    },
    current: () => rows[index],
  };
}
