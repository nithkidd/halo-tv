import type { Volume } from "./types";

export interface AudioApi {
  tvinputdevice: {
    registerKeyBatch(names: string[], ok: () => void, fail: (e: Error) => void): void;
    unregisterKeyBatch(names: string[], ok: () => void, fail: (e: Error) => void): void;
  };
  tvaudiocontrol: {
    getVolume(): number;
    setVolume(level: number): void;
    isMute(): boolean;
    setMute(on: boolean): void;
    setVolumeChangeListener(on: () => void): void;
  };
}

const BUTTONS = ["VolumeUp", "VolumeDown", "VolumeMute"];

/** Also takes over the volume buttons, but only as long as the TV does what we ask. */
export function tizenVolume(tv: AudioApi): Volume {
  const audio = () => tv.tvaudiocontrol;
  const ignore = () => {};
  /** With a sound bar, for example, the TV may refuse; Samsung's own volume then works again. */
  const attempt = (work: () => void) => {
    try {
      work();
    } catch (e) {
      console.warn("The TV did not change the volume", e);
      tv.tvinputdevice.unregisterKeyBatch(BUTTONS, ignore, ignore);
    }
  };
  attempt(() => {
    audio().getVolume(); // throws if we may not
    tv.tvinputdevice.registerKeyBatch(BUTTONS, ignore, ignore);
  });
  return {
    get() {
      try {
        return { level: audio().getVolume(), muted: audio().isMute() };
      } catch {
        return { level: 0, muted: false };
      }
    },
    set: (level) => attempt(() => audio().setVolume(level)),
    mute: (on) => attempt(() => audio().setMute(on)),
    onChange: (handler) => attempt(() => audio().setVolumeChangeListener(handler)),
  };
}
