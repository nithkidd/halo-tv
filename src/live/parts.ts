import { elapsed } from "../engine/channels";
import type { Channel, Programme } from "../platform/types";
import { el } from "../ui/dom";

export function text(className: string, content: string, parent: HTMLElement): HTMLElement {
  const node = el(className, parent);
  node.textContent = content;
  return node;
}

/** The logo on a white card, or the name on the channel's colour. */
export function logoCard(channel: Channel, parent: HTMLElement): HTMLElement {
  const card = el("logo-card", parent);
  const name = () => {
    card.innerHTML = "";
    card.style.background = channel.color;
    text("logo-name", channel.name, card);
  };
  if (!channel.logo) {
    name();
    return card;
  }
  const img = card.appendChild(new Image());
  img.onerror = name;
  img.src = channel.logo;
  return card;
}

export function progressBar(p: Programme, parent: HTMLElement): void {
  const fill = el("progress-fill", el("progress", parent));
  fill.style.transform = `scaleX(${elapsed(p, Date.now())})`;
}

export function time(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function span(p: Programme): string {
  return `${time(p.start)} – ${time(p.end)}`;
}

export const title = (p?: Programme): string => p?.title || "No programme information";
