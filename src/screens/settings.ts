import { toggled } from "../engine/channels";
import { moveItem } from "../engine/grid";
import { load, save } from "../engine/store";
import { logoCard, text } from "../live/parts";
import type { AppInfo, Channel, Key, Platform, Tuner } from "../platform/types";
import { el, toast } from "../ui/dom";
import { menu, type Row } from "../ui/menu";
import { paintFace } from "../ui/tile";
import { SAVER_AFTER, saverAfter } from "../ui/saver";
import { drawWallpaper, wallpaperReady, wallpapers } from "../ui/wallpaper";
import type { Inside } from "./inside";

const COVER_MS = 260; // the tile has mostly filled the screen by then
const PICTURE_MS = 140; // not while the list is still moving
const DIGITS_MS = 1400;
const PAGE = 8; // rows that CH up and down skip

/** What Settings changes on Home. */
export interface HomeSettings {
  apps(): AppInfo[];
  /** Whether an app may be hidden; Halo needs some of them itself. */
  canHide(app: AppInfo): boolean;
  /** Shows the apps again, after hiding some or forgetting their order. */
  arranged(): void;
  arrange(): void;
  /** Applies the saved wallpaper, glass and motion. */
  look(): void;
  screenSaver(): void;
  /** Draws the wallpaper, darker, behind Settings. */
  backdrop(into: HTMLCanvasElement): void;
}

interface Page {
  title: string;
  rows(): Row[];
  index: number;
  numbers?: number[];
}

