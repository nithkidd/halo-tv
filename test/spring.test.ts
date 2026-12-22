import assert from "node:assert/strict";
import { test } from "node:test";
import { Spring } from "../src/engine/spring.ts";

function run(spring: Spring, frame: number, seconds: number): number {
  let peak = -Infinity;
  for (let t = 0; t < seconds; t += frame) {
    spring.step(frame);
    peak = Math.max(peak, spring.value);
  }
  return peak;
}

test("reaches its target exactly and stops", () => {
  const s = new Spring(0);
  s.target = 100;
  run(s, 1 / 60, 3);
  assert.equal(s.value, 100);
  assert.ok(s.settled);
});

test("full damping never overshoots, less does", () => {
  const firm = new Spring(0, 0.35, 1);
  const loose = new Spring(0, 0.35, 0.5);
  firm.target = loose.target = 1;
  assert.ok(run(firm, 1 / 60, 2) <= 1.001);
  assert.ok(run(loose, 1 / 60, 2) > 1.05);
});

test("dropped frames do not make it blow up", () => {
  const s = new Spring(0, 0.3, 0.6);
  s.target = 1;
  assert.ok(run(s, 0.05, 3) < 1.5);
  assert.equal(s.value, 1);
});

test("keeps its speed when retargeted midway", () => {
  const s = new Spring(0);
  s.target = 100;
  run(s, 1 / 60, 0.1);
  const speed = s.velocity;
  s.target = 200;
  assert.equal(s.velocity, speed);
});
