// Watch-only: notes which programs are on screen, and never opens or closes one.
// The notes stay in memory and are readable only on the TV itself, port 9444; the
// laptop reaches them through the developer link (sdb forward).

var http = require("http");

var EVERY_MS = 1000;
// Halo, YouTube, Netflix
var ASK = ["HaloTvHome.Halo", "9Ur5IzDKqV.TizenYouTube", "3201907018807"];

var notes = [];
var last = {};
var started = Date.now();
var timer;
var server;

function note(what, value) {
  var text = JSON.stringify(value);
  if (last[what] === text) return;
  last[what] = text;
  notes.push({ at: Date.now(), what: what, value: value });
  if (notes.length > 500) notes.shift();
}

function askVisible(id) {
  var request = http.get({ host: "127.0.0.1", port: 8001, path: "/api/v2/applications/" + id, timeout: 900 }, function (reply) {
    var body = "";
    reply.on("data", function (part) { body += part; });
    reply.on("end", function () {
      try {
        var app = JSON.parse(body);
        note(id, app.status ? "status " + app.status : { running: app.running, visible: app.visible });
      } catch (e) { note(id, "unreadable"); }
    });
  });
  request.on("timeout", function () { request.abort(); });
  request.on("error", function (e) { note(id, "error " + e.code); });
}

function look() {
  ASK.forEach(askVisible);
  try {
    tizen.application.getAppsContext(function (contexts) {
      note("running", contexts.map(function (c) { return c.appId; }).sort());
    }, function (e) { note("running", "error " + e.name); });
  } catch (e) { note("running", "error " + e.name); }
}

function attempt(work) {
  try { return work(); } catch (e) { return "error " + e.message; }
}

function report() {
  return JSON.stringify({
    started: started,
    now: Date.now(),
    tvUptime: attempt(function () { return require("os").uptime(); }), // the TV refuses process.memoryUsage()
    cpu: attempt(function () { return process.cpuUsage(); }),
    notes: notes
  });
}

function begin() {
  if (timer) return;
  timer = setInterval(look, EVERY_MS);
  server = http.createServer(function (request, reply) {
    reply.setHeader("Content-Type", "application/json");
    reply.end(report());
  });
  server.on("error", function (e) { note("server", e.code); });
  server.on("listening", function () { note("server", "listening"); });
  server.listen(9444, "127.0.0.1");
}

module.exports.onStart = begin;
module.exports.onRequest = function () {
  begin();
  // The start page may be listening: tell it how things are.
  attempt(function () {
    tizen.messageport.requestRemoteMessagePort("HaloWatch1.Watcher", "notes").sendMessage([{ key: "report", value: report() }]);
  });
};
module.exports.onStop = function () {
  clearInterval(timer);
  timer = undefined;
  if (server) server.close();
};
