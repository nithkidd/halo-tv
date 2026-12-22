import { load } from "../engine/store";
import { text } from "../live/parts";
import forest from "../photos/forest.webp";
import golden from "../photos/golden.webp";
import lake from "../photos/lake.webp";
import peaks from "../photos/peaks.webp";
import river from "../photos/river.webp";
import { clockTime, el } from "./dom";

const PICTURES = [forest, peaks, river, golden, lake];
const SHOW_MS = 30_000;
/** Corners a picture drifts between; it is larger than the screen by this much. */
const PATHS: [string, string][] = [
  ["0, 0", "-192px, -108px"],
  ["-192px, 0", "0, -108px"],
  ["0, -108px", "-192px, 0"],
];

/** Minutes without a button until the screen saver starts; 0 is never. */
export const SAVER_AFTER = [0, 2, 5, 10, 20];
export const saverAfter = () => load("saver", 5);

export interface Saver {
  isOn(): boolean;
  start(): void;
  stop(): void;
  /** A button was pressed, or Halo came back: waits from now on. */
  touch(): void;
}

/**
 * Pictures that drift slowly under the time, after tvOS. The TV only moves finished layers.
 * They are loaded when it starts and let go when it stops. `busy` holds it back.
 */
export function screenSaver(stage: HTMLElement, busy: () => boolean): Saver {
  const node = el("layer saver", stage);
  const slides = el("saver-slides", node);
  const time = text("saver-time", "", node);
  let waiting = 0;
  let next = 0;
  let run = 0; // counts up, so that a picture that arrives late is not shown
  let at = Math.floor(Math.random() * PICTURES.length);

  async function show(mine: number, failed = 0): Promise<void> {
    const image = new Image();
    const turn = at++;
    image.src = PICTURES[turn % PICTURES.length]!;
    try {
      await image.decode();
    } catch (e) {
      console.warn("A picture did not load", image.src, e);
      return failed < PICTURES.length ? show(mine, failed + 1) : undefined; // the time alone will do
    }
    if (mine !== run) return;
    const [from, to] = PATHS[turn % PATHS.length]!;
    image.className = "saver-slide";
    image.style.transform = `translate3d(${from}, 0)`;
    const old = slides.lastElementChild;
    slides.append(image);
    image.offsetWidth; // be there, then drift
    image.classList.add("is-on");
    if (!load("calm", false)) image.style.transform = `translate3d(${to}, 0)`;
    if (old) setTimeout(() => old.remove(), 3000);
    next = window.setTimeout(() => void show(mine), SHOW_MS);
  }

  function tick(): void {
    time.textContent = clockTime(Date.now());
    if (saver.isOn()) setTimeout(tick, 1000);
  }

  const saver: Saver = {
    isOn: () => node.classList.contains("is-on"),
    start() {
      if (saver.isOn()) return;
      clearTimeout(waiting);
      node.classList.add("is-on");
      tick();
      void show(++run);
    },
    stop() {
      if (saver.isOn()) {
        const mine = ++run;
        clearTimeout(next);
        node.classList.remove("is-on");
        setTimeout(() => mine === run && (slides.innerHTML = ""), 500);
      }
      saver.touch();
    },
    touch() {
      clearTimeout(waiting);
      const minutes = saverAfter();
      if (minutes) waiting = window.setTimeout(() => (document.hidden || busy() ? saver.touch() : saver.start()), minutes * 60_000);
    },
  };
  return saver;
}
