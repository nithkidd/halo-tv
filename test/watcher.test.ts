import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";

// The service is a classic script for the TV, so it is loaded by hand.
const service = { exports: {} as any };
new Function("module", "require", readFileSync("watcher/service.js", "utf8"))(service, createRequire(import.meta.url));

/** A TV on which half a second passes per look. */
function tv() {
  let now = 0;
  const watch = service.exports.createWatch(now);
  return {
    watch,
    sleep: (ms: number) => (now += ms),
    open: (id: string) => watch.opened(id, now),
    /** Looks `times` times; says whether Halo came back. */
    look(times: number, halo: unknown, app?: unknown): boolean {
      for (let i = 0; i < times; i++) {
        now += 500;
        if (watch.look(now, halo, app) !== "return") continue;
        watch.returned(now);
        return true;
      }
      return false;
    },
  };
}

test("Home pressed in Halo brings Halo back", () => {
  const t = tv();
  t.look(3, true);
  assert.equal(t.look(4, false), true);
});

test("Home pressed again at once leaves Samsung's Home, until Halo is opened", () => {
  const t = tv();
  t.look(3, true);
  assert.equal(t.look(4, false), true);
  t.look(4, true);
  assert.equal(t.look(100, false), false);
  t.look(30, true);
  assert.equal(t.look(4, false), true);
});

test("leaving an app opened from Halo brings Halo back, but not while it starts", () => {
  const t = tv();
  t.look(3, true);
  t.open("netflix");
  assert.equal(t.look(8, true, false), false); // Halo is still showing
  assert.equal(t.look(20, false, false), false);
  assert.equal(t.look(200, false, true), false);
  assert.equal(t.look(4, false, false), true);
});

test("Samsung's Settings and apps that never report themselves are left alone", () => {
  for (const answer of ["unknown", false]) {
    const t = tv();
    t.look(3, true);
    t.open("settings");
    assert.equal(t.look(200, false, answer), false);
  }
});

test("a missing answer never counts as leaving", () => {
  const t = tv();
  t.look(3, true);
  for (let i = 0; i < 20; i++) assert.equal(t.look(1, undefined), false);
  assert.equal(t.look(1, false), false);
});

test("Halo comes forward when the TV is turned on, whatever was there before", () => {
  const t = tv();
  t.look(3, true);
  t.open("settings");
  t.look(5, false, "unknown");
  t.sleep(60_000);
  assert.equal(t.look(4, false), true);
});

test("nothing happens before Halo was opened once", () => {
  assert.equal(tv().look(100, false), false);
});

test("a slow return is not mistaken for pressing Home again", () => {
  const t = tv();
  t.look(3, true);
  assert.equal(t.look(4, false), true);
  assert.equal(t.look(12, false), false); // still on its way
  t.look(30, true);
  assert.equal(t.look(4, false), true);
});

test("an app that never opened does not keep Halo from coming back later", () => {
  const t = tv();
  t.look(3, true);
  t.open("netflix");
  t.look(80, true, false);
  assert.equal(t.look(4, false), true);
});

test("when Halo says it is covered, one look is enough, but not for an app it opened", () => {
  const t = tv();
  t.look(3, true);
  t.watch.hidden();
  assert.equal(t.look(1, false), true);
  t.look(3, true);
  t.open("netflix");
  t.watch.hidden();
  assert.equal(t.look(5, false, false), false);
});

test("the Netflix button means Halo, unless Halo opened Netflix", () => {
  const t = tv();
  const netflix = "3201907018807";
  assert.ok(t.watch.buttons().includes(netflix));
  t.look(3, true);
  t.open("org.tizen.netflix-app"); // Samsung's own name for it
  assert.ok(!t.watch.buttons().includes(netflix));
  t.look(200, false, false); // slow to appear, so it is left alone
  assert.ok(!t.watch.buttons().includes(netflix));
  t.look(3, true);
  assert.ok(t.watch.buttons().includes(netflix));
});

test("the buttons count from the moment an app was opened, until that app is seen", () => {
  const t = tv();
  t.look(3, true);
  assert.equal(t.watch.blind(), false);
  t.open("youtube");
  t.look(3, false, false);
  assert.equal(t.watch.blind(), true);
  t.look(200, false, false);
  assert.equal(t.watch.blind(), true);
  t.look(3, true);
  t.open("netflix");
  t.look(3, false, true);
  assert.equal(t.watch.blind(), false);
});

test("the sleep timer ends once, and not after the TV was off", () => {
  const { sleepEnds } = service.exports;
  assert.equal(sleepEnds(0, 5000), undefined);
  assert.equal(sleepEnds(5000, 4999), undefined);
  assert.equal(sleepEnds(5000, 5600), "now");
  assert.equal(sleepEnds(5000, 5000 + 3_600_000), "late");
});
