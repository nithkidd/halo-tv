import type { Key } from "../platform/types";

/** A screen that is part of Halo but opens from a tile, like an app. */
export interface Inside {
  /** The tile it opens from. */
  readonly appId: string;
  isOpen(): boolean;
  /** Also brings the picture back after another app was in front. `target` is a channel, for Live TV. */
  open(target?: string): Promise<void>;
  close(): void;
  onKey(key: Key): void;
}
