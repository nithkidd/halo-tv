import { mockPlatform } from "./mock";
import { tizenPlatform, type TizenApi } from "./tizen";
import type { Platform } from "./types";

const { tizen } = window as { tizen?: TizenApi };

export const platform: Platform = tizen ? tizenPlatform(tizen) : mockPlatform;
