import ball from "@phosphor-icons/core/fill/soccer-ball-fill.svg";
import barbell from "@phosphor-icons/core/fill/barbell-fill.svg";
import broadcast from "@phosphor-icons/core/fill/broadcast-fill.svg";
import film from "@phosphor-icons/core/fill/film-slate-fill.svg";
import game from "@phosphor-icons/core/fill/game-controller-fill.svg";
import gear from "@phosphor-icons/core/fill/gear-six-fill.svg";
import globe from "@phosphor-icons/core/fill/globe-fill.svg";
import image from "@phosphor-icons/core/fill/image-fill.svg";
import mic from "@phosphor-icons/core/fill/microphone-stage-fill.svg";
import monitor from "@phosphor-icons/core/fill/monitor-play-fill.svg";
import music from "@phosphor-icons/core/fill/music-notes-fill.svg";
import news from "@phosphor-icons/core/fill/newspaper-fill.svg";
import play from "@phosphor-icons/core/fill/play-fill.svg";
import plugs from "@phosphor-icons/core/fill/plugs-fill.svg";
import popcorn from "@phosphor-icons/core/fill/popcorn-fill.svg";
import store from "@phosphor-icons/core/fill/storefront-fill.svg";
import tv from "@phosphor-icons/core/fill/television-fill.svg";
import weather from "@phosphor-icons/core/fill/cloud-sun-fill.svg";
import { listenForKeys } from "./keys";
import type { AppInfo, Platform } from "./types";

const app = (name: string, svg: string, from: string, to: string): AppInfo => ({
  id: "preview." + name.toLowerCase().replace(/\W/g, ""),
  name,
  svg,
  colors: [from, to],
});

// Stand-ins for the preview. On the TV the real app list and icons are used.
const apps: AppInfo[] = [
  app("Live TV", tv, "#2f9bff", "#0b4fd0"),
  app("Movies", film, "#5b5f73", "#23252f"),
  app("Videos", play, "#ff5a4d", "#c3122f"),
  app("Music", music, "#ff6a8b", "#e0264f"),
  app("Photos", image, "#ffb347", "#ee6a2c"),
  app("Settings", gear, "#9aa1ad", "#5b616d"),
  app("Cinema", popcorn, "#f04438", "#8d1420"),
  app("Series", monitor, "#3a3f8f", "#171a45"),
  app("Browser", globe, "#35b8e8", "#1767c9"),
  app("Games", game, "#7ed957", "#1f9d55"),
  app("Weather", weather, "#58b7f6", "#2a6fd6"),
  app("Radio", broadcast, "#ff9f43", "#d9480f"),
  app("News", news, "#e5484d", "#7f1d1d"),
  app("Sport", ball, "#23c18b", "#0b6b55"),
  app("Fitness", barbell, "#3b3f46", "#121417"),
  app("Karaoke", mic, "#c77dff", "#6a21c9"),
  app("Store", store, "#4aa8ff", "#3757e8"),
  app("Inputs", plugs, "#6b7a90", "#323c4d"),
];

export const mockPlatform: Platform = {
  name: "mock",
  apps: () => Promise.resolve(apps),
  launch: () => Promise.resolve(),
  onKey: listenForKeys,
  onResume() {}, // nothing ever covers the preview; Back closes the fake app
};
