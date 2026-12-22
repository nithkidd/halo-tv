import { load, save } from "../engine/store";
import list from "./channels.json";
import type { Channel } from "./types";

/** Filled in by scripts/build.mjs from icons-local/channels/ and icons-local/my-channels.json. */
declare const __LOGOS__: Record<string, string>;
declare const __MY_CHANNELS__: Record<string, string>;
/** The antenna's or cable's own numbers in the order to show them; from my-order.json. */
declare const __MY_ORDER__: number[];

/** Channels Halo knows by name. They have no number until one is given that name. */
export const known: Channel[] = list.map((c) => ({ id: c.id, name: c.name, color: c.color, card: c.card, about: c.about, number: 0, logo: __LOGOS__[c.id] }));

/** Analogue stations send no name, so it comes from the owner, or is just the number. */
export function named(id: string, sent = ""): Channel {
  sentNames[id] = sent;
  return withName(id, load("names", {})[id] || firstName(id));
}
const sentNames: Record<string, string> = {};

/** Ids start with the number the station is sent on. */
const sentOn = (id: string) => parseInt(id, 10);
const firstName = (id: string) => __MY_CHANNELS__[sentOn(id)];

function withName(id: string, nameId?: string): Channel {
  const number = __MY_ORDER__.indexOf(sentOn(id)) + 1 || sentOn(id);
  const match = known.find((k) => k.id === nameId);
  return { id, number, name: sentNames[id] || `Channel ${number}`, color: "#4a4f5c", ...(match && look(match)) };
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
