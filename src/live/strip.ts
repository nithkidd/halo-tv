import type { Channel } from "../platform/types";
import { el } from "../ui/dom";
import { logoCard, text } from "./parts";
import type { Live, Overlay } from "./types";

const STEP = 300;
const VISIBLE = 6;

/** A row of channels along the bottom while the picture keeps playing. */
export function strip(live: Live): Overlay {
  const node = el("strip");
  const heading = el("strip-heading", node);
  const row = el("strip-row", node);
  let cards: HTMLElement[] = []; // by index, with holes
  let index = 0;

  const selected = () => live.channels[index] as Channel;

  /** Builds a card when it first comes near; with 80 channels, all at once takes too long. */
  function build(i: number): void {
    const channel = live.channels[i];
    if (!channel || cards[i]) return;
    const card = (cards[i] = el("strip-card", row));
    card.style.left = i * STEP + "px";
    logoCard(channel, card);
    text("strip-label", `${channel.number}   ${channel.name}`, card);
  }

  function focus(next: number): void {
    cards[index]?.classList.remove("is-focused");
    index = next;
    const first = Math.max(0, Math.min(index - 2, live.channels.length - VISIBLE));
    for (let i = first - 1; i <= first + VISIBLE; i++) build(i);
    cards[index]?.classList.add("is-focused");
    row.style.transform = `translate3d(${-first * STEP}px, 0, 0)`;
    heading.textContent = live.now(selected()).now?.title || selected().name;
  }

  return {
    node,
    timeout: 10_000,
    show() {
      row.innerHTML = "";
      cards = [];
      focus(live.channels.indexOf(live.current));
    },
    onKey(key) {
      if (key === "left") focus(Math.max(0, index - 1));
      else if (key === "right") focus(Math.min(live.channels.length - 1, index + 1));
      else if (key === "ok") live.tune(selected());
      else if (key === "hold") live.toggleFavourite(selected());
      else return false;
      return true;
    },
  };
}
