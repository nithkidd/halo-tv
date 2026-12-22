/** Everything Halo needs from the machine it runs on. Screens use only this. */
export interface Platform {
  readonly name: "tizen" | "mock";
  apps(): Promise<AppInfo[]>;
  /** Resolves once the other app has been asked to open. */
  launch(id: string): Promise<void>;
  /** Called with the remote's buttons, already translated. */
  onKey(handler: (key: Key) => void): void;
  /** Called when Halo is visible again after another app was in front. */
  onResume(handler: () => void): void;
  /** Present when Halo can show live TV itself; otherwise the Live TV app is launched. */
  tuner?: Tuner;
}

/** The antenna. */
export interface Tuner {
  /** The app whose tile opens our Live TV instead. */
  readonly appId: string;
  /** Shows the picture; Live TV places and scales it. */
  readonly picture: HTMLElement;
  /** Sorted by number. */
  channels(): Promise<Channel[]>;
  /** What is on between two times (ms), in order. Empty if the station sends no guide. */
  programmes(channelId: string, from: number, to: number): Programme[];
  /** Rejects when there is no signal. */
  tune(channelId: string): Promise<void>;
  stop(): void;
}

export interface Channel {
  id: string;
  number: number;
  name: string;
  logo?: string;
  color: string;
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
  | "channel-up" | "channel-down" | "guide" | "info"
  | Digit;
export type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
