// Halo — entry point.
//
// This first version only proves the build pipeline and boot splash. The platform
// layer, engines, UI kit and screens are wired in over the following commits.

function boot(): void {
  const stage = document.getElementById("stage");
  if (!stage) return;
  const splash = document.createElement("div");
  splash.className = "boot";
  splash.textContent = "Halo";
  stage.appendChild(splash);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
