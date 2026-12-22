import speaker from "@phosphor-icons/core/assets/fill/speaker-high-fill.svg";
import silent from "@phosphor-icons/core/assets/fill/speaker-slash-fill.svg";
import type { Volume } from "../platform/types";
import { el } from "./dom";

const SHOWN_MS = 1800;

/** Icon, bar and number inside `row`; returns how to bring them up to date. */
export function volumeMeter(row: HTMLElement, volume: Volume): () => void {
  const icon = el("control-icon", row);
  const fill = el("control-fill", el("control-track", row));
  const number = el("control-level", row);
  return () => {
    const { level, muted } = volume.get();
    icon.innerHTML = muted ? silent : speaker;
    fill.style.width = (muted ? 0 : level) + "%";
    number.textContent = muted ? "Off" : String(level);
  };
}

/** One step up or down; the first press after muting only brings the sound back. */
export function stepVolume(volume: Volume, by: 1 | -1): void {
  const { level, muted } = volume.get();
  if (muted) volume.mute(false);
  else volume.set(Math.max(0, Math.min(100, level + by)));
}

/** Halo's own volume display, instead of Samsung's. */
export function volumeHud(stage: HTMLElement, volume: Volume): () => void {
  const node = el("video-glass hud", stage);
  const update = volumeMeter(node, volume);
  let timer = 0;
  return () => {
    update();
    node.classList.add("is-on");
    clearTimeout(timer);
    timer = window.setTimeout(() => node.classList.remove("is-on"), SHOWN_MS);
  };
}
