import gear from "@phosphor-icons/core/assets/fill/gear-fill.svg";
import inputs from "@phosphor-icons/core/assets/fill/plugs-fill.svg";
import squares from "@phosphor-icons/core/assets/fill/squares-four-fill.svg";
import type { Backdrop, Rect } from "../engine/glass";
import { text } from "../live/parts";
import type { Key, Volume } from "../platform/types";
import { el } from "../ui/dom";
import { glassPane } from "../ui/glass-pane";
import { stepVolume, volumeMeter } from "../ui/volume-hud";

// Above the dock and away from the tiles, so the glass only ever covers the wallpaper.
const PANEL: Rect = { x: 1320, y: 48, width: 520, height: 690 };
const IDLE_MS = 20_000;

export interface Actions {
  inputs?(): void;
  settings?(): void;
  arrange(): void;
}

export interface ControlCenter {
  isOpen(): boolean;
  open(): void;
  close(): void;
  /** Shows the volume as it is now. */
  refresh(): void;
  onKey(key: Key): void;
}

interface Control {
  node: HTMLElement;
  press(): void;
}

/** The panel behind the clock. `onToggle` hears when it opens and closes. */
export function controlCenter(stage: HTMLElement, backdrop: Backdrop, volume: Volume | undefined, actions: Actions, onToggle: (open: boolean) => void): ControlCenter {
  const pane = glassPane("control", 58, { rect: PANEL, backdrop });
  pane.node.style.left = PANEL.x + "px";
  pane.node.style.top = PANEL.y + "px";
  stage.append(pane.node);
  const time = text("control-time", "", pane.node);
  const date = text("control-date dimmed", "", pane.node);

  let open = false;
  let index = 0;
  let idleTimer = 0;
  const controls: Control[] = [];

  let showVolume = () => {};
  if (volume) {
    const row = el("control-volume", pane.node);
    showVolume = volumeMeter(row, volume);
    volume.onChange(() => open && showVolume());
    controls.push({ node: row, press: () => (volume.mute(!volume.get().muted), showVolume()) });
  }

  const grid = el("control-grid", pane.node);
  const button = (icon: string, name: string, press: () => void) => {
    const node = el("control-button", grid);
    el("control-icon", node).innerHTML = icon;
    text("control-name", name, node);
    controls.push({ node, press: () => (close(), press()) });
  };
  if (actions.inputs) button(inputs, "Inputs", actions.inputs);
  if (actions.settings) button(gear, "Settings", actions.settings);
  button(squares, "Arrange Apps", actions.arrange);

  function focus(next: number): void {
    controls[index]?.node.classList.remove("is-focused");
    index = Math.max(0, Math.min(controls.length - 1, next));
    controls[index]?.node.classList.add("is-focused");
  }

  function stayOpen(): void {
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(close, IDLE_MS);
  }

  function close(): void {
    clearTimeout(idleTimer);
    if (!open) return;
    open = false;
    pane.node.classList.remove("is-on");
    onToggle(false);
  }

  return {
    isOpen: () => open,
    open() {
      const now = new Date();
      time.textContent = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      date.textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
      showVolume();
      focus(0);
      open = true;
      pane.node.classList.add("is-on");
      onToggle(true);
      stayOpen();
    },
    close,
    refresh() {
      showVolume();
      stayOpen();
    },
    onKey(key) {
      stayOpen();
      if (key === "back") return close();
      if (key === "ok") return controls[index]?.press();
      const onVolume = volume && index === 0;
      if (volume && onVolume && (key === "left" || key === "right")) {
        stepVolume(volume, key === "right" ? 1 : -1);
        return showVolume();
      }
      if (key === "up") {
        if (index === 0) return close();
        return focus(index - 1);
      }
      if (key === "down") {
        if (index === controls.length - 1) return close(); // back to the dock below
        return focus(index + 1);
      }
    },
  };
}
