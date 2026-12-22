import barbell from "@phosphor-icons/core/fill/barbell-fill.svg";
import broadcast from "@phosphor-icons/core/fill/broadcast-fill.svg";
import filmSlate from "@phosphor-icons/core/fill/film-slate-fill.svg";
import gearSix from "@phosphor-icons/core/fill/gear-six-fill.svg";
import image from "@phosphor-icons/core/fill/image-fill.svg";
import joystick from "@phosphor-icons/core/fill/joystick-fill.svg";
import laptop from "@phosphor-icons/core/fill/laptop-fill.svg";
import magnifyingGlass from "@phosphor-icons/core/fill/magnifying-glass-fill.svg";
import microphoneStage from "@phosphor-icons/core/fill/microphone-stage-fill.svg";
import monitorPlay from "@phosphor-icons/core/fill/monitor-play-fill.svg";
import musicNotes from "@phosphor-icons/core/fill/music-notes-fill.svg";
import play from "@phosphor-icons/core/fill/play-fill.svg";
import sparkle from "@phosphor-icons/core/fill/sparkle-fill.svg";
import storefront from "@phosphor-icons/core/fill/storefront-fill.svg";
import monitor from "@phosphor-icons/core/fill/monitor-fill.svg";
import videoCamera from "@phosphor-icons/core/fill/video-camera-fill.svg";
import waveform from "@phosphor-icons/core/fill/waveform-fill.svg";
import youtubeLogo from "@phosphor-icons/core/fill/youtube-logo-fill.svg";
import { tvosIcon } from "./icons";
import { listenForKeys } from "./keys";
import type { AppInfo, Platform } from "./types";

function app(name: string, svg: string, from: string, to: string): AppInfo {
  const tvos = tvosIcon(name);
  return {
    id: "preview." + name.toLowerCase().replace(/\W/g, ""),
    name,
    svg,
    wide: tvos?.url,
    colors: tvos ? [tvos.accent, tvos.accent] : [from, to],
  };
}

// Stand-ins for the preview. On the TV the real app list is used.
const apps: AppInfo[] = [
  app("Apple TV", monitorPlay, "#3a3a3c", "#141414"),
  app("Live TV", monitor, "#2f9bff", "#0b4fd0"),
  app("YouTube", youtubeLogo, "#ff5a4d", "#c3122f"),
  app("Netflix", filmSlate, "#5b5f73", "#23252f"),
  app("Music", musicNotes, "#ff6a8b", "#e0264f"),
  app("Photos", image, "#ffb347", "#ee6a2c"),
  app("Disney+", sparkle, "#1c6f86", "#0a2540"),
  app("Prime Video", play, "#35b8e8", "#1767c9"),
  app("Spotify", waveform, "#23c18b", "#0b6b55"),
  app("App Store", storefront, "#4aa8ff", "#3757e8"),
  app("Search", magnifyingGlass, "#9aa1ad", "#5b616d"),
  app("Settings", gearSix, "#9aa1ad", "#5b616d"),
  app("Arcade", joystick, "#ff5a4d", "#e0121f"),
  app("Podcasts", broadcast, "#b14fd6", "#7a2bb0"),
  app("Fitness", barbell, "#3b3f46", "#121417"),
  app("Sing", microphoneStage, "#3a3a3c", "#141414"),
  app("FaceTime", videoCamera, "#5df077", "#24bf43"),
  app("Computers", laptop, "#ffa02e", "#ff6a35"),
];

export const mockPlatform: Platform = {
  name: "mock",
  apps: () => Promise.resolve(apps),
  launch: () => Promise.resolve(),
  onKey: listenForKeys,
  onResume() {}, // nothing ever covers the preview; Back closes the fake app
};
