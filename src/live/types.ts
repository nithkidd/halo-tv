import type { Channel, Key, Programme } from "../platform/types";

/** What the Live TV overlays share. */
export interface Live {
  channels: Channel[];
  current: Channel;
  favourites: string[];
  recent: string[];
  now(channel: Channel): { now?: Programme; next?: Programme };
  tune(channel: Channel): void;
  toggleFavourite(channel: Channel): void;
  /** Names the current channel can be given; none if the stations send theirs. */
  names: Channel[];
  /** Calls the current channel this, or what it was called at first. */
  rename(name?: Channel): void;
  /** The current channel's first name, if it was renamed. */
  original(): Channel | undefined;
}

export interface Overlay {
  node: HTMLElement;
  /** Milliseconds without a key press before it goes away; 0 stays. */
  timeout: number;
  show(): void;
  /** Returns false for keys it has no use for. */
  onKey(key: Key): boolean;
}
