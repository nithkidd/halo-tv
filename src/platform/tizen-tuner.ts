import { el } from "../ui/dom";
import { arrange, known, named, original, rename } from "./names";
import { FULL, useAerial, type SourceApi } from "./tizen-inputs";
import type { Channel, Tuner } from "./types";

interface TizenChannel {
  major: number;
  minor: number;
  channelName: string;
  /** Physical channel: where on the cable the station is, whatever number the TV gave it. */
  ptc?: number;
}
type Fail = (e: Error) => void;

export interface TunerApi extends SourceApi {
  tvchannel: {
    getChannelList(ok: (list: TizenChannel[]) => void, fail: Fail, mode: "ALL", start: number, count: number): void;
    getCurrentChannel(type: "MAIN"): TizenChannel;
    tune(option: { major: number; minor: number }, on: { onsuccess(): void; onnosignal(): void }, fail: Fail, type: "MAIN"): void;
  };
}

const MOST = 1000; // channels

const idOf = (c: TizenChannel) => `${c.major}-${c.minor}`;

/** The TV's own tuner. Its picture lies behind the page, which must be see-through there. */
export function tizenTuner(tv: TunerApi, appId: string): Tuner {
  const showPicture = () =>
    new Promise<void>((resolve, reject) => tv.tvwindow.show(() => resolve(), reject, FULL, "MAIN", "BEHIND"));

  let channels: Channel[] = [];

  return {
    appId,
    picture: el("tv-picture"),
    channels: () =>
      new Promise((resolve, reject) => {
        if (channels.length) return resolve(channels);
        const done = (list: TizenChannel[]) =>
          resolve(channels = named(list.map((c) => ({ id: idOf(c), major: c.major, ptc: c.ptc, sent: c.channelName }))).sort((a, b) => a.number - b.number));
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
      await useAerial(tv); // first: showing HDMI for even a moment makes the TV jump to that device
      await showPicture();
      const [major, minor] = id.split("-").map(Number) as [number, number];
      // Only the numbers: given the whole channel object, this TV finds nothing.
      await new Promise<void>((resolve, reject) =>
        tv.tvchannel.tune({ major, minor }, { onsuccess: resolve, onnosignal: () => reject(new Error("No signal")) }, reject, "MAIN"),
      );
    },
    stop() {
      tv.tvwindow.hide(() => {}, (e) => console.warn("Picture did not close", e), "MAIN");
    },
    names: known,
    rename,
    original,
    arrange: (order) => arrange(channels, order),
  };
}
