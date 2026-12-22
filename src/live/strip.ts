import type { Channel } from "../platform/types";
import { el } from "../ui/dom";
import { logoCard, text, title } from "./parts";
import type { Live, Overlay } from "./types";

const STEP = 300;
const VISIBLE = 6;

/** Mini guide: a row of channels along the bottom while the picture keeps playing. */
export function strip(live: Live): Overlay {
  const node = el("strip");
  const heading = el("strip-heading", node);
  const row = el("strip-row", node);
  let cards: HTMLElement[] = [];
  let index = 0;

  const selected = () => live.channels[index] as Channel;

  function focus(next: number): void {
    cards[index]?.classList.remove("is-focused");
    index = next;
    cards[index]?.classList.add("is-focused");
    const first = Math.max(0, Math.min(index - 2, live.channels.length - VISIBLE));
    row.style.transform = `translate3d(${-first * STEP}px, 0, 0)`;
    heading.textContent = title(live.now(selected()).now);
  }

  return {
    node,
    timeout: 10_000,
    show() {
      row.innerHTML = "";
      cards = live.channels.map((channel, i) => {
        const card = el("strip-card", row);
        card.style.left = i * STEP + "px";
        logoCard(channel, card);
        text("strip-label", `${channel.number}   ${channel.name}`, card);
        return card;
      });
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
