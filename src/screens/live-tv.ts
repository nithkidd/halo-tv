import { fillGaps, HALF_HOUR, pick, programmeAt, stepChannel, toggled } from "../engine/channels";
import { load, save } from "../engine/store";
import { banner } from "../live/banner";
import { guide } from "../live/guide";
import { list } from "../live/list";
import { text } from "../live/parts";
import { strip } from "../live/strip";
import type { Live, Overlay } from "../live/types";
import type { Channel, Key, Tuner } from "../platform/types";
import { el, toast } from "../ui/dom";

const TUNE_MS = 200; // holding CH skips past channels without tuning to each
const DIGITS_MS = 1600;
const RECENT = 8;
const FADE_MS = 350; // as in live.css

export interface LiveTv {
  isOpen(): boolean;
  /** Also brings the picture back after another app was in front. */
  open(): Promise<void>;
  onKey(key: Key): void;
}

export function mountLiveTv(stage: HTMLElement, tuner: Tuner, onClose: () => void): LiveTv {
  const root = el("layer live", stage);
  const screen = el("layer live-screen", root);
  screen.append(tuner.picture);
  const lost = el("layer live-lost", screen);
  text("live-lost-title", "No Signal", lost);
  text("dimmed", "Check that the antenna cable is firmly connected, or try moving the antenna.", lost);
  text("button is-focused", "Try Again", lost);
  const digits = el("video-glass digits", root);

  let open = false;
  let views: { banner: Overlay; info: Overlay; strip: Overlay; list: Overlay; guide: Overlay };
  let live: Live;
  let overlay: Overlay | undefined;
  let hideTimer = 0;
  let tuneTimer = 0;
  let digitTimer = 0;
  let revealTimer = 0;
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
      programmes: (channel, from, to) => fillGaps(tuner.programmes(channel.id, from, to), from, to),
      now(channel) {
        const time = Date.now();
        const all = live.programmes(channel, time, time + 12 * HALF_HOUR);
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
        toast(stage, `Channel ${live.current.number} is now ${name.name}`);
      },
    };
    views = { banner: banner(live, false), info: banner(live, true), strip: strip(live), list: list(live), guide: guide(live, stage) };
    Object.values(views).forEach((v) => root.append(v.node));
  }

  function show(next?: Overlay): void {
    if (overlay !== next) overlay?.node.classList.remove("is-on");
    overlay = next;
    const small = next === views.guide;
    if (small !== root.classList.contains("is-guide")) {
      root.classList.toggle("is-guide", small);
      if (open) tuner.shrink(small);
    }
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

  function tune(channel: Channel): void {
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
    }, TUNE_MS);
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
    tuner.stop();
    root.classList.remove("is-on");
    seeThrough(false);
    onClose();
  }

  function onKey(key: Key): void {
    if (/^\d$/.test(key)) return typeDigit(key);
    if (digits.classList.contains("is-on")) {
      if (key === "ok") return goToTyped();
      if (key === "back") return clearDigits();
    }
    if (key === "channel-up") return tune(stepChannel(live.channels, live.current, 1));
    if (key === "channel-down") return tune(stepChannel(live.channels, live.current, -1));
    if (key === "guide") return show(overlay === views.guide ? undefined : views.guide);
    if (key === "info") return show(overlay === views.info ? undefined : views.info);
    if (overlay?.onKey(key)) {
      if (overlay) stayAwake();
      return;
    }
    if (key === "back") return overlay && overlay !== views.banner ? show() : close();
    if (key === "hold") return live.toggleFavourite(live.current);
    if (key === "up") return show(overlay === views.info ? undefined : views.guide);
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
    isOpen: () => open,
    async open() {
      if (!live) await prepare();
      open = true;
      root.classList.add("is-on");
      revealTimer = window.setTimeout(() => seeThrough(true), FADE_MS);
      tune(live.current);
    },
    onKey,
  };
}
