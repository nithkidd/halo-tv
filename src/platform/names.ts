import { stations } from "../engine/stations";
import { load, save } from "../engine/store";
import list from "./channels.json";
import type { Channel } from "./types";

/** Filled in by scripts/build.mjs from icons-local/channels/ and icons-local/my-channels.json. */
declare const __LOGOS__: Record<string, string>;
declare const __MY_CHANNELS__: Record<string, string>;
/** The antenna's or cable's own numbers in the order to show them; from my-order.json. */
declare const __MY_ORDER__: number[];
/** Those numbers' physical channels, to know the stations on another TV; from my-physical.json. */
declare const __MY_PHYSICAL__: Record<string, number>;

/** Channels Halo knows by name. They have no number until one is given that name. */
export const known: Channel[] = list.map((c) => ({ id: c.id, name: c.name, color: c.color, card: c.card, about: c.about, number: 0, logo: __LOGOS__[c.id] }));

/** Analogue stations send no name, so it comes from the owner, or is just the number. */
export function named(list: { id: string; major: number; ptc?: number; sent: string }[]): Channel[] {
  const numbers = stations(list, __MY_PHYSICAL__);
  return list.map(({ id, sent }, i) => {
    sentNames[id] = sent;
    sentOn[id] = numbers[i]!;
    return withName(id, load("names", {})[id] || firstName(id));
  });
}
const sentNames: Record<string, string> = {};
/** Channel id to the station's number in the owner's lists. */
const sentOn: Record<string, number> = {};
const firstName = (id: string) => __MY_CHANNELS__[sentOn[id]!];

function withName(id: string, nameId?: string): Channel {
  const station = sentOn[id]!;
  const number = load("numbers", {})[station] || __MY_ORDER__.indexOf(station) + 1 || station;
  const match = known.find((k) => k.id === nameId);
  return { id, number, name: sentNames[id] || `Channel ${number}`, color: "#4a4f5c", ...(match && look(match)) };
}

/** Gives the channels, sorted by number, the same numbers in another order; or their first ones back. */
export function arrange(list: Channel[], order?: Channel[]): void {
  const numbers: Record<string, number> = {};
  order?.forEach((c, i) => (numbers[sentOn[c.id]!] = list[i]!.number));
  save("numbers", numbers);
  list.forEach((c) => Object.assign(c, withName(c.id, load("names", {})[c.id] || firstName(c.id))));
  list.sort((a, b) => a.number - b.number);
}

/** What a renamed channel was called before. */
export function original({ id }: Channel): Channel | undefined {
  return load("names", {})[id] ? withName(id, firstName(id)) : undefined;
}

/** Without a name, the channel gets its original one back. */
export function rename(channel: Channel, name?: Channel): void {
  const names = { ...load("names", {}) };
  const style = look(name || original(channel) || channel);
  if (name) names[channel.id] = name.id;
  else delete names[channel.id];
  save("names", names);
  Object.assign(channel, style);
}

/** Everything that comes with a name. */
export function look({ name, logo, color, card, about }: Channel): Partial<Channel> {
  return { name, logo, color, card, about };
}
