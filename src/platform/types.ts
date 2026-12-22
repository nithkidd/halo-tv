/** Everything Halo needs from the machine it runs on. Screens use only this. */
export interface Platform {
  readonly name: "tizen" | "mock";
  /** Calls `show` with the apps, and again if a better list turns up. */
  apps(show: (apps: AppInfo[]) => void): void;
  /** Resolves once the other app has been asked to open. */
  launch(id: string): Promise<void>;
  /** Called with the remote's buttons, already translated. */
  onKey(handler: (key: Key) => void): void;
  /** Called when Halo is visible again after another app was in front. */
  onResume(handler: () => void): void;
  /** Present when Halo can show live TV itself; otherwise the Live TV app is launched. */
  tuner?: Tuner;
  /** Present when Halo can show the HDMI sockets itself. */
  inputs?: Inputs;
  volume?: Volume;
  /** The TV's own settings app; its tile opens Halo's instead. */
  readonly settingsId: string;
  /** What Halo can do with the TV itself; only what was seen to work on it. */
  system?: System;
  /** What there is to say about this TV, as label and value. */
  about(): Promise<[string, string][]>;
}

export interface System {
  powerOff?(): Promise<void>;
  /** Turns the TV off after so many minutes; without them, not any more. */
  sleepIn?(minutes?: number): Promise<void>;
  network?(): Promise<{ name: string; connected: boolean }>;
  /** Samsung's own screens. `picture` is its full settings, which start with the picture mode. */
  open: Partial<Record<"picture" | "sound" | "game" | "speakers" | "network", () => Promise<void>>>;
}

export interface Volume {
  /** `level` is 0 to 100. */
  get(): { level: number; muted: boolean };
  set(level: number): void;
  mute(on: boolean): void;
  /** Called when the volume buttons on the remote are used, for example. */
  onChange(handler: () => void): void;
}

export interface Inputs {
  /** The app whose tile opens them. */
  readonly appId: string;
  /** Shows the picture. */
  readonly picture: HTMLElement;
  list(): Promise<Input[]>;
  show(number: number): Promise<void>;
  stop(): void;
}

export interface Input {
  /** As printed next to the socket. */
  number: number;
  connected: boolean;
}

/** The antenna. */
export interface Tuner {
  /** The app whose tile opens our Live TV instead. */
  readonly appId: string;
  /** Shows the picture; Live TV places and scales it. */
  readonly picture: HTMLElement;
  /** Sorted by number. Always the same list, which `rename` and `arrange` change. */
  channels(): Promise<Channel[]>;
  /** What is on between two times (ms), in order. Empty if the station does not say. */
  programmes(channelId: string, from: number, to: number): Programme[];
  /** The channel the TV itself was last on, if it says. */
  current(): string | undefined;
  /** Rejects when there is no signal. */
  tune(channelId: string): Promise<void>;
  stop(): void;
  /** Present when the station names are missing: names to choose from, and how to give one or take it back. */
  names?: Channel[];
  rename?(channel: Channel, name?: Channel): void;
  /** What a renamed channel was called before; nothing if it was not renamed. */
  original?(channel: Channel): Channel | undefined;
  /** Numbers the channels in this order, or as they were at first. */
  arrange(order?: Channel[]): void;
}

export interface Channel {
  id: string;
  number: number;
  name: string;
  logo?: string;
  color: string;
  /** Behind the logo; white unless given. */
  card?: string;
  /** What the channel shows, in a few words. */
  about?: string;
}

export interface Programme {
  title: string;
  start: number;
  end: number;
}

export interface AppInfo {
  id: string;
  name: string;
  /** URL of the app's own icon, any shape. */
  icon?: string;
  /** URL of a tvOS icon that fills the whole tile. */
  wide?: string;
  /** Drawn icon on a 5:3 canvas, as SVG markup without its background. */
  svg?: string;
  /** Two CSS colours for the tile background. */
  colors: [string, string];
}

/** "hold" is a long press on OK; "ok" fires on release of a short one. */
export type Key =
  | "up" | "down" | "left" | "right" | "ok" | "hold" | "back"
  | "volume-up" | "volume-down" | "mute"
  | "channel-up" | "channel-down" | "channels" | "info"
  | "settings" | "control"
  | Digit;
export type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
