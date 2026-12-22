import { text } from "../live/parts";
import type { Input, Inputs, Key } from "../platform/types";
import { el, toast } from "../ui/dom";
import type { Inside } from "./inside";

const COVER_MS = 260; // the tile has mostly filled the screen by then
const STOP_MS = 400; // the picture stays until Home is back, instead of a black screen

/** Shows what is plugged into the TV. With one device it goes straight there. */
export function mountInputs(stage: HTMLElement, inputs: Inputs, onClose: () => void): Inside {
  const root = el("layer live", stage);
  const screen = el("layer live-screen", root);
  screen.append(inputs.picture);
  const picker = el("layer live-lost", screen);
  text("live-lost-title", "Inputs", picker);
  const hint = text("dimmed", "", picker);
  const row = el("inputs-row", picker);

  let open = false;
  let list: Input[] = [];
  let index = 0;
  let showing: Input | undefined;
  let coverTimer = 0;
  let stopTimer = 0;

  /** Lets the picture behind the page through. */
  const seeThrough = (on: boolean) => document.documentElement.classList.toggle("is-live", on);

  function focus(next: number): void {
    index = Math.max(0, Math.min(list.length - 1, next));
    Array.from(row.children).forEach((n, i) => n.classList.toggle("is-focused", i === index));
    const input = list[index];
    hint.textContent = !input ? "This TV reports no HDMI sockets." : input.connected ? "Connected" : "Nothing connected, or switched off";
  }

  function pick(): void {
    showing = undefined;
    root.classList.add("is-lost");
    row.innerHTML = "";
    list.forEach((input) => text("button", `HDMI ${input.number}`, row));
    focus(index);
  }

  async function show(input: Input): Promise<void> {
    showing = input;
    try {
      await inputs.show(input.number);
      if (!open || showing !== input) return;
      root.classList.remove("is-lost");
      if (document.documentElement.classList.contains("is-live")) return;
      seeThrough(true);
      toast(stage, `HDMI ${input.number}`);
    } catch (e) {
      console.warn("Input failed", input.number, e);
      if (!open) return;
      pick();
      toast(stage, `HDMI ${input.number} couldn’t be shown`);
    }
  }

  function close(): void {
    open = false;
    clearTimeout(coverTimer);
    root.classList.remove("is-on");
    seeThrough(false);
    onClose();
    stopTimer = window.setTimeout(() => inputs.stop(), STOP_MS);
  }

  return {
    appId: inputs.appId,
    isOpen: () => open,
    async open() {
      if (open && showing) return show(showing); // Halo was covered: the picture just goes on
      open = true;
      clearTimeout(stopTimer);
      try {
        list = await inputs.list();
      } catch (e) {
        open = false;
        throw e;
      }
      if (!open) return; // Back was pressed meanwhile
      const connected = list.filter((i) => i.connected);
      index = Math.max(0, list.indexOf(connected[0] as Input));
      root.classList.remove("is-lost");
      coverTimer = window.setTimeout(() => root.classList.add("is-on"), COVER_MS);
      if (connected.length === 1) void show(connected[0] as Input);
      else pick();
    },
    onKey(key: Key) {
      if (key === "back") {
        showing = undefined;
        return close();
      }
      if (showing) {
        if (key !== "ok") return;
        seeThrough(false);
        return pick();
      }
      if (key === "left") focus(index - 1);
      if (key === "right") focus(index + 1);
      const input = list[index];
      if (key === "ok" && input) void show(input);
    },
  };
}
