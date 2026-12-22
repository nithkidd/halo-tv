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
export type Key = "up" | "down" | "left" | "right" | "ok" | "hold" | "back";
