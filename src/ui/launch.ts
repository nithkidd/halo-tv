import { animate } from "../engine/motion";
import { Spring } from "../engine/spring";
import type { AppInfo } from "../platform/types";
import { el } from "./dom";
import { paintFace } from "./tile";

export interface LaunchView {
  isOpen(): boolean;
  /** Grows the tile at `from` until it fills the screen. */
  open(app: AppInfo, from: { x: number; y: number }): void;
  close(): void;
}

export function launchView(stage: HTMLElement): LaunchView {
  const node = el("layer launch", stage);
  const progress = new Spring(0, 0.5, 1);
  let origin = { x: 0, y: 0 };

  const run = animate([progress], () => {
    const p = Math.max(0, progress.value);
    const sx = mix(260 / 1920, 1, p);
    const sy = mix(156 / 1080, 1, p);
    node.style.transform = `translate(${mix(origin.x, 0, p)}px, ${mix(origin.y, 0, p)}px) scale(${sx}, ${sy})`;
    const radius = 26 * Math.min(1, (1 - p) * 8); // divided by the scale to stay round
    node.style.borderRadius = `${radius / sx}px / ${radius / sy}px`;
    if (progress.settled && progress.value === 0) node.style.display = "none";
  });

  return {
    isOpen: () => progress.target === 1,
    open(app, from) {
      origin = from;
      node.innerHTML = "";
      paintFace(node, app);
      node.style.display = "block";
      progress.target = 1;
      run();
    },
    close() {
      progress.target = 0;
      run();
    },
  };
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
