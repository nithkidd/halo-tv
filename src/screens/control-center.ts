import { DARK_GLASS, type Backdrop, type Rect } from "../engine/glass";
import { nearest } from "../engine/nearest";
import { load } from "../engine/store";
import { logoCard, text } from "../live/parts";
import type { Channel, Key, Platform } from "../platform/types";
import { el } from "../ui/dom";
import { glassPane, type GlassPane } from "../ui/glass-pane";
import { setSymbol, type SymbolName } from "../ui/symbols";
import { stepVolume, volumeMeter } from "../ui/volume-hud";

// Measured from Apple's picture of tvOS 27: two columns, the top right corner of the screen.
const LEFT = 1420;
const TOP = 131;
const SIDE = 208; // of the square; also the width of a pill
const SMALL = 96; // height of a pill; even, as half of it is a radius
const GAP = 16;
const WIDE = SIDE * 2 + GAP;
const TAB = 60; // from one tab to the next

const IDLE_MS = 20_000;
const CHANNELS = 4;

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
  rect: Rect;
  press(): void;
  /** Left and right, for a control that uses them itself. */
  step?(by: 1 | -1): void;
}

interface Tab {
  node: HTMLElement;
  page: HTMLElement;
  controls: Control[];
  show?(): void;
}

/**
 * Control Center after tvOS 27: the time and tabs in a row, and below them pieces of dark glass
 * that spring out of that corner. Each is a layer of its own, so moving them costs the TV no
 * painting. `onToggle` hears when it opens and closes.
 */
