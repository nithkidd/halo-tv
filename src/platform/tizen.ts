import { tvosIcon } from "./icons";
import { listenForKeys } from "./keys";
import type { AppInfo, Platform } from "./types";

interface TizenApp {
  id: string;
  name: string;
  iconPath: string;
  show: boolean;
}

export interface TizenApi {
  application: {
    getAppsInfo(ok: (apps: TizenApp[]) => void, fail: (e: Error) => void): void;
    getCurrentApplication(): { appInfo: { id: string } };
    launch(id: string, ok: () => void, fail: (e: Error) => void): void;
  };
}

export function tizenPlatform(tizen: TizenApi): Platform {
  return {
    name: "tizen",
    apps: () =>
      new Promise((resolve, reject) => {
        const self = tizen.application.getCurrentApplication().appInfo.id;
        tizen.application.getAppsInfo((list) => {
          resolve(list.filter((a) => a.show && a.id !== self).map(toAppInfo));
        }, reject);
      }),
    launch: (id) => new Promise((resolve, reject) => tizen.application.launch(id, resolve, reject)),
    onKey: listenForKeys,
    onResume(handler) {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) handler();
      });
    },
  };
}

function toAppInfo(a: TizenApp): AppInfo {
  const icon = a.iconPath ? "file://" + a.iconPath.replace(/^file:\/\//, "") : undefined;
  const tvos = tvosIcon(a.name);
  return {
    id: a.id,
    name: a.name,
    icon,
    wide: tvos?.url,
    colors: tvos ? [tvos.accent, tvos.accent] : colorsFor(a.id),
  };
}

/** A stable tile background for an app whose artwork we know nothing about. */
function colorsFor(id: string): [string, string] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return [`hsl(${h}, 48%, 46%)`, `hsl(${(h + 24) % 360}, 52%, 28%)`];
}
