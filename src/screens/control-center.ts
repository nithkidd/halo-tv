import gear from "@phosphor-icons/core/assets/fill/gear-fill.svg";
import inputs from "@phosphor-icons/core/assets/fill/plugs-fill.svg";
import general from "@phosphor-icons/core/assets/fill/sliders-horizontal-fill.svg";
import silent from "@phosphor-icons/core/assets/fill/speaker-slash-fill.svg";
import squares from "@phosphor-icons/core/assets/fill/squares-four-fill.svg";
import television from "@phosphor-icons/core/assets/fill/television-simple-fill.svg";
import type { Backdrop, Rect } from "../engine/glass";
import { load } from "../engine/store";
import { logoCard, text } from "../live/parts";
import type { Channel, Key, Tuner, Volume } from "../platform/types";
import { el } from "../ui/dom";
import { glassPane } from "../ui/glass-pane";
import { stepVolume, volumeMeter } from "../ui/volume-hud";

// Above the dock and away from the tiles, so the glass only ever covers the wallpaper.
const PANEL: Rect = { x: 1320, y: 48, width: 520, height: 706 };
const IDLE_MS = 20_000;
const CHANNELS = 4;

export interface Actions {
  inputs?(): void;
  settings?(): void;
  arrange(): void;
  channel(id: string): void;
}

export interface ControlCenter {
  isOpen(): boolean;
  open(): void;
  close(): void;
  /** For another wallpaper. */
  bake(backdrop: Backdrop): void;
  /** Shows the volume as it is now. */
  refresh(): void;
  onKey(key: Key): void;
}

interface Control {
  node: HTMLElement;
  press?(): void;
  /** Left and right, for a control that uses them itself. */
  step?(by: 1 | -1): void;
  /** For a tab: what it shows as soon as it has the focus. */
  tab?: Tab;
}

interface Tab {
  page: HTMLElement;
  rows: Control[][];
  show?(): void;
}

/** The panel behind the clock, after tvOS. `onToggle` hears when it opens and closes. */
export function controlCenter(
  stage: HTMLElement,
  backdrop: Backdrop,
  from: { volume?: Volume; tuner?: Tuner },
  actions: Actions,
  onToggle: (open: boolean) => void,
): ControlCenter {
  const { volume, tuner } = from;
  const pane = glassPane("control", 58, { rect: PANEL, backdrop });
  pane.node.style.left = PANEL.x + "px";
  pane.node.style.top = PANEL.y + "px";
  stage.append(pane.node);
  const time = text("control-time", "", pane.node);
  const date = text("control-date dimmed", "", pane.node);
  const bar = el("control-tabs", pane.node);

  let open = false;
  let idleTimer = 0;
  let row = 0; // 0 is the tabs
  let column = 0;
  let current: Tab;
  const tabs: Control[] = [];

  const addTab = (icon: string): Tab => {
    const tab: Tab = { page: el("control-page", pane.node), rows: [] };
    const node = el("control-tab", bar);
    node.innerHTML = icon;
    tabs.push({ node, tab });
    return tab;
  };
  const leaveFor = (action: () => void) => () => {
    close();
    action();
  };

  // --- General
  const first = addTab(general);
  let showVolume = () => {};
  if (volume) {
    const node = el("control-volume", first.page);
    const meter = volumeMeter(node, volume);
    first.rows.push([{ node, step: (by) => stepVolume(volume, by), press: () => volume.mute(!volume.get().muted) }]);
    showVolume = () => {
      meter();
      muteButton?.classList.toggle("is-active", volume.get().muted);
    };
    volume.onChange(() => open && showVolume());
  }
  const grid = el("control-grid", first.page);
  const buttons: Control[] = [];
  const button = (icon: string, name: string, press: () => void) => {
    const node = el("control-button", grid);
    el("control-icon", node).innerHTML = icon;
    text("control-name", name, node);
    buttons.push({ node, press });
    return node;
  };
  if (actions.inputs) button(inputs, "Inputs", leaveFor(actions.inputs));
  if (actions.settings) button(gear, "Settings", leaveFor(actions.settings));
  const muteButton = volume && button(silent, "Mute", () => volume.mute(!volume.get().muted));
  button(squares, "Arrange Apps", leaveFor(actions.arrange));
  for (let i = 0; i < buttons.length; i += 2) first.rows.push(buttons.slice(i, i + 2));
  current = first;

  // --- Live TV: favourites, then what was watched last
  if (tuner) {
    const live = addTab(television);
    let channels: Channel[] = [];
    const list = () => {
      const ids = load("favourites", []).concat(load("recent", []));
      const wanted = ids.map((id) => channels.find((c) => c.id === id)).concat(channels);
      const chosen = wanted.filter((c, i): c is Channel => !!c && wanted.indexOf(c) === i).slice(0, CHANNELS);
      live.page.innerHTML = "";
      live.rows = chosen.map((channel) => {
        const node = el("control-channel", live.page);
        logoCard(channel, node);
        text("control-name", channel.name, node);
        return [{ node, press: leaveFor(() => actions.channel(channel.id)) }];
      });
    };
    live.show = () => {
      if (channels.length) return list();
      tuner.channels().then(
        (all) => {
          channels = all;
          list();
        },
        (e) => {
          console.warn("No channels", e);
          live.page.innerHTML = "";
          text("control-empty dimmed", "No channels found", live.page);
        },
      );
    };
  }

  const rows = () => [tabs].concat(current.rows);
  const focused = () => rows()[row]?.[column];

  function focus(nextRow: number, nextColumn: number): void {
    focused()?.node.classList.remove("is-focused");
    row = nextRow;
    column = Math.max(0, Math.min((rows()[row]?.length || 1) - 1, nextColumn));
    const control = focused();
    control?.node.classList.add("is-focused");
    if (control?.tab) select(control.tab);
  }

  function select(tab: Tab): void {
    current = tab;
    tabs.forEach((t) => {
      t.node.classList.toggle("is-on", t.tab === tab);
      t.tab?.page.classList.toggle("is-on", t.tab === tab);
    });
    tab.show?.();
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
      focused()?.node.classList.remove("is-focused");
      select(first);
      focus(1, 0);
      open = true;
      pane.node.classList.add("is-on");
      onToggle(true);
      stayOpen();
    },
    close,
    bake: (next) => pane.bake(next),
    refresh() {
      showVolume();
      stayOpen();
    },
    onKey(key) {
      stayOpen();
      const control = focused();
      if (key === "back") return close();
      if (key === "ok") {
        control?.press?.();
        if (open) showVolume();
      }
      if (key === "left" || key === "right") {
        const by = key === "right" ? 1 : -1;
        if (!control?.step) return focus(row, column + by);
        control.step(by);
        showVolume();
      }
      if (key === "up") return row === 0 ? close() : focus(row - 1, row === 1 ? tabs.findIndex((t) => t.tab === current) : column);
      if (key === "down") return row === rows().length - 1 ? close() : focus(row + 1, row === 0 ? 0 : column); // below is the dock
    },
  };
}
