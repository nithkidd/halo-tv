import assert from "node:assert/strict";
import { test } from "node:test";
import { elapsed, fillGaps, pick, programmeAt, stepChannel, toggled } from "../src/engine/channels.ts";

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

test("guide has no holes", () => {
  const show = { title: "News", start: 1.5 * H, end: 2 * H };
  const filled = fillGaps([show], 0.5 * H, 4 * H);
  assert.equal(filled[0]!.start, 0.5 * H);
  assert.equal(filled[filled.length - 1]!.end, 4 * H);
  filled.slice(1).forEach((p, i) => assert.equal(p.start, filled[i]!.end));
  assert.equal(programmeAt(filled, 1.6 * H), show);
  assert.equal(programmeAt(filled, 3 * H)!.title, "");
});

test("guide keeps a programme that began earlier", () => {
  const show = { title: "Film", start: 0, end: 2 * H };
  assert.deepEqual(fillGaps([show], H, 2 * H), [show]);
});

test("progress stays between nothing and all", () => {
  const show = { title: "News", start: 10, end: 20 };
  assert.deepEqual([0, 15, 30].map((t) => elapsed(show, t)), [0, 0.5, 1]);
});
