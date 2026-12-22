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
  sentNames[id] = sent;
  return withName(id, number, load("names", {})[id] || __MY_CHANNELS__[number]);
}
const sentNames: Record<string, string> = {};

function withName(id: string, number: number, nameId?: string): Channel {
  const match = known.find((k) => k.id === nameId);
  return { id, number, name: sentNames[id] || `Channel ${number}`, color: "#4a4f5c", ...(match && look(match)) };
}

/** What a renamed channel was called before. */
export function original({ id, number }: Channel): Channel | undefined {
  return load("names", {})[id] ? withName(id, number, __MY_CHANNELS__[number]) : undefined;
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
