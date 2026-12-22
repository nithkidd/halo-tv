import { load, save } from "../engine/store";
import { text } from "../live/parts";
import { el } from "./dom";

const LATE_MS = 120_000; // the TV was off when the timer ended
const LOOK_MS = 2000;

export interface Night {
  isOn(): boolean;
  /** When it begins; 0 if no timer runs. */
  at(): number;
  set(minutes?: number): void;
  /** Begins if the time has come; to be called whenever Halo comes back on screen. */
  check(): void;
  wake(): void;
}

/** The sleep timer. No app may turn the TV off, so the screen goes black after `stop` has made it silent. */
export function nightTimer(stage: HTMLElement, tell: (at: number) => void, stop: () => void): Night {
  const node = el("layer night", stage);
  text("night-note", "Good night. Press any button to wake Halo.", node);
  let timer = 0;
  let looks = 0;

  function wake(): void {
    clearInterval(looks);
    node.classList.remove("is-on");
  }

  function begin(): void {
    stop();
    node.classList.add("is-on");
    // If the TV was turned off meanwhile, it should not come back black.
    let last = Date.now();
    looks = window.setInterval(() => {
      if (Date.now() - last > LOOK_MS * 4) wake();
      last = Date.now();
    }, LOOK_MS);
  }

  function check(): void {
    clearTimeout(timer);
    wake();
    const at = load("sleep", 0);
    if (!at || document.hidden) return; // the watcher brings Halo back in time
    const left = at - Date.now();
    if (left > 0) return void (timer = window.setTimeout(check, left));
    save("sleep", 0);
    if (left > -LATE_MS) begin();
  }

  return {
    isOn: () => node.classList.contains("is-on"),
    at: () => (load("sleep", 0) > Date.now() ? load("sleep", 0) : 0),
    set(minutes) {
      const at = minutes ? Date.now() + minutes * 60_000 : 0;
      save("sleep", at);
      tell(at);
      check();
    },
    check,
    wake,
  };
}
