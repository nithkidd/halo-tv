import { load, save } from "../engine/store";
import list from "./channels.json";
import type { Channel } from "./types";

/** Filled in by scripts/build.mjs from icons-local/channels/ and icons-local/my-channels.json. */
declare const __LOGOS__: Record<string, string>;
declare const __MY_CHANNELS__: Record<string, string>;

/** Channels Halo knows by name. They have no number until one is given that name. */
export const known: Channel[] = list.map((c) => ({ id: c.id, name: c.name, color: c.color, card: c.card, about: c.about, number: 0, logo: __LOGOS__[c.id] }));

/** Analogue stations send no name, so it comes from the owner, or is just the number. */
export function named(id: string, number: number, sent = ""): Channel {
  const nameId = load("names", {})[id] || __MY_CHANNELS__[number];
  const match = known.find((k) => k.id === nameId);
  return { id, number, name: sent || `Channel ${number}`, color: "#4a4f5c", ...(match && look(match)) };
}

export function rename(channel: Channel, name: Channel): void {
  save("names", { ...load("names", {}), [channel.id]: name.id });
  Object.assign(channel, look(name));
}

/** Everything that comes with a name. */
export function look({ name, logo, color, card, about }: Channel): Partial<Channel> {
  return { name, logo, color, card, about };
}
