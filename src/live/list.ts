import { pick } from "../engine/channels";
import type { Channel } from "../platform/types";
import { el } from "../ui/dom";
import { logoCard, text } from "./parts";
import type { Live, Overlay } from "./types";

const ROW = 104;
const VISIBLE = 7;

const tabs = [
  { name: "All", empty: "", channels: (l: Live) => l.channels },
  { name: "Favourites", empty: "Hold OK on a channel to add it here.", channels: (l: Live) => pick(l.channels, l.favourites) },
  { name: "Recent", empty: "Channels you watch appear here.", channels: (l: Live) => pick(l.channels, l.recent) },
  { name: "Rename", empty: "", channels: (l: Live) => l.names },
];
const RENAME = 3;

/** Channel list down the left side. */
export function list(live: Live): Overlay {
  const node = el("video-glass list");
  const header = el("list-tabs", node);
  const labels = tabs.slice(0, live.names.length ? tabs.length : RENAME).map((t) => text("list-tab", t.name, header));
  const rows = el("list-rows", el("list-window", node));
  let shown: Channel[] = [];
  let built: HTMLElement[] = []; // by index, with holes
  let tab = 0;
  let index = 0;

  function render(): void {
    const { channels, empty } = tabs[tab]!;
    shown = channels(live);
    labels.forEach((l, i) => l.classList.toggle("is-on", i === tab));
    rows.innerHTML = "";
    if (!shown.length) text("list-empty dimmed", empty, rows);
    built = [];
    focus(Math.max(0, Math.min(index, shown.length - 1)));
  }

  /** Builds a row when it first comes near; with 80 channels, all at once takes too long. */
  function build(i: number): void {
    const channel = shown[i];
    if (!channel || built[i]) return;
    const row = (built[i] = el("list-row", rows));
    row.style.top = i * ROW + "px";
    logoCard(channel, row);
    const words = el("list-words", row);
    text("list-name", tab === RENAME ? channel.name : `${channel.number}   ${channel.name}`, words);
    const { now } = live.now(channel);
    if (tab === RENAME) text("list-now dimmed", `Name for channel ${live.current.number}`, words);
    else if (now?.title || channel.about) text("list-now dimmed", now?.title || channel.about || "", words);
    if (live.favourites.indexOf(channel.id) >= 0) text("list-mark", "★", row);
  }

  function focus(next: number): void {
    index = next;
    const first = Math.max(0, Math.min(index - 3, shown.length - VISIBLE));
    for (let i = first - 1; i <= first + VISIBLE; i++) build(i);
    built.forEach((row, i) => row.classList.toggle("is-focused", i === index));
    rows.style.transform = `translate3d(0, ${-first * ROW}px, 0)`;
  }

  function openTab(next: number): void {
    if (!labels[next]) return;
    tab = next;
    index = 0;
    render();
  }

  return {
    node,
    timeout: 0,
    show() {
      tab = 0;
      index = live.channels.indexOf(live.current);
      render();
    },
    onKey(key) {
      const channel = shown[index];
      if (key === "up") focus(Math.max(0, index - 1));
      else if (key === "down") focus(Math.max(0, Math.min(shown.length - 1, index + 1)));
      else if (key === "left") openTab(tab - 1);
      else if (key === "right") openTab(tab + 1);
      else if (key === "ok") {
        if (channel && tab === RENAME) {
          live.rename(channel);
          tab = 0;
          index = live.channels.indexOf(live.current);
          render();
        } else if (channel) live.tune(channel);
      } else if (key === "hold") {
        if (channel && tab !== RENAME) live.toggleFavourite(channel);
        render();
      } else return false;
      return true;
    },
  };
}
