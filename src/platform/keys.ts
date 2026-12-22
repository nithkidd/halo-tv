import type { Digit, Key } from "./types";

const HOLD_MS = 550;

// Samsung's remote sends the same codes as a keyboard for arrows and Enter;
// Back is 10009. On a laptop: Backspace or Escape for Back, Page Up/Down for
// CH, G for the channel list, I for Info, S for Settings, C for Control Center, + and - for volume and M for mute.
const codes: Record<number, Key> = {
  37: "left",
  38: "up",
  39: "right",
  40: "down",
  13: "ok",
  10009: "back",
  8: "back",
  27: "back",
  427: "channel-up",
  33: "channel-up",
  428: "channel-down",
  34: "channel-down",
  458: "channels", // the Guide button
  10073: "channels", // pressing the CH button in
  71: "channels",
  447: "volume-up",
  187: "volume-up",
  448: "volume-down",
  189: "volume-down",
  449: "mute",
  77: "mute",
  457: "info",
  73: "info",
  10133: "settings", // SETTINGS on the big remote; the small one's ⚙/123 never reaches an app
  83: "settings",
  10252: "control", // play/pause
  67: "control",
};
for (let d = 0; d <= 9; d++) codes[48 + d] = codes[96 + d] = String(d) as Digit; // row and number pad

export function listenForKeys(handler: (key: Key) => void): void {
  let holdTimer = 0;
  let okDown = false;

  addEventListener("keydown", (e) => {
    const key = codes[e.keyCode];
    if (!key) return;
    e.preventDefault();
    if (key !== "ok") {
      handler(key);
      return;
    }
    if (okDown) return; // auto-repeat
    okDown = true;
    holdTimer = window.setTimeout(() => {
      holdTimer = 0;
      handler("hold");
    }, HOLD_MS);
  });

  addEventListener("keyup", (e) => {
    if (codes[e.keyCode] !== "ok" || !okDown) return;
    okDown = false;
    if (!holdTimer) return; // already handled as a hold
    clearTimeout(holdTimer);
    holdTimer = 0;
    handler("ok");
  });

  // If another app opens while OK is down, its release never reaches us.
  document.addEventListener("visibilitychange", () => {
    clearTimeout(holdTimer);
    holdTimer = 0;
    okDown = false;
  });
}
