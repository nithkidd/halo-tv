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
  { name: "Rename", empty: "", channels: (l: Live) => ([] as Channel[]).concat(l.original() || [], l.names) },
];
const RENAME = 3;

/** Channel list down the left side. */
export function list(live: Live): Overlay {
  const node = el("video-glass list");
  const header = el("list-tabs", node);
  const labels = tabs.slice(0, live.names.length ? tabs.length : RENAME).map((t) => text("list-tab", t.name, header));
  const rows = el("list-rows", el("list-window", node));
  const question = el("list-ask", node);
  let asking: Channel | undefined; // the name about to be given
  let sure = false;
  let shown: Channel[] = [];
  let built: HTMLElement[] = []; // by index, with holes
  let tab = 0;
  let index = 0;

  /** Asks before renaming; Cancel is chosen first, so that a stray OK does nothing. */
  function ask(name?: Channel, yes = false): void {
    asking = name;
    sure = yes;
    node.classList.toggle("is-asking", !!name);
    question.innerHTML = "";
    if (!name) return;
    text("list-question", `Rename channel ${live.current.number} to ${name.name}?`, question);
    text("dimmed", `It is now called ${live.current.name}.`, question);
    text("button" + (yes ? " is-focused" : ""), "Rename", question);
    text("button" + (yes ? "" : " is-focused"), "Cancel", question);
  }

  function rename(name?: Channel): void {
    live.rename(name);
    tab = 0;
    index = live.channels.indexOf(live.current);
    render();
  }

  function render(): void {
    ask();
    const { channels, empty } = tabs[tab]!;
    shown = channels(live);
    labels.forEach((l, i) => l.classList.toggle("is-on", i === tab));
    rows.innerHTML = "";
    if (!shown.length) text("list-empty dimmed", empty, rows);
    built = [];
    focus(Math.max(0, Math.min(index, shown.length - 1)));
  }

  /** False for the current channel's original name, which leads the Rename tab. */
  const channelIsName = (c: Channel) => live.names.indexOf(c) >= 0;

  /** Builds a row when it first comes near; with 80 channels, all at once takes too long. */
  function build(i: number): void {
    const channel = shown[i];
    if (!channel || built[i]) return;
    const row = (built[i] = el("list-row", rows));
    row.style.top = i * ROW + "px";
    logoCard(channel, row);
    const words = el("list-words", row);
    const first = tab === RENAME && !channelIsName(channel);
    text("list-name", first ? "Use Original Name" : tab === RENAME ? channel.name : `${channel.number}   ${channel.name}`, words);
    const { now } = live.now(channel);
    if (first) text("list-now dimmed", channel.name, words);
    else if (tab === RENAME) text("list-now dimmed", `Name for channel ${live.current.number}`, words);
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
      if (asking) {
        if (key === "up" || key === "down") ask(asking, key === "up");
        else if (key === "ok" && sure) rename(asking);
        else if (key === "ok" || key === "back") ask();
        return true;
      }
      if (key === "up") focus(Math.max(0, index - 1));
      else if (key === "down") focus(Math.max(0, Math.min(shown.length - 1, index + 1)));
      else if (key === "left") openTab(tab - 1);
      else if (key === "right") openTab(tab + 1);
      else if (key === "ok") {
        if (channel && tab === RENAME) channelIsName(channel) ? ask(channel) : rename();
        else if (channel) live.tune(channel);
      } else if (key === "hold") {
        if (channel && tab !== RENAME) live.toggleFavourite(channel);
        render();
      } else return false;
      return true;
    },
  };
}