export function controlCenter(
  stage: HTMLElement,
  from: Pick<Platform, "volume" | "tuner" | "system">,
  actions: Actions,
  onToggle: (open: boolean) => void,
): ControlCenter {
  const { volume, tuner, system } = from;
  const root = el("control", stage);
  el("control-dim", root);
  const panes: GlassPane[] = [];
  const bar = el("control-bar", root);
  const time = text("control-time", "", bar);
  const thumb = el("control-thumb", bar);
  const tabs: Tab[] = [];

  let open = false;
  let idleTimer = 0;
  let tab = 0;
  let index = -1; // among the tab's controls; -1 is the row of tabs

  /** A piece of glass; `order` is its turn to appear. Returns what lies on it. */
  function piece(className: string, rect: Rect, radius: number, order: number, parent: HTMLElement): HTMLElement {
    const pane = glassPane("piece", radius, rect, undefined, DARK_GLASS);
    pane.node.style.left = rect.x + "px";
    pane.node.style.top = rect.y + "px";
    pane.node.style.setProperty("--order", String(order));
    panes.push(pane);
    parent.append(pane.node);
    const face = el("piece-face " + className, pane.node);
    face.style.borderRadius = radius + "px";
    return face;
  }

  function addTab(symbol: SymbolName): Tab {
    const node = el("control-tab", bar);
    setSymbol(node, symbol);
    tabs.push({ node, page: el("control-page", root), controls: [] });
    return tabs[tabs.length - 1]!;
  }

  /** Puts a tab's controls where the next one fits: a square, then pills. */
  function filler(to: Tab) {
    const free: [number, number][] = [];
    let row = 0; // the first that is quite empty
    const add = (className: string, x: number, y: number, width: number, height: number, control: Omit<Control, "node" | "rect">) => {
      const rect = { x: LEFT + x, y: TOP + y, width, height };
      const node = piece(className, rect, height === SIDE ? 44 : SMALL / 2, to.controls.length + 1, to.page);
      to.controls.push({ node, rect, ...control });
      return node;
    };
    const label = (node: HTMLElement, symbol: SymbolName, name: string) => {
      setSymbol(el("control-icon", node), symbol);
      const words = el("control-words", node);
      text("control-name", name, words);
      return node;
    };
    const step = SMALL + GAP;
    return {
      square(symbol: SymbolName, name: string, press: () => void) {
        free.push([SIDE + GAP, row * step], [SIDE + GAP, (row + 1) * step]);
        const node = label(add("is-square", 0, row * step, SIDE, SIDE, { press }), symbol, name);
        row += 2;
        return node;
      },
      pill(symbol: SymbolName, name: string, press: () => void) {
        if (!free.length) free.push([0, row * step], [SIDE + GAP, row++ * step]);
        const [x, y] = free.shift()!;
        return label(add("is-pill", x, y, SIDE, SMALL, { press }), symbol, name);
      },
      wide(className: string, control: Omit<Control, "node" | "rect">) {
        return add("is-wide " + className, 0, row++ * step, WIDE, SMALL, control);
      },
    };
  }

  const leaveFor = (action: () => void) => () => {
    close();
    action();
  };
  const say = (node: HTMLElement, name: string, value = "") => {
    const words = node.querySelector(".control-words") as HTMLElement;
    words.innerHTML = "";
    text("control-name", name, words);
    if (value) text("control-value", value, words);
  };

  // --- Live TV: favourites, then what was watched last
  if (tuner) {
    const live = addTab("tv");
    const lines = filler(live);
    const cards = Array.from({ length: CHANNELS }, () => lines.wide("control-channel", { press() {} }));
    const all = live.controls;
    let channels: Channel[] = [];
    const show = (chosen: Channel[]) => {
      cards.forEach((node, i) => {
        node.innerHTML = "";
        node.parentElement!.style.visibility = chosen[i] ? "" : "hidden";
      });
      live.controls = chosen.map((channel, i) => {
        const { node, rect } = all[i]!;
        logoCard(channel, node);
        text("control-name", channel.name, node);
        text("control-value", String(channel.number), node);
        return { node, rect, press: leaveFor(() => actions.channel(channel.id)) };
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
        (found) => {
          channels = found;
          list();
        },
        (e) => {
          console.warn("No channels", e);
          empty.textContent = "No channels found";
        },
      );
    };
  }

  // --- Sound
  let showVolume = () => {};
  if (volume) {
    const sound = addTab("speaker");
    const fill = filler(sound);
    const flip = () => volume.mute(!volume.get().muted);
    const meter = volumeMeter(fill.wide("control-volume", { step: (by) => stepVolume(volume, by), press: flip }), volume);
    const mute = fill.pill("silent", "Mute", flip);
    mute.classList.add("is-toggle");
    showVolume = () => {
      meter();
      const { muted } = volume.get();
      mute.classList.toggle("is-active", muted);
      say(mute, "Mute", muted ? "On" : "Off");
    };
    volume.onChange(() => open && showVolume());
  }

  // --- General
  const main = addTab("controls");
  const fill = filler(main);
  let showNetwork = () => {};
  if (actions.settings) fill.square("gear", "Halo Settings", leaveFor(actions.settings));
  if (system) {
    let signal = false; // shown in place of the name
    const node = fill.pill("wifi", "Wi\u2011Fi", () => {
      signal = !signal;
      showNetwork();
    });
    showNetwork = () =>
      void system.network().then(
        (now) => {
          say(node, now?.wireless === false ? "Network" : "Wi\u2011Fi", !now ? "Off" : signal && now.wireless ? `Signal ${Math.round(now.signal * 100)}%` : now.name);
          node.classList.toggle("is-connected", !!now);
        },
        (e) => console.warn("The network is not known", e),
      );
    fill.pill("sliders", "Samsung Settings", leaveFor(() => actions.leave("Samsung Settings", () => system.settings())));
  }
  if (actions.inputs) fill.pill("plug", "Inputs", leaveFor(actions.inputs));
  fill.pill("apps", "Arrange Apps", leaveFor(actions.arrange));
  const home = tabs.indexOf(main);
  tabs.forEach((t, i) => (t.node.style.left = `${LEFT + WIDE - 58 - (tabs.length - 1 - i) * TAB}px`));
  time.style.right = `${1920 - (LEFT + WIDE) + tabs.length * TAB + 16}px`;

  const focused = () => tabs[tab]!.controls[index];

  function focus(next: number): void {
    focused()?.node.classList.remove("is-focused");
    index = next;
    focused()?.node.classList.add("is-focused");
    bar.classList.toggle("is-focused", index < 0);
  }

  function select(next: number): void {
    if (!tabs[next]) return;
    focus(-1);
    tab = next;
    tabs.forEach((t, i) => {
      t.node.classList.toggle("is-on", i === tab);
      t.page.classList.toggle("is-on", i === tab);
    });
    thumb.style.transform = `translate3d(${tabs[tab]!.node.offsetLeft}px, 0, 0)`;
    tabs[tab]!.show?.();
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
      time.textContent = clockTime(Date.now());
      showVolume();
      showNetwork();
      thumb.style.transition = "none"; // it slides between tabs, but not from the last time
      select(home);
      thumb.offsetWidth;
      thumb.style.transition = "";
      open = true;
      root.classList.add("is-on");
      onToggle(true);
      stayOpen();
    },
    close,
    bake: (backdrop) => panes.forEach((pane) => pane.bake(backdrop)),
    refresh() {
      showVolume();
      stayOpen();
    },
    onKey(key) {
      stayOpen();
      if (key === "back") return close();
      const control = focused();
      if (!control) {
        if (key === "left") select(tab - 1);
        else if (key === "right") select(tab + 1);
        else if ((key === "down" || key === "ok") && tabs[tab]!.controls.length) focus(0);
        return;
      }
      if (key === "ok") {
        control.press();
        if (open) showVolume();
      } else if (control.step && (key === "left" || key === "right")) {
        control.step(key === "right" ? 1 : -1);
        showVolume();
      } else if (key === "up" || key === "down" || key === "left" || key === "right") {
        const next = nearest(control.rect, tabs[tab]!.controls.map((c) => c.rect), key);
        if (next >= 0) focus(next);
        else if (key === "up") focus(-1);
      }
    },
  };
}

function clockTime(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
