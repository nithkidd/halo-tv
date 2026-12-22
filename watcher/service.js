// Makes Halo the TV's Home: when Halo or an app opened from it goes away and Samsung's Home
// is what remains, this brings Halo forward. The TV does not say which of its own screens
// is showing, so there are three ways not to be pulled out of one:
//   - a Samsung screen opened from Halo (Settings) is left alone;
//   - Home pressed again right after Halo came back leaves Samsung's Home there;
//   - an app the TV gives no answer about is left alone.
// Halo tells it which apps exist and what it opens. The last events can be read on the TV
// itself, port 9444, and from the laptop through the developer link (sdb forward).

var http = require("http");

var HALO = "HaloTvHome.Halo";
var EVERY_MS = 700;
var AWAY_LOOKS = 2; // looks in a row without anything we know, before acting
var AGAIN_MS = 8000; // leaving Halo again this soon after it came back is meant
var OPENING_MS = 25000; // the slowest app is on screen by then
var ARRIVING_MS = 12000; // the longest Halo may take to appear
var ASLEEP_MS = 8000; // the TV was off if we could not look for this long

/** Decides what to do; knows nothing of the TV, so that it can be tested. */
function createWatch(now) {
  var front = "free"; // "halo", "free" (leave alone) or the id of the app opened from Halo
  var seen = false; // that app has been on screen
  var covered = false; // Halo has gone from the screen since that app was asked for
  var arriving = false; // Halo was asked for and has not appeared yet
  var openedAt = 0;
  var returnedAt = -Infinity;
  var lastLook = now;
  var away = 0;

  function follow(id, at, isSeen) {
    front = id;
    openedAt = at;
    seen = isSeen;
    covered = false;
    arriving = false;
    away = 0;
  }

  return {
    front: function () { return front; },
    /** Halo itself says it is being covered: one look is enough to be sure. */
    hidden: function () { if (front === "halo" && !arriving) away = AWAY_LOOKS - 1; },
    opened: function (id, at) { follow(id, at, false); },
    /** Another app turned out to be on screen. */
    found: function (id, at) { follow(id, at, true); },
    /** The TV was asked to show Halo. */
    returned: function (at) { follow("halo", at, true); arriving = true; returnedAt = at; },
    /**
     * `halo` and `app` say whether they are on screen: true, false, "unknown" (the TV
     * gives no answer about this app) or undefined (it did not answer this time).
     * Returns "return" when Halo should come back, provided no other app is on screen.
     */
    look: function (at, halo, app) {
      var woke = at - lastLook > ASLEEP_MS;
      lastLook = at;
      if (halo === true) {
        // An app needs a few seconds to cover Halo; until then nothing has changed.
        if (front !== "halo" && front !== "free" && !seen && !covered && at - openedAt < OPENING_MS) return;
        if (arriving) returnedAt = at;
        follow("halo", at, true);
        return;
      }
      if (halo === undefined) { if (woke) follow("halo", at, true); return; }
      if (woke) { follow("halo", at, true); returnedAt = -Infinity; }
      covered = true;
      if (front === "free") return;
      if (front !== "halo") {
        if (app === "unknown") { front = "free"; return; }
        if (app === undefined) return;
        if (app === true) { seen = true; away = 0; return; }
        if (!seen) { if (at - openedAt > OPENING_MS) front = "free"; return; }
      } else if (arriving) {
        if (at - returnedAt > ARRIVING_MS) front = "free";
        return;
      }
      away++;
      if (away < AWAY_LOOKS) return;
      away = 0;
      if (front === "halo" && at - returnedAt < AGAIN_MS) { front = "free"; return; }
      return "return";
    },
  };
}

var watch = createWatch(Date.now());
var apps = [];
var events = [];
var started = Date.now();
var busy = false;
var timer;
var server;

function note(what) {
  events.push({ at: Date.now(), what: what });
  if (events.length > 200) events.shift();
}

/** The TV's address on the home network, the only one at which it answers about casting. */
var address;
function findAddress(done) {
  if (address) return done(address);
  var request = http.get({ host: "127.0.0.1", port: 8001, path: "/api/v2/" }, function (reply) {
    var body = "";
    reply.on("data", function (part) { body += part; });
    reply.on("end", function () {
      try { address = JSON.parse(body).device.ip; } catch (e) { note("no address"); }
      done(address);
    });
  });
  request.setTimeout(1500, function () { request.abort(); });
  request.on("error", function () { done(undefined); });
}

