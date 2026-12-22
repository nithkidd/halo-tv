import assert from "node:assert/strict";
import { test } from "node:test";
import { iconName } from "../src/platform/icons.ts";

test("finds an app by Samsung id whatever it is called", () => {
  assert.equal(iconName("3201606009684", "Spotify - Music and Podcasts"), "spotify");
  assert.equal(iconName("111299001912", "anything"), "youtube");
});

test("falls back to the name, ignoring taglines", () => {
  assert.equal(iconName("unknown", "Spotify - Music and Podcasts"), "spotify");
  assert.equal(iconName("unknown", "Disney+"), "disneyplus");
  assert.equal(iconName("unknown", "Plex: Movies"), "plex");
});

test("does not mistake one app for another", () => {
  assert.equal(iconName("org.tizen.tv-viewer", "Live TV"), "livetv");
  assert.equal(iconName("3201807016597", "Apple TV"), "tv");
  assert.equal(iconName("unknown", "YouTube Kids"), "youtubekids");
  assert.equal(iconName("unknown", "YouTube TV"), undefined);
  assert.equal(iconName("unknown", "Cinemax"), undefined);
});
