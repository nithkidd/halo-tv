import { el } from "../ui/dom";
import type { Input, Inputs } from "./types";

interface Source {
  type: string;
  number: number;
}
type Fail = (e: Error) => void;

export interface SourceApi {
  systeminfo: {
    getPropertyValue(name: "VIDEOSOURCE", ok: (v: { connected: Source[]; disconnected: Source[] }) => void, fail: Fail): void;
  };
  tvwindow: {
    show(ok: () => void, fail: Fail, rect: string[], type: "MAIN", z: "BEHIND"): void;
    hide(ok: () => void, fail: Fail, type: "MAIN"): void;
    getSource(type: "MAIN"): Source;
    setSource(source: Source, ok: () => void, fail: Fail, type: "MAIN"): void;
  };
}

export const FULL = ["0px", "0px", "1920px", "1080px"];

const setSource = (tv: SourceApi, source: Source) =>
  new Promise<void>((resolve, reject) => tv.tvwindow.setSource(source, () => resolve(), reject, "MAIN"));

/** After HDMI the TV must be told to go back to the aerial before it can tune. */
export async function useAerial(tv: SourceApi): Promise<void> {
  if (tv.tvwindow.getSource("MAIN").type !== "TV") await setSource(tv, { type: "TV", number: 1 });
}

/** The HDMI sockets. Like live TV, their picture lies behind the page. */
export function tizenInputs(tv: SourceApi, appId: string): Inputs {
  return {
    appId,
    picture: el("tv-picture"),
    list: () =>
      new Promise((resolve, reject) => {
        const inputs = (sources: Source[], connected: boolean): Input[] =>
          sources.filter((s) => s.type === "HDMI").map((s) => ({ number: s.number, connected }));
        tv.systeminfo.getPropertyValue(
          "VIDEOSOURCE",
          (v) => resolve(inputs(v.connected, true).concat(inputs(v.disconnected, false)).sort((a, b) => a.number - b.number)),
          reject,
        );
      }),
    async show(number) {
      await new Promise<void>((resolve, reject) => tv.tvwindow.show(() => resolve(), reject, FULL, "MAIN", "BEHIND"));
      await setSource(tv, { type: "HDMI", number });
    },
    stop() {
      tv.tvwindow.hide(() => {}, (e) => console.warn("Picture did not close", e), "MAIN");
    },
  };
}