/** YouTube never says it is visible, but the TV tells phones that want to cast whether it runs. */
var CAST = { "111299001912": "YouTube", "9Ur5IzDKqV.TizenYouTube": "YouTube" };
var lastState = {};

/** Calls `done` once, however the request ends. */
function once(done) {
  return function (value) { if (done) { var call = done; done = undefined; call(value); } };
}

function visible(id, done) {
  done = once(done);
  ask(id, function (yes) {
    if (yes === true || !CAST[id]) return done(yes);
    findAddress(once(function (host) {
      if (!host) return done(undefined);
      var request = http.get({ host: host, port: 8080, path: "/ws/apps/" + CAST[id] }, function (reply) {
        var body = "";
        reply.on("data", function (part) { body += part; });
        reply.on("end", function () {
          var state = (/<state>(\w+)/.exec(body) || [])[1];
          if (!state) address = undefined; // it may have changed
          if (state !== lastState[id]) note(CAST[id] + " is " + (state || "unknown, " + reply.statusCode));
          lastState[id] = state;
          done(state === "running" ? true : state ? yes : undefined);
        });
      });
      request.setTimeout(1500, function () { request.abort(); });
      request.on("error", function () { address = undefined; done(undefined); });
    }));
  });
}

function ask(id, done) {
  var answer = once(done);
  var request = http.get({ host: "127.0.0.1", port: 8001, path: "/api/v2/applications/" + id }, function (reply) {
    var body = "";
    reply.on("data", function (part) { body += part; });
    reply.on("end", function () {
      try {
        var app = JSON.parse(body);
        answer(app.id ? app.visible === true : app.status === 404 ? "unknown" : undefined);
      } catch (e) { answer(undefined); }
    });
  });
  request.setTimeout(1500, function () { request.abort(); });
  request.on("error", function () { answer(undefined); });
}

function look() {
  if (busy) return;
  busy = true;
  visible(HALO, function (halo) {
    var front = watch.front();
    if (halo === true || front === "halo" || front === "free") return decide(halo);
    visible(front, function (app) { decide(halo, app); });
  });
}

function decide(halo, app) {
  var before = watch.front();
  var act = watch.look(Date.now(), halo, app);
  if (watch.front() !== before) note("now " + watch.front());
  if (act !== "return") { busy = false; return; }
  // Perhaps another app was opened some other way, by voice for example.
  var left = apps.length;
  var other;
  function done() {
    busy = false;
    if (other) { watch.found(other, Date.now()); return note("now " + other); }
    watch.returned(Date.now());
    tizen.application.launch(HALO, function () { note("Halo brought back"); }, function (e) { note("failed: " + e.message); });
  }
  if (!left) return done();
  apps.forEach(function (id) {
    visible(id, function (yes) {
      if (yes === true) other = id;
      if (--left === 0) done();
    });
  });
}

function begin() {
  if (timer) return;
  timer = setInterval(look, EVERY_MS);
  visible("111299001912", function () {}); // notes whether the TV tells us about YouTube
  server = http.createServer(function (request, reply) {
    reply.setHeader("Content-Type", "application/json");
    reply.end(JSON.stringify({ started: started, now: Date.now(), cpu: process.cpuUsage(), front: watch.front(), apps: apps.length, events: events }));
  });
  server.on("error", function (e) { note("server " + e.code); });
  server.listen(9444, "127.0.0.1");
}

/** Halo sends "apps" when it appears, "opened" just before it opens one, "hidden" when covered. */
function listen() {
  begin();
  try {
    var request = tizen.application.getCurrentApplication().getRequestedAppControl();
    (request ? request.appControl.data : []).forEach(function (item) {
      if (item.key === "apps") { apps = item.value; note(apps.length + " apps"); }
      if (item.key === "hidden") { note("Halo is covered"); watch.hidden(); look(); }
      if (item.key === "opened") { watch.opened(item.value[0], Date.now()); note("opened " + item.value[0]); }
    });
  } catch (e) { note("request: " + e.message); }
}

module.exports.createWatch = createWatch;
module.exports.onStart = begin;
module.exports.onRequest = listen;
module.exports.onStop = function () {
  clearInterval(timer);
  timer = undefined;
  if (server) server.close();
};
