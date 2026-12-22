import type { Key } from "../platform/types";

/** A screen that is part of Halo but opens from a tile, like an app. */
export interface Inside {
  /** The tile it opens from. */
  readonly appId: string;
  isOpen(): boolean;
  /** Also brings the picture back after another app was in front. */
  open(): Promise<void>;
  onKey(key: Key): void;
}
