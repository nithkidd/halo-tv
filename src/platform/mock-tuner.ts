import { newCanvas } from "../engine/glass";
import { el } from "../ui/dom";
import { drawWallpaper } from "../ui/wallpaper";
import { known, look } from "./names";
import type { Channel, Inputs, Programme, Tuner } from "./types";

const HALF_HOUR = 30 * 60_000;
const NO_SIGNAL = "nosignal";

// Real channel names, but pretend numbers and programmes.
const channels: Channel[] = known
  .map((c, i): Channel => ({ ...c, number: i + 1 }))
  .concat({ id: NO_SIGNAL, name: "No Signal Test", number: 99, color: "#4a4f5c" });

const titles = ["Morning News", "Khmer Drama", "Kun Khmer Boxing", "Concert Night", "ព័ត៌មាន", "Comedy Hour", "Cooking at Home", "Family Movie", "Football Highlights", "គុនខ្មែរ", "Travel Cambodia", "Cartoon Time", "Talk Show"];
const lengths = [1, 2, 1, 3, 1, 2, 4]; // half hours; one round is seven hours
const ROUND = lengths.reduce((a, b) => a + b) * HALF_HOUR;

function programmes(channelId: string, from: number, to: number): Programme[] {
  const seed = known.findIndex((c) => c.id === channelId);
  if (seed < 0) return [];
  const found: Programme[] = [];
  let slot = Math.floor(from / ROUND) * lengths.length;
  let start = Math.floor(from / ROUND) * ROUND;
  while (start < to) {
    const end = start + lengths[(slot + seed * 3) % lengths.length]! * HALF_HOUR;
    if (end > from) found.push({ title: titles[(slot * 5 + seed * 7) % titles.length]!, start, end });
    start = end;
    slot++;
  }
  return found;
}

/** Its first place in the list. */
const rank = (c: Channel) => known.findIndex((k) => k.id === c.id) + 1 || channels.length;

/** A drifting landscape in the channel's own hue. */
export function mockTuner(appId: string): Tuner {
  const picture = el("mock-picture");
  return {
    appId,
    picture,
    channels: () => Promise.resolve(channels),
    programmes,
    async tune(id) {
      if (!picture.firstChild) {
        const { canvas, ctx } = newCanvas(1920, 1080);
        ctx.drawImage(drawWallpaper(), 0, 0);
        picture.append(canvas);
      }
      const channel = channels.find((c) => c.id === id);
      (picture.firstChild as HTMLElement).style.filter = `hue-rotate(${(channel?.number || 0) * 67}deg)`;
      if (id === NO_SIGNAL) throw new Error("No signal");
    },
    current: () => undefined,
    stop() {},
    names: known,
    arrange(order) {
      const numbers = channels.map((c) => c.number);
      const next = order || channels.slice().sort((a, b) => rank(a) - rank(b));
      next.forEach((c, i) => (c.number = numbers[i]!));
      channels.sort((a, b) => a.number - b.number);
    },
    rename: (channel, name) => void Object.assign(channel, look(name || known.find((k) => k.id === channel.id) || channel)),
    original: (channel) => known.find((k) => k.id === channel.id && k.name !== channel.name),
  };
}

/** Two devices plugged in, so that there is something to choose. */
export function mockInputs(appId: string): Inputs {
  const picture = el("mock-picture");
  return {
    appId,
    picture,
    list: () => Promise.resolve([1, 2, 3].map((number) => ({ number, connected: number < 3 }))),
    async show(number) {
      picture.style.background = `linear-gradient(135deg, hsl(${number * 110}, 45%, 40%), #10131c)`;
    },
    stop() {},
  };
}
