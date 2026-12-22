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
    getVideoResolution(type: "MAIN"): object;
    setSource(source: Source, ok: () => void, fail: Fail, type: "MAIN"): void;
  };
}

const PICTURE_MS = 3000; // a device that sends nothing gets no more than this
const LOOK_MS = 150;

export const FULL = ["0px", "0px", "1920px", "1080px"];

const sources = (tv: SourceApi) =>
  new Promise<{ connected: Source[]; disconnected: Source[] }>((resolve, reject) =>
    tv.systeminfo.getPropertyValue("VIDEOSOURCE", resolve, reject),
  );

/** The TV only takes its own objects here; a copy with the same type and number is refused. */
async function setSource(tv: SourceApi, type: string, number?: number): Promise<void> {
  const { connected, disconnected } = await sources(tv);
  const all = Array.from(connected).concat(Array.from(disconnected));
  const source = all.find((s) => s.type === type && (number === undefined || s.number === number));
  if (!source) throw new Error(`The TV has no ${type} ${number || ""}`);
  await new Promise<void>((resolve, reject) => tv.tvwindow.setSource(source, () => resolve(), reject, "MAIN"));
}

/** Switching is done well before the picture arrives; until then the TV knows no size for it. */
async function pictureArrived(tv: SourceApi): Promise<void> {
  for (let waited = 0; waited < PICTURE_MS; waited += LOOK_MS) {
    try {
      tv.tvwindow.getVideoResolution("MAIN");
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
    }
  }
}

/** After HDMI the TV must be told to go back to the aerial before it can tune. */
export async function useAerial(tv: SourceApi): Promise<void> {
  if (tv.tvwindow.getSource("MAIN").type !== "TV") await setSource(tv, "TV");
}

/**
 * The HDMI sockets. Their picture lies behind the page like live TV, but only for a second:
 * then this TV puts its own HDMI screen in front. `leaving` is called before that, so that
 * the watcher does not bring Halo back and start a tug-of-war.
 */
export function tizenInputs(tv: SourceApi, appId: string, leaving: () => void): Inputs {
  return {
    appId,
    picture: el("tv-picture"),
    async list() {
      const all = await sources(tv);
      const inputs = (from: Source[], connected: boolean): Input[] =>
        from.filter((s) => s.type === "HDMI").map((s) => ({ number: s.number, connected }));
      return inputs(all.connected, true).concat(inputs(all.disconnected, false)).sort((a, b) => a.number - b.number);
    },
    async show(number) {
      leaving();
      await new Promise<void>((resolve, reject) => tv.tvwindow.show(() => resolve(), reject, FULL, "MAIN", "BEHIND"));
      const now = tv.tvwindow.getSource("MAIN");
      if (now.type === "HDMI" && now.number === number) return; // switching again would blank the screen
      await setSource(tv, "HDMI", number);
      await pictureArrived(tv);
    },
    stop() {
      tv.tvwindow.hide(() => {}, (e) => console.warn("Picture did not close", e), "MAIN");
    },
  };
}
