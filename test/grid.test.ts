import assert from "node:assert/strict";
import { test } from "node:test";
import { applyOrder, moveIndex, moveItem } from "../src/engine/grid.ts";

test("stays put at every edge", () => {
  assert.equal(moveIndex(0, "left", 18), 0);
  assert.equal(moveIndex(6, "left", 18), 6); // does not wrap to the row above
  assert.equal(moveIndex(5, "right", 18), 5);
  assert.equal(moveIndex(2, "up", 18), 2);
  assert.equal(moveIndex(14, "down", 18), 14);
});

test("down into a short last row lands on its last app", () => {
  assert.equal(moveIndex(11, "down", 14), 13);
  assert.equal(moveIndex(13, "right", 14), 13);
});

test("moving an app shifts the ones between", () => {
  assert.deepEqual(moveItem(["a", "b", "c", "d"], 0, 2), ["b", "c", "a", "d"]);
  assert.deepEqual(moveItem(["a", "b", "c", "d"], 3, 1), ["a", "d", "b", "c"]);
});

test("saved order survives installs and uninstalls", () => {
  const apps = ["a", "b", "new"].map((id) => ({ id }));
  assert.deepEqual(applyOrder(apps, ["b", "gone", "a"]).map((a) => a.id), ["b", "a", "new"]);
});
