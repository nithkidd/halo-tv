import { load, save } from "../engine/store";
import { homeApps } from "./apps";
import { tvosArt } from "./icons";
import { listenForKeys } from "./keys";
import { tizenTuner, type TunerApi } from "./tizen-tuner";
import type { AppInfo, Platform } from "./types";

interface TizenApp {
  id: string;
  name: string;
  iconPath: string;
  show: boolean;
}

export interface TizenApi extends TunerApi {
  application: {
    getAppsInfo(ok: (apps: TizenApp[]) => void, fail: (e: Error) => void): void;
    getCurrentApplication(): { appInfo: { id: string } };
    launch(id: string, ok: () => void, fail: (e: Error) => void): void;
  };
  tvinputdevice: {
    registerKeyBatch(names: string[], ok: () => void, fail: (e: Error) => void): void;
  };
}

// Samsung's TV viewer, which it may not list among the apps.
const LIVE_TV = "org.tizen.tv-viewer";
const liveTv: AppInfo = { id: LIVE_TV, name: "Live TV", colors: colorsFor(LIVE_TV), ...tvosArt(LIVE_TV, "Live TV") };

export function tizenPlatform(tizen: TizenApi): Platform {
  return {
    name: "tizen",
    apps(show) {
      // The TV takes about seven seconds to list its apps, so start with the last list.
      const saved = load("apps", []);
      const present = (list: TizenApp[]) => show([liveTv].concat(list.map(toAppInfo)));
      present(saved);
      const self = tizen.application.getCurrentApplication().appInfo.id;
      tizen.application.getAppsInfo(
        (list) => {
          // Copied by hand: Tizen's own objects keep their values on the prototype.
          const plain = list.map(({ id, name, iconPath, show }) => ({ id, name, iconPath, show }));
          const apps = homeApps(plain, self);
          if (JSON.stringify(apps) === JSON.stringify(saved)) return;
          save("apps", apps);
          present(apps);
        },
        (e) => console.error("The TV did not list its apps", e),
      );
    },
    launch: (id) => new Promise((resolve, reject) => tizen.application.launch(id, resolve, reject)),
    onKey(handler) {
      // The TV keeps these to itself unless asked.
      const keys = ["ChannelUp", "ChannelDown", "ChannelList", "Guide", "Info"].concat("0123456789".split(""));
      tizen.tvinputdevice.registerKeyBatch(keys, () => {}, (e) => console.warn("Some buttons are not available", e));
      listenForKeys(handler);
    },
    tuner: tizenTuner(tizen, LIVE_TV),
    onResume(handler) {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) handler();
      });
    },
  };
}

function toAppInfo(a: TizenApp): AppInfo {
  const icon = a.iconPath ? "file://" + a.iconPath.replace(/^file:\/\//, "") : undefined;
  return { id: a.id, name: a.name, icon, colors: colorsFor(a.id), ...tvosArt(a.id, a.name) };
}

/** A stable tile background for an app whose artwork we know nothing about. */
function colorsFor(id: string): [string, string] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return [`hsl(${h}, 48%, 46%)`, `hsl(${(h + 24) % 360}, 52%, 28%)`];
}
