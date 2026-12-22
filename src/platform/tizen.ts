import { load, save } from "../engine/store";
import { homeApps } from "./apps";
import { tvosArt } from "./icons";
import { listenForKeys } from "./keys";
import { tizenInputs } from "./tizen-inputs";
import { tizenTuner, type TunerApi } from "./tizen-tuner";
import { tizenVolume, type AudioApi } from "./tizen-volume";
import type { AppInfo, Platform } from "./types";

interface TizenApp {
  id: string;
  name: string;
  iconPath: string;
  show: boolean;
}

export interface TizenApi extends TunerApi, AudioApi {
  application: {
    getAppsInfo(ok: (apps: TizenApp[]) => void, fail: (e: Error) => void): void;
    getCurrentApplication(): { appInfo: { id: string; version?: string } };
    launch(id: string, ok: () => void, fail: (e: Error) => void): void;
    launchAppControl(request: object, id: string, ok: () => void, fail: (e: Error) => void): void;
  };
  systeminfo: TunerApi["systeminfo"] & {
    getPropertyValue(name: "BUILD", ok: (build: { model?: string; buildVersion?: string }) => void, fail: (e: Error) => void): void;
  };
  ApplicationControl: new (operation: string, uri: null, mime: null, category: null, data: object[]) => object;
  ApplicationControlData: new (key: string, value: string[]) => object;
}

// Samsung's TV viewer, which it may not list among the apps.
const LIVE_TV = "org.tizen.tv-viewer";
const WATCHER = "HaloWatch1.Service"; // in watcher/, a separate app that need not be there
const SETTINGS = "com.samsung.tv.coba.setting";
const MENU = "org.tizen.menu"; // the same settings, laid over Halo
const INPUTS = "halo.inputs"; // our own screen
const IDLE_MS = 30_000;
const liveTv: AppInfo = { id: LIVE_TV, name: "Live TV", colors: colorsFor(LIVE_TV), ...tvosArt(LIVE_TV, "Live TV") };
const inputs: AppInfo = { id: INPUTS, name: "Inputs", colors: colorsFor(INPUTS), ...tvosArt(INPUTS, "Inputs") };

export function tizenPlatform(tizen: TizenApi): Platform {
  /** Keeps the watcher informed; this also starts it, which the TV does not do by itself. */
  const tellWatcher = (key: "apps" | "opened" | "hidden" | "sleep", value: string[]) => {
    try {
      const data = [new tizen.ApplicationControlData(key, value)];
      const request = new tizen.ApplicationControl("http://tizen.org/appcontrol/operation/service", null, null, null, data);
      tizen.application.launchAppControl(request, WATCHER, () => {}, () => {});
    } catch (e) {
      console.warn("The watcher was not told", e); // Halo works without it
    }
  };
  let ids: string[] = [];
  const tellApps = () => void (ids.length && tellWatcher("apps", ids));
  // The watcher may have been restarted while Halo was away, so it gets the apps again.
  document.addEventListener("visibilitychange", () => (document.hidden ? tellWatcher("hidden", ["yes"]) : tellApps()));
  return {
    name: "tizen",
    apps(show) {
      // The TV works for about seven seconds to list its apps. So start with the last list,
      // and only ask again once nobody has touched the remote for a while.
      const saved = load("apps", []);
      const present = (list: TizenApp[]) => {
        show([liveTv].concat(list.map(toAppInfo), inputs));
        ids = list.map((a) => a.id);
        tellApps();
      };
      present(saved);
      const self = tizen.application.getCurrentApplication().appInfo.id;
      const ask = () =>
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
      if (saved.length) whenIdle(ask);
      else ask();
    },
    launch(id) {
      tellWatcher("opened", [id]);
      return new Promise((resolve, reject) => tizen.application.launch(id, resolve, reject));
    },
    onKey(handler) {
      // The TV keeps these to itself unless asked.
      const keys = ["ChannelUp", "ChannelDown", "ChannelList", "Guide", "Info", "Menu", "MediaPlayPause"].concat("0123456789".split(""));
      tizen.tvinputdevice.registerKeyBatch(keys, () => {}, (e) => console.warn("Some buttons are not available", e));
      listenForKeys(handler);
    },
    tuner: tizenTuner(tizen, LIVE_TV),
    volume: tizenVolume(tizen),
    settingsId: SETTINGS,
    sleepAt: (at) => tellWatcher("sleep", [String(at)]),
    system: {
      settings: () => new Promise((resolve, reject) => tizen.application.launch(MENU, resolve, reject)),
      async network() {
        const { networkType } = await property<{ networkType: string }>(tizen, "NETWORK");
        if (networkType === "NONE") return undefined;
        if (networkType !== "WIFI") return { name: "Ethernet", wireless: false, signal: 1 };
        const { ssid, signalStrength } = await property<{ ssid: string; signalStrength: number }>(tizen, "WIFI_NETWORK");
        return { name: ssid, wireless: true, signal: signalStrength };
      },
    },
    about: () =>
      new Promise((resolve) => {
        const rows: [string, string][] = [["Halo", tizen.application.getCurrentApplication().appInfo.version || ""]];
        const system = /Tizen (\d+\.\d+)/.exec(navigator.userAgent);
        const done = (model = "", software = "") => {
          rows.push(["TV", model], ["Software", software], ["Tizen", system ? system[1]! : ""]);
          resolve(rows.filter((r) => r[1]));
        };
        try {
          tizen.systeminfo.getPropertyValue("BUILD", (b) => done(b.model, b.buildVersion), () => done());
        } catch {
          done();
        }
      }),
    inputs: tizenInputs(tizen, INPUTS, () => tellWatcher("opened", [INPUTS])),
    onResume(handler) {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) handler();
      });
    },
  };
}

function property<T>(tizen: TizenApi, name: "NETWORK" | "WIFI_NETWORK"): Promise<T> {
  const ask = tizen.systeminfo.getPropertyValue as unknown as (name: string, ok: (value: T) => void, fail: (e: Error) => void) => void;
  return new Promise((resolve, reject) => ask.call(tizen.systeminfo, name, resolve, reject));
}

/** Runs `job` once, after Halo has been on screen without a key press for IDLE_MS. */
function whenIdle(job: () => void): void {
  let timer = 0;
  const restart = () => {
    clearTimeout(timer);
    if (!document.hidden) timer = window.setTimeout(run, IDLE_MS);
  };
  const run = () => {
    removeEventListener("keydown", restart);
    document.removeEventListener("visibilitychange", restart);
    job();
  };
  addEventListener("keydown", restart);
  document.addEventListener("visibilitychange", restart);
  restart();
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
