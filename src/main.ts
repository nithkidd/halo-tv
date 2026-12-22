import "./styles/index.css";
import { platform } from "./platform";
import { mountHome, type Home } from "./screens/home";
import { toast } from "./ui/dom";

const stage = document.getElementById("stage") as HTMLElement;

/** The TV is exactly 1920x1080; a laptop window gets a scaled, centred stage. */
function fit(): void {
  const scale = Math.min(innerWidth / 1920, innerHeight / 1080);
  const x = (innerWidth - 1920 * scale) / 2;
  const y = (innerHeight - 1080 * scale) / 2;
  stage.style.transform = scale === 1 ? "none" : `translate(${x}px, ${y}px) scale(${scale})`;
}

function start(): void {
  fit();
  addEventListener("resize", fit);
  try {
    let home: Home | undefined;
    platform.apps((apps) => {
      if (home) home.setApps(apps);
      else home = mountHome(stage, platform, apps);
    });
  } catch (e) {
    console.error(e);
    toast(stage, "Halo couldn’t load your apps");
  }
}

start();
