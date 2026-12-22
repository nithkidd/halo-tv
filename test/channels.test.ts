import assert from "node:assert/strict";
import { test } from "node:test";
import { elapsed, pick, programmeAt, stepChannel, toggled } from "../src/engine/channels.ts";

const channels = ["a", "b", "c"].map((id, i) => ({ id, name: id, number: i + 1, color: "#000" }));
const [a, b, c] = channels as [(typeof channels)[0], (typeof channels)[0], (typeof channels)[0]];
const H = 3_600_000;

test("CH up and down wrap round", () => {
  assert.equal(stepChannel(channels, a, 1), b);
  assert.equal(stepChannel(channels, c, 1), a);
  assert.equal(stepChannel(channels, a, -1), c);
});

test("favourites keep their order and drop channels that are gone", () => {
  assert.deepEqual(pick(channels, ["c", "gone", "a"]), [c, a]);
  assert.deepEqual(toggled(["a"], "b"), ["a", "b"]);
  assert.deepEqual(toggled(["a", "b"], "a"), ["b"]);
});

test("knows what is on, also when the station says nothing", () => {
  const show = { title: "News", start: 1 * H, end: 2 * H };
  assert.equal(programmeAt([show], 1.5 * H), show);
  assert.equal(programmeAt([show], 2 * H), undefined);
  assert.equal(programmeAt([], H), undefined);
});

test("progress stays between nothing and all", () => {
  const show = { title: "News", start: 10, end: 20 };
  assert.deepEqual([0, 15, 30].map((t) => elapsed(show, t)), [0, 0.5, 1]);
});
