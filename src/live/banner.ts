import { el } from "../ui/dom";
import { logoCard, progressBar, span, text } from "./parts";
import type { Live, Overlay } from "./types";

/** Channel, what is on and what is next. The info version stays, with a favourite button. */
export function banner(live: Live, info: boolean): Overlay {
  const node = el("video-glass banner" + (info ? " is-info" : ""));

  function show(): void {
    const channel = live.current;
    const { now, next } = live.now(channel);
    node.innerHTML = "";
    logoCard(channel, node);
    const main = el("banner-main", node);
    if (now?.title) {
      text("banner-channel", `${channel.number}   ${channel.name}`, main);
      text("banner-title", now.title, main);
    } else {
      const number = `Channel ${channel.number}`;
      text("banner-channel", channel.name === number ? "Live TV" : number, main);
      text("banner-title", channel.name, main);
    }
    if (now?.title) {
      const row = el("banner-time", main);
      progressBar(now, row);
      text("dimmed", span(now), row);
    } else if (channel.about) text("banner-about dimmed", channel.about, main);
    const side = el("banner-side", node);
    if (info) {
      const favourite = live.favourites.indexOf(channel.id) >= 0;
      text("button is-focused", favourite ? "Remove from Favourites" : "Add to Favourites", side);
    } else if (next?.title) {
      text("dimmed", "Next", side);
      text("banner-next", next.title, side);
    }
  }

  return {
    node,
    timeout: info ? 0 : 4000,
    show,
    onKey(key) {
      if (!info || key !== "ok") return false;
      live.toggleFavourite(live.current);
      show();
      return true;
    },
  };
}
