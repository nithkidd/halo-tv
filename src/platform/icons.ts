import library from "./app-icons.json" with { type: "json" };
import type { AppInfo } from "./types";

type Art = Pick<AppInfo, "svg" | "wide" | "colors">;

/** Filled in by scripts/build.mjs from src/icons/ and icons-local/. */
declare const __ART__: Record<string, Art>;

/**
 * The tvOS icon for an installed app, or nothing if we have none. Samsung's app id
 * is tried first: names vary, e.g. "Spotify - Music and Podcasts".
 */
export function tvosArt(id: string, name: string): Art | undefined {
  const icon = iconName(id, name);
  return icon && Object.prototype.hasOwnProperty.call(__ART__, icon) ? __ART__[icon] : undefined;
}

export function iconName(id: string, name: string): string | undefined {
  const short = simplify(name.split(/\s[-\u2013|]\s|:|\(/)[0] || "");
  const entry = library.find((a) => a.ids.indexOf(id) >= 0) || library.find((a) => a.names.some((n) => simplify(n) === short));
  return entry && entry.icon;
}

function simplify(name: string): string {
  return name.toLowerCase().replace("+", "plus").replace(/[^a-z0-9]/g, "");
}
