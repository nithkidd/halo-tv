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
var LATE_MS = 60000; // the TV was off when the sleep timer ended
var ASLEEP_MS = 8000; // the TV was off if we could not look for this long

// Samsung's own names for these apps, and the names under which the TV says if they are on screen.
var NAMES = { "org.tizen.netflix-app": "3201907018807", "org.tizen.primevideo": "3201910019365" };
// Apps with a button on the remote. Unless Halo opened them, that button means Halo. The
// buttons for Disney+ and the browser cannot be told apart from Home, so they act like it.
var BUTTONS = ["3201907018807", "3201910019365"];

function nameOf(id) {
  return Object.prototype.hasOwnProperty.call(NAMES, id) ? NAMES[id] : id;
}

/** Decides what to do; knows nothing of the TV, so that it can be tested. */
function createWatch(now) {
  var front = "free"; // "halo", "free" (leave alone) or the id of the app opened from Halo
  var seen = false; // that app has been on screen
  var covered = false; // Halo has gone from the screen since that app was asked for
  var arriving = false; // Halo was asked for and has not appeared yet
  var openedAt = 0;
  var chosen; // the app last opened from Halo, until Halo is back
  var returnedAt = -Infinity;
  var lastLook = now;
  var away = 0;

  function follow(id, at, isSeen) {
    front = id;
    if (id === "halo") chosen = undefined;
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
    opened: function (id, at) { follow(id, at, false); chosen = nameOf(id); },
    /** Whether it cannot see what is in front: a Samsung screen, or an app not seen so far. */
    blind: function () { return front === "free" || (front !== "halo" && !seen); },
    /** The apps whose appearance means that their button was pressed. */
    buttons: function () { return BUTTONS.filter(function (id) { return id !== chosen; }); },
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

/** Whether the sleep timer set for `at` (0: none) has ended: "now", "late" or nothing. */
function sleepEnds(at, now) {
  if (!at || now < at) return;
  return now - at < LATE_MS ? "now" : "late";
}

var watch = createWatch(Date.now());
var sleepAt = 0;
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

/** Calls `done` once, however the request ends. */
function once(done) {
  return function (value) { if (done) { var call = done; done = undefined; call(value); } };
}

function visible(id, done) {
  var answer = once(done);
  var request = http.get({ host: "127.0.0.1", port: 8001, path: "/api/v2/applications/" + nameOf(id) }, function (reply) {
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
  var ends = sleepEnds(sleepAt, Date.now());
  if (ends) {
    sleepAt = 0;
    note("sleep " + ends);
    if (ends === "now") return bringBack(); // Halo does the rest
  }
  if (busy) return;
  busy = true;
  visible(HALO, function (halo) {
    var front = watch.front();
    if (halo !== false || !watch.blind()) return lookAtFront();
    // The app in front does not say that it is there, but one of the buttons still leads to Halo.
    anyVisible(watch.buttons(), function (id) {
      if (!id) return lookAtFront();
      note("button " + id);
      bringBack();
    });

    function lookAtFront() {
      if (halo === true || front === "halo" || front === "free") return decide(halo);
      visible(front, function (app) { decide(halo, app); });
    }
  });
}

function decide(halo, app) {
  var before = watch.front();
  var act = watch.look(Date.now(), halo, app);
  if (watch.front() !== before) note("now " + watch.front());
  if (act !== "return") { busy = false; return; }
  // Perhaps another app was opened some other way, by voice for example.
  anyVisible(apps.filter(function (id) { return BUTTONS.indexOf(nameOf(id)) < 0; }), function (id) {
    if (!id) return bringBack();
    busy = false;
    watch.found(id, Date.now());
    note("now " + id);
  });
}

/** Calls `done` with one of the apps that is on screen, or nothing. */
function anyVisible(ids, done) {
  var left = ids.length;
  var found;
  if (!left) return done();
  ids.forEach(function (id) {
    visible(id, function (yes) {
      if (yes === true) found = id;
      if (--left === 0) done(found);
    });
  });
}

function bringBack() {
  busy = false;
  watch.returned(Date.now());
  tizen.application.launch(HALO, function () { note("Halo brought back"); }, function (e) { note("failed: " + e.message); });
}

function begin() {
  if (timer) return;
  timer = setInterval(look, EVERY_MS);
  server = http.createServer(function (request, reply) {
    reply.setHeader("Content-Type", "application/json");
    reply.end(JSON.stringify({ started: started, now: Date.now(), cpu: process.cpuUsage(), front: watch.front(), apps: apps.length, events: events }));
  });
  server.on("error", function (e) { note("server " + e.code); });
  server.listen(9444, "127.0.0.1");
}

/** Halo sends "apps" when it appears, "opened" just before it opens one, "hidden" when covered,
 * "sleep" when its sleep timer is set. */
function listen() {
  begin();
  try {
    var request = tizen.application.getCurrentApplication().getRequestedAppControl();
    (request ? request.appControl.data : []).forEach(function (item) {
      if (item.key === "apps") { apps = item.value; note(apps.length + " apps"); }
      if (item.key === "sleep") { sleepAt = Number(item.value[0]) || 0; note(sleepAt ? "sleep timer set" : "no sleep timer"); }
      if (item.key === "hidden") { note("Halo is covered"); watch.hidden(); look(); }
      if (item.key === "opened") { watch.opened(item.value[0], Date.now()); note("opened " + item.value[0]); }
    });
  } catch (e) { note("request: " + e.message); }
}

module.exports.createWatch = createWatch;
module.exports.sleepEnds = sleepEnds;
module.exports.onStart = begin;
module.exports.onRequest = listen;
module.exports.onStop = function () {
  clearInterval(timer);
  timer = undefined;
  if (server) server.close();
};
