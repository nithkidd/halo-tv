import { pick, programmeAt, stepChannel, toggled } from "../engine/channels";
import { load, save } from "../engine/store";
import { banner } from "../live/banner";
import { list } from "../live/list";
import { text } from "../live/parts";
import { strip } from "../live/strip";
import type { Live, Overlay } from "../live/types";
import type { Channel, Key, Tuner } from "../platform/types";
import { el, toast } from "../ui/dom";
import type { Inside } from "./inside";

const TUNE_MS = 200; // holding CH skips past channels without tuning to each
const DIGITS_MS = 1600;
const RECENT = 8;
const NEXT_MS = 6 * 3_600_000; // how far ahead to look for what comes next
const COVER_MS = 260; // the tile has mostly filled the screen by then
const FADE_MS = 200; // as in live.css
const STOP_MS = 400; // the picture stays until Home is back, instead of a black screen

/** Resolves once what was just changed is on its way to the screen. */
const painted = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

export function mountLiveTv(stage: HTMLElement, tuner: Tuner, onClose: () => void): Inside {
  const root = el("layer live", stage);
  const screen = el("layer live-screen", root);
  screen.append(tuner.picture);
  const lost = el("layer live-lost", screen);
  text("live-lost-title", "No Signal", lost);
  text("dimmed", "Check that the antenna cable is firmly connected, or try moving the antenna.", lost);
  text("button is-focused", "Try Again", lost);
  const digits = el("video-glass digits", root);

  let open = false;
  let views: { banner: Overlay; info: Overlay; strip: Overlay; list: Overlay };
  let ready = false;
  let live: Live;
  let overlay: Overlay | undefined;
  let hideTimer = 0;
  let tuneTimer = 0;
  let digitTimer = 0;
  let coverTimer = 0;
  let revealTimer = 0;
  let stopTimer = 0;
  let tuning = 0;

  async function prepare(): Promise<void> {
    const channels = await tuner.channels();
    if (!channels.length) throw new Error("No channels");
    const recent = load("recent", []);
    const watching = tuner.current();
    live = {
      channels,
      current: pick(channels, (watching ? [watching] : []).concat(recent))[0] || (channels[0] as Channel),
      favourites: load("favourites", []),
      recent,
      now(channel) {
        const time = Date.now();
        const all = tuner.programmes(channel.id, time, time + NEXT_MS);
        const now = programmeAt(all, time);
        return { now, next: now && programmeAt(all, now.end) };
      },
      tune,
      toggleFavourite(channel) {
        live.favourites = toggled(live.favourites, channel.id);
        save("favourites", live.favourites);
        const added = live.favourites.indexOf(channel.id) >= 0;
        toast(stage, `${channel.name} ${added ? "added to" : "removed from"} Favourites`);
      },
      names: tuner.names || [],
      rename(name) {
        tuner.rename?.(live.current, name);
        toast(stage, `Channel ${live.current.number} is now ${live.current.name}`);
      },
      original: () => tuner.original?.(live.current),
    };
    views = { banner: banner(live, false), info: banner(live, true), strip: strip(live), list: list(live) };
    Object.values(views).forEach((v) => root.append(v.node));
    ready = true;
  }

  function show(next?: Overlay): void {
    if (overlay !== next) overlay?.node.classList.remove("is-on");
    overlay = next;
    if (next) {
      next.show();
      next.node.classList.add("is-on");
    }
    stayAwake();
  }

  /** Restarts the countdown that hides the overlay. */
  function stayAwake(): void {
    clearTimeout(hideTimer);
    if (overlay?.timeout) hideTimer = window.setTimeout(() => show(), overlay.timeout);
  }

  function tune(channel: Channel, delay = TUNE_MS): void {
    live.current = channel;
    root.classList.remove("is-lost");
    show(views.banner);
    clearTimeout(tuneTimer);
    const attempt = ++tuning;
    tuneTimer = window.setTimeout(() => {
      live.recent = [channel.id].concat(live.recent.filter((id) => id !== channel.id)).slice(0, RECENT);
      save("recent", live.recent);
      tuner.tune(channel.id).catch((e) => {
        if (attempt !== tuning) return; // already on another channel
        console.warn("Tuning failed", channel.name, e);
        root.classList.add("is-lost");
      });
    }, delay);
  }

  function typeDigit(digit: string): void {
    const typed = digits.classList.contains("is-on") ? digits.textContent + digit : digit;
    digits.textContent = typed.slice(-3);
    digits.classList.add("is-on");
    clearTimeout(digitTimer);
    digitTimer = window.setTimeout(goToTyped, DIGITS_MS);
  }

  function goToTyped(): void {
    clearDigits();
    const channel = live.channels.find((c) => c.number === Number(digits.textContent));
    if (channel) tune(channel);
    else toast(stage, `There is no channel ${Number(digits.textContent)}`);
  }

  function clearDigits(): void {
    clearTimeout(digitTimer);
    digits.classList.remove("is-on");
  }

  function close(): void {
    open = false;
    tuning++;
    clearTimeout(tuneTimer);
    clearDigits();
    show();
    clearTimeout(coverTimer);
    root.classList.remove("is-on");
    seeThrough(false);
    onClose();
    stopTimer = window.setTimeout(() => tuner.stop(), STOP_MS);
  }

  function onKey(key: Key): void {
    if (!ready) return key === "back" ? close() : undefined; // still asking for the channels
    if (/^\d$/.test(key)) return typeDigit(key);
    if (digits.classList.contains("is-on")) {
      if (key === "ok") return goToTyped();
      if (key === "back") return clearDigits();
    }
    if (key === "channel-up") return tune(stepChannel(live.channels, live.current, 1));
    if (key === "channel-down") return tune(stepChannel(live.channels, live.current, -1));
    if (key === "channels") return show(overlay === views.list ? undefined : views.list);
    if (key === "info") return show(overlay === views.info ? undefined : views.info);
    if (overlay?.onKey(key)) {
      if (overlay) stayAwake();
      return;
    }
    if (key === "back") return overlay && overlay !== views.banner ? show() : close();
    if (key === "hold") return live.toggleFavourite(live.current);
    if (key === "up") return overlay === views.info ? show() : undefined;
    if (overlay && overlay !== views.banner) return;
    if (key === "ok") return root.classList.contains("is-lost") ? tune(live.current) : show(views.strip);
    if (key === "left") return show(views.list);
    if (key === "down") return show(views.info);
  }

  /** Takes Home away from between the page and the TV's picture. */
  function seeThrough(on: boolean): void {
    clearTimeout(revealTimer);
    document.documentElement.classList.toggle("is-live", on);
  }

  return {
    appId: tuner.appId,
    isOpen: () => open,
    async open(target) {
      open = true;
      clearTimeout(stopTimer);
      await painted(); // asking the TV for its channels holds everything up, so get moving first
      try {
        if (!ready) await prepare();
      } catch (e) {
        open = false;
        throw e;
      }
      if (!open) return; // Back was pressed meanwhile
      live.favourites = load("favourites", []); // Settings may have changed them
      live.current = live.channels.find((c) => c.id === target) || live.current;
      tune(live.current, 0); // the picture needs most of a second, so before anything else
      clearTimeout(coverTimer);
      clearTimeout(revealTimer);
      coverTimer = window.setTimeout(() => {
        root.classList.add("is-on");
        revealTimer = window.setTimeout(() => seeThrough(true), FADE_MS);
      }, COVER_MS);
    },
    close,
    onKey,
  };
}
