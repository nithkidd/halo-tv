import { tvosArt } from "./icons";
import { listenForKeys } from "./keys";
import { mockInputs, mockTuner } from "./mock-tuner";
import type { AppInfo, Platform, Volume } from "./types";

// Apps a Samsung TV could have. The TV itself reports the real list.
const names = [
  "Live TV",
  "YouTube",
  "Netflix",
  "Spotify",
  "Prime Video",
  "Settings",
  "Guide",
  "Inputs",
  "Samsung TV Plus",
  "Internet",
  "Gallery",
  "Search",
  "Apps",
  "SmartThings",
  "Screen Mirroring",
  "Disney+",
  "Apple TV",
  "Apple Music",
]

function app(name: string): AppInfo {
  const id = "preview." + name.toLowerCase().replace(/\W/g, "");
  return { id, name, colors: ["#6b7a90", "#323c4d"], ...tvosArt(id, name) };
}

// Stands for an app we have no tvOS icon for: its own square icon gets adapted.
const unknown: AppInfo = {
  id: "preview.unknown",
  name: "Any Other App",
  icon:
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#e8543f"/>' +
        '<circle cx="100" cy="100" r="58" fill="#ffd166"/><path d="M100 42a58 58 0 0 1 0 116z" fill="#1d3557"/></svg>',
    ),
  colors: ["#6b7a90", "#323c4d"],
};

const apps = names.map(app).concat(unknown);

function mockVolume(): Volume {
  const now = { level: 24, muted: false };
  return { get: () => now, set: (level) => void (now.level = level), mute: (on) => void (now.muted = on), onChange() {} };
}

export const mockPlatform: Platform = {
  name: "mock",
  apps: (show) => show(apps),
  launch: () => Promise.resolve(),
  onKey: listenForKeys,
  tuner: mockTuner("preview.livetv"),
  inputs: mockInputs("preview.inputs"),
  volume: mockVolume(),
  settingsId: "preview.settings",
  system: {
    powerOff: () => Promise.resolve(),
    sleepIn: () => Promise.resolve(),
    network: () => Promise.resolve({ name: "Home", connected: true }),
    open: { picture: () => Promise.resolve(), sound: () => Promise.resolve(), game: () => Promise.resolve(), speakers: () => Promise.resolve(), network: () => Promise.resolve() },
  },
  about: () => Promise.resolve([["Halo", "Preview"], ["TV", "Your laptop"]]),
  onResume() {}, // nothing ever covers the preview; Back closes the fake app
};
