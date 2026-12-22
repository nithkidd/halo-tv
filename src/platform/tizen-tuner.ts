import { el } from "../ui/dom";
import { known, named, rename } from "./names";
import type { Tuner } from "./types";

interface TizenChannel {
  major: number;
  minor: number;
  channelName: string;
}
type Fail = (e: Error) => void;

export interface TunerApi {
  tvwindow: {
    show(ok: () => void, fail: Fail, rect: string[], type: "MAIN", z: "BEHIND"): void;
    hide(ok: () => void, fail: Fail, type: "MAIN"): void;
  };
  tvchannel: {
    getChannelList(ok: (list: TizenChannel[]) => void, fail: Fail, mode: "ALL", start: number, count: number): void;
    getCurrentChannel(type: "MAIN"): TizenChannel;
    tune(option: { major: number; minor: number }, on: { onsuccess(): void; onnosignal(): void }, fail: Fail, type: "MAIN"): void;
  };
}

const FULL = ["0px", "0px", "1920px", "1080px"];
const CORNER = ["1360px", "60px", "480px", "270px"]; // same place as in live.css
const MOST = 1000; // channels

const idOf = (c: TizenChannel) => `${c.major}-${c.minor}`;

/** The TV's own tuner. Its picture lies behind the page, which must be see-through there. */
export function tizenTuner(tv: TunerApi, appId: string): Tuner {
  const place = (rect: string[]) =>
    new Promise<void>((resolve, reject) => tv.tvwindow.show(() => resolve(), reject, rect, "MAIN", "BEHIND"));

  return {
    appId,
    picture: el("tv-picture"),
    channels: () =>
      new Promise((resolve, reject) => {
        const done = (list: TizenChannel[]) =>
          resolve(list.map((c) => named(idOf(c), c.major, c.channelName)).sort((a, b) => a.number - b.number));
        tv.tvchannel.getChannelList(done, reject, "ALL", 0, MOST);
      }),
    // The cable's channels are analogue, which carry no programme information.
    programmes: () => [],
    current() {
      try {
        return idOf(tv.tvchannel.getCurrentChannel("MAIN"));
      } catch {
        return undefined; // the TV is on HDMI, for example
      }
    },
    async tune(id) {
      await place(FULL);
      const [major, minor] = id.split("-").map(Number) as [number, number];
      // Only the numbers: given the whole channel object, this TV finds nothing.
      await new Promise<void>((resolve, reject) =>
        tv.tvchannel.tune({ major, minor }, { onsuccess: resolve, onnosignal: () => reject(new Error("No signal")) }, reject, "MAIN"),
      );
    },
    shrink(small) {
      place(small ? CORNER : FULL).catch((e) => console.warn("Picture did not move", e));
    },
    stop() {
      tv.tvwindow.hide(() => {}, (e) => console.warn("Picture did not close", e), "MAIN");
    },
    names: known,
    rename,
  };
}
