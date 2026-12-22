import type { Channel, Programme } from "../platform/types";

/** The next channel up or down, wrapping round at the ends. */
export function stepChannel(channels: Channel[], current: Channel, step: 1 | -1): Channel {
  const i = channels.findIndex((c) => c.id === current.id);
  return channels[(i + step + channels.length) % channels.length] || current;
}

/** Channels for a list of ids, in that order. Ones that are gone drop out. */
export function pick(channels: Channel[], ids: string[]): Channel[] {
  return ids.map((id) => channels.find((c) => c.id === id)).filter((c): c is Channel => !!c);
}

export function toggled(ids: string[], id: string): string[] {
  return ids.indexOf(id) >= 0 ? ids.filter((i) => i !== id) : ids.concat(id);
}

export function programmeAt(programmes: Programme[], time: number): Programme | undefined {
  return programmes.find((p) => p.start <= time && time < p.end);
}

/** How much of a programme is over, 0 to 1. */
export function elapsed(p: Programme, now: number): number {
  return Math.min(1, Math.max(0, (now - p.start) / (p.end - p.start)));
}