export function mountSettings(stage: HTMLElement, platform: Platform, home: HomeSettings, onClose: () => void): Inside {
  const { tuner } = platform;
  const root = el("layer settings", stage);
  const behind = document.createElement("canvas");
  behind.width = 960;
  behind.height = 540;
  behind.className = "layer";
  root.append(behind);
  const heading = text("settings-title", "", root);
  const picture = el("settings-picture", root);
  const note = text("settings-note dimmed", "", root);
  const list = menu(root);
  const digits = el("video-glass digits", root);

  let open = false;
  let coverTimer = 0;
  let pictureTimer = 0;
  let digitTimer = 0;
  let drawn = ""; // what the picture shows
  let pages: Page[] = [];
  let held: { from: number } | undefined; // the channel being moved, and its old place

  // --- Moving around
  const page = () => pages[pages.length - 1]!;

  function render(): void {
    heading.textContent = page().title;
    list.show(page().rows(), page().index, page().numbers);
    focused();
  }

  function push(title: string, rows: () => Row[], index = 0, numbers?: number[]): void {
    if (pages.length) page().index = list.index;
    pages.push({ title, rows, index, numbers });
    render();
  }

  function back(steps = 1): void {
    if (pages.length <= steps) return close();
    pages = pages.slice(0, -steps);
    render();
  }

  /** Shows the page again after a setting has changed. */
  function changed(): void {
    page().index = list.index;
    render();
  }

  function focused(): void {
    const row = list.current();
    note.textContent = held ? "Move with the arrows, or type a number. OK puts the channel here, Back leaves it where it was." : row?.note || "";
    clearTimeout(pictureTimer);
    pictureTimer = window.setTimeout(() => draw(row), PICTURE_MS);
  }

  function draw(row?: Row): void {
    const what = row?.picture ? page().title + row.name : "";
    if (what === drawn && picture.firstChild) return;
    drawn = what;
    picture.innerHTML = "";
    picture.style.background = "";
    if (row?.picture) return row.picture(picture);
    const icon = home.apps().find((a) => a.id === platform.settingsId);
    if (icon) paintFace(picture, icon);
  }

  /** Cancel comes first, so that a stray OK changes nothing. */
  function ask(question: string, note: string, answer: string, act: () => void, picture?: Row["picture"]): void {
    push(question, () => [
      { name: "Cancel", note, picture, press: () => back() },
      { name: answer, note, picture, press: act },
    ]);
  }

  // --- Pages
  const onOff = (on: boolean) => (on ? "On" : "Off");

  function main(): Row[] {
    const rows: Row[] = [
      { name: "Appearance", more: true, note: "The wallpaper, and how much glass and movement Halo uses.", press: () => push("Appearance", appearance) },
      { name: "Screen Saver", value: after(saverAfter()), more: true, note: "Slowly moving pictures and the time, when nobody has pressed a button for a while.", press: () => push("Screen Saver", saverRows) },
      { name: "Home Screen", more: true, note: "Arrange your apps, and choose which ones to show.", press: () => push("Home Screen", homeScreen) },
    ];
    if (tuner) rows.push({ name: "Channels", more: true, note: "Change the order, names and favourites of your channels.", press: () => void channels(tuner) });
    return rows.concat(
      { name: "Samsung Settings", more: true, note: "Picture, sound, network and updates: the TV lets only its own settings change these.", press: tvSettings },
      { name: "About", more: true, note: "Halo’s version and details of this TV.", press: () => void about() },
    );
  }

  function tvSettings(): void {
    (platform.system ? platform.system.settings() : platform.launch(platform.settingsId)).catch((e) => {
      console.error("TV settings did not open", e);
      toast(stage, "Samsung Settings couldn’t be opened");
    });
  }

  function appearance(): Row[] {
    const flip = (key: "solid" | "calm") => () => {
      save(key, !load(key, false));
      home.look();
      changed();
    };
    return [
      { name: "Wallpaper", value: chosen(), more: true, note: "The picture behind your apps.", picture: wallpaper(chosen()), press: () => push("Wallpaper", walls, wallpapers.findIndex((w) => w.name === chosen())) },
      { name: "Reduce Transparency", value: onOff(load("solid", false)), note: "Shows plain panels instead of glass.", press: flip("solid") },
      { name: "Reduce Motion", value: onOff(load("calm", false)), note: "Fades from one place to the next instead of moving. This is also the easiest on the TV.", press: flip("calm") },
    ];
  }

  const after = (minutes: number) => (minutes ? `After ${minutes} min` : "Never");

  function saverRows(): Row[] {
    const note = "Live TV and your other inputs are never interrupted.";
    return [{ name: "Start Now", note: "Any button ends it.", press: () => home.screenSaver() } as Row].concat(
      SAVER_AFTER.map((minutes) => ({
        name: after(minutes),
        value: minutes === saverAfter() ? "✓" : "",
        note,
        press() {
          save("saver", minutes);
          changed();
        },
      })),
    );
  }

  const chosen = () => load("wallpaper", wallpapers[0]!.name);
  const wallpaper = (name: string) => (box: HTMLElement) =>
    void wallpaperReady(name).then(
      () => drawn === page().title + list.current()?.name && !box.firstChild && box.append(drawWallpaper(name, 640)),
      (e) => console.warn("The wallpaper did not load", name, e),
    );

  function walls(): Row[] {
    return wallpapers.map(({ name }) => ({
      name,
      value: name === chosen() ? "✓" : "",
      picture: wallpaper(name),
      press() {
        if (name === chosen()) return;
        save("wallpaper", name);
        changed();
        // The new glass takes the TV a moment; show the tick first.
        const ready = wallpaperReady(name).catch((e) => console.warn("The wallpaper did not load", name, e));
        setTimeout(
          () =>
            void ready.then(() => {
              home.look();
              home.backdrop(behind);
            }),
          50,
        );
      },
    }));
  }

  function homeScreen(): Row[] {
    return [
      { name: "Arrange Apps", note: "Pick up an app on Home and move it. The first six are the dock.", press: () => (close(), home.arrange()) },
      { name: "Show or Hide Apps", more: true, note: "A hidden app stays on the TV; it only leaves Home.", press: () => push("Show or Hide Apps", apps) },
      {
        name: "Reset App Order",
        note: "Puts the apps back in their first order.",
        press: () =>
          ask("Reset the app order?", "Hidden apps stay hidden.", "Reset", () => {
            save("order", []);
            home.arranged();
            back();
            toast(stage, "Your apps are back in their first order");
          }),
      },
    ];
  }

  function apps(): Row[] {
    const hidden = load("hidden", []);
    return home.apps().filter(home.canHide).map((app) => ({
      name: app.name,
      value: hidden.indexOf(app.id) < 0 ? "Shown" : "Hidden",
      note: "Press OK to show or hide it.",
      picture: (box) => void paintFace(box, app),
      press() {
        save("hidden", toggled(load("hidden", []), app.id));
        home.arranged();
        changed();
      },
    }));
  }

  async function about(): Promise<void> {
    const rows = await platform.about();
    if (open) push("About", () => rows.map(([name, value]) => ({ name, value })));
  }

  // --- Channels
  async function channels(from: Tuner): Promise<void> {
    try {
      const all = await from.channels();
      if (!open) return;
      if (!all.length) throw new Error("No channels");
      push("Channels", () => [
        { name: "All Channels", value: String(all.length), more: true, note: "Press OK on a channel for its options, or hold OK to move it.", press: () => showAll(from, all) },
        {
          name: "Reset Channel Order",
          note: "Gives every channel its first number again.",
          press: () =>
            ask("Reset the channel order?", "Names and favourites stay as they are.", "Reset", () => {
              from.arrange();
              back();
              toast(stage, "Your channels have their first numbers again");
            }),
        },
      ]);
    } catch (e) {
      console.warn("No channels", e);
      toast(stage, "No channels found");
    }
  }

  function showAll(from: Tuner, all: Channel[]): void {
    const rows = () => {
      const favourites = load("favourites", []);
      return all.map((channel): Row => ({
        name: channel.name,
        channel,
        value: favourites.indexOf(channel.id) < 0 ? "" : "★",
        note: channel.about,
        picture: (box) => void logoCard(channel, box),
        press: () => push(`${channel.number}  ${channel.name}`, () => options(from, channel)),
        hold: pickUp,
      }));
    };
    push("All Channels", rows, 0, all.map((c) => c.number));
  }

  function options(from: Tuner, channel: Channel): Row[] {
    const picture = (box: HTMLElement) => void logoCard(channel, box);
    const favourite = load("favourites", []).indexOf(channel.id) >= 0;
    const rows: Row[] = [
      { name: "Move", note: "Give it another number.", picture, press: () => (back(), pickUp()) },
      {
        name: "Favourite",
        value: onOff(favourite),
        note: "Favourites have their own tab in Live TV and come first in Control Center.",
        picture,
        press() {
          save("favourites", toggled(load("favourites", []), channel.id));
          changed();
        },
      },
    ];
    /** Back to the list of channels, where the new name shows. */
    const name = (steps: number, to?: Channel) => {
      from.rename?.(channel, to);
      back(steps);
      toast(stage, `Channel ${channel.number} is now ${channel.name}`);
    };
    const { names } = from;
    if (names?.length && from.rename) {
      const choices = () =>
        names.map((to): Row => ({
          name: to.name,
          note: to.about,
          picture: (box) => void logoCard(to, box),
          press: () => ask(`Rename channel ${channel.number} to ${to.name}?`, `It is now called ${channel.name}.`, "Rename", () => name(3, to), (box) => void logoCard(to, box)),
        }));
      rows.push({ name: "Rename", more: true, note: "Choose from the channels Halo knows.", picture, press: () => push(`Name for channel ${channel.number}`, choices) });
    }
    const first = from.original?.(channel);
    if (first) rows.push({ name: "Use Original Name", value: first.name, note: "Takes back the new name.", picture, press: () => name(1) });
    return rows;
  }

  function pickUp(): void {
    held = { from: list.index };
    root.classList.add("is-holding");
    focused();
  }

  function putDown(keep: boolean): void {
    if (!held) return;
    const { from } = held;
    held = undefined;
    root.classList.remove("is-holding");
    clearDigits();
    const to = list.index;
    if (!keep) {
      list.carry(from);
    } else if (to !== from) {
      const all = page().rows().map((r) => r.channel!);
      const moved = all[from]!;
      const { name } = moved; // a channel without one is called by its number, which changes
      tuner?.arrange(moveItem(all, from, to));
      changed();
      toast(stage, `${name} is now channel ${moved.number}`);
    }
    focused();
  }

  // --- Typed channel numbers
  function typeDigit(digit: string): void {
    const typed = digits.classList.contains("is-on") ? digits.textContent + digit : digit;
    digits.textContent = typed.slice(-3);
    digits.classList.add("is-on");
    clearTimeout(digitTimer);
    digitTimer = window.setTimeout(goToTyped, DIGITS_MS);
  }

  function goToTyped(): void {
    clearDigits();
    const wanted = Number(digits.textContent);
    const at = (page().numbers || []).indexOf(wanted);
    if (at < 0) return toast(stage, `There is no channel ${wanted}`);
    go(at);
  }

  function clearDigits(): void {
    clearTimeout(digitTimer);
    digits.classList.remove("is-on");
  }

  function go(to: number): void {
    if (held) list.carry(to);
    else list.focus(to);
    focused();
  }

  function close(): void {
    open = false;
    held = undefined;
    root.classList.remove("is-holding", "is-on");
    clearTimeout(coverTimer);
    clearTimeout(pictureTimer);
    clearDigits();
    onClose();
  }

  return {
    appId: platform.settingsId,
    isOpen: () => open,
    async open() {
      if (open) return; // back from the TV's settings
      open = true;
      home.backdrop(behind);
      pages = [];
      push("Settings", main);
      coverTimer = window.setTimeout(() => root.classList.add("is-on"), COVER_MS);
    },
    close,
    onKey(key: Key) {
      if (/^\d$/.test(key)) return page().numbers && typeDigit(key);
      if (digits.classList.contains("is-on")) {
        if (key === "ok") return goToTyped();
        if (key === "back") return clearDigits();
      }
      if (key === "up") return go(list.index - 1);
      if (key === "down") return go(list.index + 1);
      if (key === "channel-up") return go(list.index - PAGE);
      if (key === "channel-down") return go(list.index + PAGE);
      if (held) {
        if (key === "ok" || key === "back") putDown(key === "ok");
        return;
      }
      if (key === "back" || key === "left") return pages.length > 1 || key === "back" ? back() : undefined;
      const row = list.current();
      if (key === "ok" || (key === "right" && row?.more)) row?.press?.();
      if (key === "hold") row?.hold?.();
    },
  };
}
