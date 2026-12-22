// Asks the TV what Halo is allowed to do. Reads only: no setting, channel or app is
// changed. Results are shown on screen and kept in window.report for the laptop.
(function () {
  var report = (window.report = {});
  var api = window.tizen || {};
  var rows = document.getElementById("rows");

  function show(name, ok, value) {
    report[name] = { ok: ok, value: value };
    var row = document.createElement("div");
    row.className = "row " + (ok ? "ok" : "fail");
    var label = document.createElement("b");
    label.textContent = (ok ? "✓ " : "✗ ") + name;
    var text = document.createElement("span");
    text.textContent = (Array.isArray(value) ? value.length + " found: " : "") + (typeof value === "string" ? value : JSON.stringify(value)).slice(0, 150);
    row.appendChild(label);
    row.appendChild(text);
    rows.appendChild(row);
  }

  function reason(e) {
    return e ? (e.name || "") + ": " + (e.message || e) : "failed";
  }

  /** Runs one question; an exception, an error or 8 silent seconds is a "no". */
  function ask(name, question) {
    return new Promise(function (resolve, reject) {
      setTimeout(function () { reject(new Error("no answer in 8 seconds")); }, 8000);
      question(resolve, reject);
    }).then(
      function (value) { show(name, true, value); return value; },
      function (e) { show(name, false, reason(e)); }
    );
  }

  /** Every value, including those behind getters that JSON.stringify leaves out. */
  function plain(o) {
    var copy = {};
    for (var level = o; level && level !== Object.prototype; level = Object.getPrototypeOf(level)) {
      Object.getOwnPropertyNames(level).forEach(function (k) {
        if (k in copy || k === "constructor") return;
        var value = o[k];
        if (typeof value !== "function") copy[k] = value && typeof value === "object" ? String(value) : value;
      });
    }
    return copy;
  }

  function frameRate(resolve) {
    var canvas = document.getElementById("glass");
    var ctx = canvas.getContext("2d");
    var begun = performance.now();
    var image = ctx.createImageData(500, 180);
    for (var i = 0; i < image.data.length; i++) image.data[i] = i % 4 === 3 ? 235 : (i * 7) % 255;
    ctx.putImageData(image, 0, 0);
    ctx.filter = "blur(26px)";
    ctx.drawImage(canvas, 0, 0);
    ctx.getImageData(0, 0, 1, 1); // waits for the drawing to finish
    var bake = Math.round(performance.now() - begun);

    var start = 0, last = 0, frames = 0, slowest = 0;
    requestAnimationFrame(function step(now) {
      if (!start) start = now;
      else { frames++; slowest = Math.max(slowest, now - last); }
      last = now;
      canvas.style.transform = "translate3d(" + Math.sin((now - start) / 400) * 60 + "px,0,0)";
      if (now - start < 3000) return requestAnimationFrame(step);
      resolve({ fps: Math.round((frames * 1000) / (now - start)), slowestFrameMs: Math.round(slowest), bakeMs: bake });
    });
  }

  var tv = api.tvchannel;
  var channel;

  ask("Browser engine", function (ok) { ok((navigator.userAgent.match(/Chrom\w*\/\S+/) || [navigator.userAgent])[0] + ", " + innerWidth + "x" + innerHeight); })
    .then(function () { return ask("Available features", function (ok) { ok(Object.getOwnPropertyNames(api).filter(function (k) { return /^[a-z]/.test(k); }).join(", ") || "none"); }); })
    .then(function () { return ask("Installed apps", function (ok, no) {
      api.application.getAppsInfo(function (list) { ok(list.map(function (a) { return { id: a.id, name: a.name, show: a.show, icon: a.iconPath }; })); }, no);
    }); })
    .then(function () { return ask("App icons readable", function (ok, no) {
      var apps = (report["Installed apps"].value || []).filter && report["Installed apps"].value.filter(function (a) { return a.icon && a.show; });
      if (!apps || !apps.length) throw new Error("no icon to try");
      var img = new Image();
      img.onload = function () { ok(apps[0].name + " " + img.naturalWidth + "x" + img.naturalHeight); };
      img.onerror = function () { no(new Error("blocked: " + apps[0].icon)); };
      img.src = "file://" + apps[0].icon.replace(/^file:\/\//, "");
    }); })
    .then(function () { return ask("Antenna picture", function (ok, no) { api.tvwindow.show(ok, no, ["1200px", "60px", "640px", "400px"], "MAIN", "BEHIND"); }); })
    .then(function () { return ask("Picture source", function (ok) { ok(plain(api.tvwindow.getSource("MAIN"))); }); })
    .then(function () { return ask("Current channel", function (ok) { channel = tv.getCurrentChannel("MAIN"); ok(plain(channel)); }); })
    .then(function () { return ask("Channel list", function (ok, no) { tv.getChannelList(function (list) { ok(list.map(plain)); }, no, "ALL", 0, 200); }); })
    .then(function () { return ask("Programme guide", function (ok, no) {
      if (!channel) throw new Error("needs the current channel");
      tv.getProgramList(channel, api.time.getCurrentDateTime(), function (list) { ok(list.map(plain)); }, no, 6);
    }); })
    .then(function () { return ask("Remote buttons", function (ok) { ok(api.tvinputdevice.getSupportedKeys().map(function (k) { return k.name + "=" + k.code; }).join(" ")); }); })
    .then(function () { return ask("Volume", function (ok) { ok({ volume: api.tvaudiocontrol.getVolume(), muted: api.tvaudiocontrol.isMute() }); }); })
    .then(function () { return ask("Inputs", function (ok, no) { api.systeminfo.getPropertyValue("VIDEOSOURCE", function (v) { ok({ connected: v.connected.map(plain), disconnected: v.disconnected.map(plain) }); }, no); }); })
    .then(function () { return ask("Animation speed", frameRate); })
    .then(function () { report.done = true; });

  addEventListener("keydown", function (e) {
    if (e.keyCode !== 10009) return;
    try { api.tvwindow.hide(function () {}); } catch (_) {}
    api.application.getCurrentApplication().exit();
  });
})();
