import { pick } from "../engine/channels";
import type { Channel } from "../platform/types";
import { el } from "../ui/dom";
import { logoCard, text, title } from "./parts";
import type { Live, Overlay } from "./types";

const ROW = 104;
const VISIBLE = 7;

const tabs = [
  { name: "All", empty: "", channels: (l: Live) => l.channels },
  { name: "Favourites", empty: "Hold OK on a channel to add it here.", channels: (l: Live) => pick(l.channels, l.favourites) },
  { name: "Recent", empty: "Channels you watch appear here.", channels: (l: Live) => pick(l.channels, l.recent) },
];

/** Channel list down the left side. */
export function list(live: Live): Overlay {
  const node = el("video-glass list");
  const header = el("list-tabs", node);
  const labels = tabs.map((t) => text("list-tab", t.name, header));
  const rows = el("list-rows", el("list-window", node));
  let shown: Channel[] = [];
  let tab = 0;
  let index = 0;

  function render(): void {
    const { channels, empty } = tabs[tab]!;
    shown = channels(live);
    labels.forEach((l, i) => l.classList.toggle("is-on", i === tab));
    rows.innerHTML = "";
    if (!shown.length) text("list-empty dimmed", empty, rows);
    shown.forEach((channel) => {
      const row = el("list-row", rows);
      logoCard(channel, row);
      const words = el("list-words", row);
      text("list-name", `${channel.number}   ${channel.name}`, words);
      text("list-now dimmed", title(live.now(channel).now), words);
      if (live.favourites.indexOf(channel.id) >= 0) text("list-mark", "★", row);
    });
    focus(Math.max(0, Math.min(index, shown.length - 1)));
  }

  function focus(next: number): void {
    index = next;
    Array.from(rows.children).forEach((r, i) => r.classList.toggle("is-focused", i === index && shown.length > 0));
    const first = Math.max(0, Math.min(index - 3, shown.length - VISIBLE));
    rows.style.transform = `translate3d(0, ${-first * ROW}px, 0)`;
  }

  function openTab(next: number): void {
    if (!tabs[next]) return;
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
        if (channel) live.tune(channel);
      } else if (key === "hold") {
        if (channel) live.toggleFavourite(channel);
        render();
      } else return false;
      return true;
    },
  };
}
