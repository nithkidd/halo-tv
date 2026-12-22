import assert from "node:assert/strict";
import { test } from "node:test";
import { homeApps } from "../src/platform/apps.ts";

const app = (id: string, name: string, show = true) => ({ id, name, show });
const names = (list: ReturnType<typeof app>[]) => homeApps(list, "HaloTvHome.Halo").map((a) => a.name);

test("Home shows apps, not parts of the system", () => {
  const list = [
    app("org.tizen.factory", "factory"),
    app("com.samsung.tv.adplayer", "AdPlayer"),
    app("rJeHak5zRg.SpotifyService", "SpotifyRecomendationsService", false),
    app("HaloTvHome.Halo", "Halo"),
    app("HaloProbe1.Probe", "Halo Probe"),
    app("2022ePop02.SmartTV", "2022.SmartTV.Kant"),
    app("IkWsFHtOY9.Stremio", "Stremio"),
    app("3201901017640", "Disney+"),
  ];
  assert.deepEqual(names(list), ["Disney+", "Stremio"]);
});

test("known apps come first, under their usual names", () => {
  const list = [
    app("IkWsFHtOY9.Stremio", "Stremio"),
    app("com.samsung.tv.coba.setting", "Setting"),
    app("rJeHak5zRg.Spotify", "Spotify - Music and Podcasts"),
    app("org.tizen.netflix-app", "Netflix"),
    app("9Ur5IzDKqV.TizenYouTube", "YouTube"),
  ];
  assert.deepEqual(names(list), ["YouTube", "Netflix", "Spotify", "Settings", "Stremio"]);
});
