import assert from "node:assert/strict";
import { test } from "node:test";
import { stations } from "../src/engine/stations.ts";

const mine = { 1: 243, 2: 355, 3: 467, 4: 4212, 5: 4339 };

test("the TV the lists were made on keeps its numbers", () => {
  const list = Object.entries(mine).map(([major, ptc]) => ({ major: Number(major), ptc }));
  assert.deepEqual(stations(list, mine), [1, 2, 3, 4, 5]);
});

test("another TV on the same cable gets the same stations under its own numbers", () => {
  const list = [{ major: 1, ptc: 4340 }, { major: 2, ptc: 243 }, { major: 3, ptc: 4210 }, { major: 9, ptc: 468 }];
  assert.deepEqual(stations(list, mine), [5, 1, 4, 3]);
});

test("stations missing from the lists come after them", () => {
  const list = [{ major: 1, ptc: 355 }, { major: 2, ptc: 9000 }, { major: 3, ptc: 467 }, { major: 4 }];
  assert.deepEqual(stations(list, mine), [2, 6, 3, 7]);
});

test("another cable, or a TV that does not say, keeps its own numbers", () => {
  assert.deepEqual(stations([{ major: 7, ptc: 243 }, { major: 8, ptc: 700 }, { major: 9, ptc: 900 }], mine), [7, 8, 9]);
  assert.deepEqual(stations([{ major: 7 }, { major: 8, ptc: 0 }], mine), [7, 8]);
  assert.deepEqual(stations([{ major: 7, ptc: 243 }], {}), [7]);
});
