import assert from "node:assert/strict";
import { test } from "node:test";
import { nearest } from "../src/engine/nearest.ts";

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
// As in Control Center: a square with two pills beside it, two pills below, then four circles.
const all = [box(0, 0, 207, 207), box(225, 0, 207, 95), box(225, 112, 207, 95), box(0, 224, 207, 95), box(225, 224, 207, 95)]
  .concat([0, 1, 2, 3].map((i) => box(i * 112, 336, 95, 95)));

test("moves by eye between controls of different sizes", () => {
  assert.equal(nearest(all[0]!, all, "right"), 1);
  assert.equal(nearest(all[2]!, all, "left"), 0);
  assert.equal(nearest(all[1]!, all, "down"), 2);
  assert.equal(nearest(all[0]!, all, "down"), 3);
  assert.equal(nearest(all[8]!, all, "up"), 4);
  assert.equal(nearest(all[5]!, all, "right"), 6);
});

test("stays at the edges", () => {
  assert.equal(nearest(all[0]!, all, "up"), -1);
  assert.equal(nearest(all[0]!, all, "left"), -1);
  assert.equal(nearest(all[5]!, all, "down"), -1);
});
