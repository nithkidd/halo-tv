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
const SMALL = 96; // height of a pill, and a circle; even, as half of it is a radius
const GAP = 16;
const WIDE = SIDE * 2 + GAP;
const TAB = 60; // from one tab to the next
const OPTION = 74;
const HEAD = 78;

const IDLE_MS = 20_000;
const CHANNELS = 4;
const SLEEP = [15, 30, 60, 120]; // minutes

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

/** A list that opens in the place of the controls. */
interface Sheet {
  options: { node: HTMLElement; press(): void }[];
  index: number;
  opener: number;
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
  let sheet: Sheet | undefined;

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

  /** Puts a tab's controls where the next one fits: a square, then pills, then circles. */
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
      circles(list: { symbol: SymbolName; name: string; press(): void }[]) {
        list.forEach(({ symbol, name, press }, i) => label(add("is-circle", (i * (WIDE - SMALL)) / 3, row * step, SMALL, SMALL, { press }), symbol, name));
        row++;
      },
    };
  }

  const leaveFor = (action: () => void) => () => {
    close();
    action();
  };
  const samsung = (name: string, screen: "quick" | "speakers" | "network") => {
    const show = system?.open[screen];
    return show && leaveFor(() => actions.leave(name, show));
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
    const mode = samsung("Sound Mode", "quick");
    if (mode) fill.pill("sliders", "Sound Mode", mode);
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
  let showTimer = () => {};
  let off = 0; // when the TV goes off by itself
  if (system) {
    const { powerOff, sleepIn, network } = system;
    if (powerOff) fill.square("power", "Power Off", leaveFor(() => actions.leave("Power Off", powerOff)));
    const wifi = samsung("Network", "network");
    if (wifi) {
      const node = fill.pill("wifi", "Wi\u2011Fi", wifi);
      showNetwork = () =>
        void network?.().then(
          ({ name, connected }) => {
            say(node, "Wi\u2011Fi", connected ? name : "Off");
            node.classList.toggle("is-connected", connected);
          },
          (e) => console.warn("The network is not known", e),
        );
    }
    const picture = samsung("Picture Mode", "quick");
    if (picture) fill.pill("picture", "Picture Mode", picture);
    const output = samsung("Sound Output", "speakers");
    if (output) fill.pill("hifi", "Sound Output", output);
    if (sleepIn) {
      const node = fill.pill("timer", "Sleep Timer", () => openSheet());
      const set = (minutes?: number) => () => {
        off = minutes ? Date.now() + minutes * 60_000 : 0;
        actions.leave("Sleep Timer", () => sleepIn(minutes));
        showTimer();
        closeSheet();
      };
      showTimer = () => (off > Date.now() ? say(node, "Off at", clockTime(off)) : say(node, "Sleep Timer"));
      const height = HEAD + (SLEEP.length + 1) * OPTION + 14;
      const pane = piece("control-sheet", { x: LEFT, y: TOP, width: WIDE, height }, 44, 0, root);
      pane.parentElement!.classList.add("is-sheet");
      const openSheet = () => {
        pane.innerHTML = "";
        text("sheet-title", "Sleep Timer", pane);
        const running = off > Date.now();
        const options = SLEEP.map((minutes) => ({ name: minutes < 60 ? `${minutes} minutes` : minutes === 60 ? "1 hour" : `${minutes / 60} hours`, press: set(minutes) }));
        options.push({ name: running ? "Cancel Timer" : "Cancel", press: running ? set() : closeSheet });
        sheet = { opener: index, index: 0, options: options.map(({ name, press }) => ({ node: text("sheet-option", name, pane), press })) };
        root.classList.add("is-asking");
        pick(0);
      };
    }
  }
  const game = samsung("Game Mode", "quick");
  const circles: { symbol: SymbolName; name: string; press(): void }[] = [];
  if (game) circles.push({ symbol: "game", name: "Game Mode", press: game });
  if (actions.inputs) circles.push({ symbol: "plug", name: "Inputs", press: leaveFor(actions.inputs) });
  circles.push({ symbol: "apps", name: "Arrange Apps", press: leaveFor(actions.arrange) });
  if (actions.settings) circles.push({ symbol: "gear", name: "Settings", press: leaveFor(actions.settings) });
  fill.circles(circles);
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

  function pick(next: number): void {
    if (!sheet) return;
    sheet.index = Math.max(0, Math.min(sheet.options.length - 1, next));
    sheet.options.forEach(({ node }, i) => node.classList.toggle("is-focused", i === sheet!.index));
  }

  function closeSheet(): void {
    if (!sheet) return;
    const { opener } = sheet;
    sheet = undefined;
    root.classList.remove("is-asking");
    focus(opener);
  }

  function stayOpen(): void {
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(close, IDLE_MS);
  }

  function close(): void {
    clearTimeout(idleTimer);
    if (!open) return;
    closeSheet();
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
      showTimer();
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
      if (sheet) {
        if (key === "back") closeSheet();
        else if (key === "ok") sheet.options[sheet.index]!.press();
        else if (key === "up" || key === "down") pick(sheet.index + (key === "down" ? 1 : -1));
        return;
      }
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
