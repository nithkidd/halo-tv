import bluetooth from "@phosphor-icons/core/assets/bold/bluetooth-bold.svg";
import wifi from "@phosphor-icons/core/assets/bold/wifi-high-bold.svg";
import size from "@phosphor-icons/core/assets/fill/frame-corners-fill.svg";
import gear from "@phosphor-icons/core/assets/fill/gear-fill.svg";
import inputs from "@phosphor-icons/core/assets/fill/plugs-fill.svg";
import general from "@phosphor-icons/core/assets/fill/sliders-horizontal-fill.svg";
import quick from "@phosphor-icons/core/assets/fill/faders-fill.svg";
import silent from "@phosphor-icons/core/assets/fill/speaker-slash-fill.svg";
import squares from "@phosphor-icons/core/assets/fill/squares-four-fill.svg";
import television from "@phosphor-icons/core/assets/fill/television-simple-fill.svg";
import type { Backdrop, Rect } from "../engine/glass";
import { load } from "../engine/store";
import { logoCard, text } from "../live/parts";
import type { Channel, Key, Platform, ShortcutName } from "../platform/types";
import { el } from "../ui/dom";
import { glassPane, type GlassPane } from "../ui/glass-pane";
import { stepVolume, volumeMeter } from "../ui/volume-hud";

// Above the dock and away from the tiles, so the glass only ever covers the wallpaper.
const LEFT = 1320;
const WIDTH = 520;
const PILL = 92; // height
const TOP = 292; // of what the tabs show
const STEP = PILL + 14;
const ROUND = 112;
const PER_ROW = 4;
const CLARITY = 0.55;
const IDLE_MS = 20_000;
const CHANNELS = 4;

const icons: Record<ShortcutName, string> = { "Quick Menu": quick, Bluetooth: bluetooth, "Wi\u2011Fi": wifi, "Picture Size": size };

export interface Actions {
  inputs?(): void;
  settings?(): void;
  arrange(): void;
  channel(id: string): void;
  /** Something that takes the screen, named for when it fails. */
  leave(name: string, open: () => Promise<void>): void;
}

export interface ControlCenter {
  isOpen(): boolean;
  open(): void;
  close(): void;
  /** Makes the glass, for the wallpaper as it is now. */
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

/**
 * Pieces of clear glass that spring out of the clock, after tvOS. Each is a layer of its own,
 * so moving them costs the TV no painting.
 * `onToggle` hears when it opens and closes.
 */
export function controlCenter(
  stage: HTMLElement,
  from: Pick<Platform, "volume" | "tuner" | "shortcuts">,
  actions: Actions,
  onToggle: (open: boolean) => void,
): ControlCenter {
  const { volume, tuner } = from;
  const root = el("control", stage);
  const panes: GlassPane[] = [];
  /** A piece of glass; `order` is its turn to appear. Returns what lies on it. */
  const piece = (className: string, rect: Rect, order: number, parent: HTMLElement): HTMLElement => {
    const pane = glassPane("piece", Math.min(rect.width, rect.height) / 2, rect, undefined, CLARITY);
    pane.node.style.left = rect.x + "px";
    pane.node.style.top = rect.y + "px";
    pane.node.style.setProperty("--order", String(order));
    panes.push(pane);
    parent.append(pane.node);
    return el("piece-face " + className, pane.node);
  };
  const clock = el("control-clock", root);
  const time = text("control-time", "", clock);
  const date = text("control-date dimmed", "", clock);
  const bar = piece("control-tabs", { x: LEFT, y: 200, width: from.tuner ? 208 : 104, height: 72 }, 1, root);
  const thumb = el("control-thumb", bar);

  let open = false;
  let idleTimer = 0;
  let row = 0; // 0 is the tabs
  let column = 0;
  let current: Tab;
  const tabs: Control[] = [];

  const addTab = (icon: string): Tab => {
    const tab: Tab = { page: el("control-page", root), rows: [] };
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
    const node = piece("control-volume", { x: LEFT, y: TOP, width: WIDTH, height: PILL }, 2, first.page);
    const meter = volumeMeter(node, volume);
    first.rows.push([{ node, step: (by) => stepVolume(volume, by), press: () => volume.mute(!volume.get().muted) }]);
    showVolume = () => {
      meter();
      muteButton?.classList.toggle("is-active", volume.get().muted);
    };
    volume.onChange(() => open && showVolume());
  }
  const buttons: Control[] = [];
  const button = (icon: string, name: string, press: () => void) => {
    const i = buttons.length;
    const x = LEFT + (i % PER_ROW) * ((WIDTH - ROUND) / (PER_ROW - 1));
    const y = TOP + (volume ? STEP + 6 : 0) + Math.floor(i / PER_ROW) * (ROUND + 56);
    const node = piece("control-button", { x, y, width: ROUND, height: ROUND }, 3 + i, first.page);
    el("control-icon", node).innerHTML = icon;
    text("control-name", name, node);
    buttons.push({ node, press });
    return node;
  };
  if (actions.inputs) button(inputs, "Inputs", leaveFor(actions.inputs));
  if (actions.settings) button(gear, "Settings", leaveFor(actions.settings));
  const muteButton = volume && button(silent, "Mute", () => volume.mute(!volume.get().muted));
  button(squares, "Arrange", leaveFor(actions.arrange));
  from.shortcuts?.forEach(({ name, open }) => button(icons[name], name, leaveFor(() => actions.leave(name, open))));
  for (let i = 0; i < buttons.length; i += PER_ROW) first.rows.push(buttons.slice(i, i + PER_ROW));
  current = first;

  // --- Live TV: favourites, then what was watched last
  if (tuner) {
    const live = addTab(television);
    let channels: Channel[] = [];
    const lines = Array.from({ length: CHANNELS }, (_, i) =>
      piece("control-channel", { x: LEFT, y: TOP + i * STEP, width: WIDTH, height: PILL }, 2 + i, live.page),
    );
    const show = (chosen: Channel[]) => {
      lines.forEach((node, i) => {
        node.innerHTML = "";
        node.parentElement!.style.visibility = chosen[i] ? "" : "hidden";
      });
      live.rows = chosen.map((channel, i) => {
        const node = lines[i]!;
        logoCard(channel, node);
        text("control-name", channel.name, node);
        return [{ node, press: leaveFor(() => actions.channel(channel.id)) }];
      });
    };
    const empty = text("control-empty dimmed", "", live.page);
    const list = () => {
      const ids = load("favourites", []).concat(load("recent", []));
      const wanted = ids.map((id) => channels.find((c) => c.id === id)).concat(channels);
      show(wanted.filter((c, i): c is Channel => !!c && wanted.indexOf(c) === i).slice(0, CHANNELS));
    };
    live.show = () => {
      if (channels.length) return list();
      show([]);
      tuner.channels().then(
        (all) => {
          channels = all;
          list();
        },
        (e) => {
          console.warn("No channels", e);
          empty.textContent = "No channels found";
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
    tabs.forEach((t, i) => {
      if (t.tab === tab) thumb.style.transform = `translate3d(${i * 104}px, 0, 0)`;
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
    root.classList.remove("is-on");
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
      root.classList.add("is-on");
      onToggle(true);
      stayOpen();
    },
    close,
    bake: (next) => panes.forEach((pane) => pane.bake(next)),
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
