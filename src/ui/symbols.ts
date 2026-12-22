import wifi from "@phosphor-icons/core/assets/bold/wifi-high-bold.svg";
import check from "@phosphor-icons/core/assets/bold/check-bold.svg";
import power from "@phosphor-icons/core/assets/bold/power-bold.svg";
import timer from "@phosphor-icons/core/assets/bold/timer-bold.svg";
import tv from "@phosphor-icons/core/assets/bold/television-simple-bold.svg";
import game from "@phosphor-icons/core/assets/fill/game-controller-fill.svg";
import sliders from "@phosphor-icons/core/assets/fill/faders-fill.svg";
import gear from "@phosphor-icons/core/assets/fill/gear-fill.svg";
import picture from "@phosphor-icons/core/assets/fill/image-fill.svg";
import plug from "@phosphor-icons/core/assets/fill/plugs-fill.svg";
import hifi from "@phosphor-icons/core/assets/fill/speaker-hifi-fill.svg";
import speaker from "@phosphor-icons/core/assets/fill/speaker-high-fill.svg";
import silent from "@phosphor-icons/core/assets/fill/speaker-slash-fill.svg";
import apps from "@phosphor-icons/core/assets/fill/squares-four-fill.svg";
import controls from "@phosphor-icons/core/assets/fill/toggle-right-fill.svg";
import codes from "./symbols.json" with { type: "json" };

export type SymbolName = keyof typeof codes;

/** Whether fonts-local/ has SF Pro, whose symbols scripts/fonts.mjs keeps. */
declare const __SF_SYMBOLS__: boolean;

const drawn: Partial<Record<SymbolName, string>> = __SF_SYMBOLS__
  ? {}
  : { apps, check, controls, game, gear, hifi, picture, plug, power, silent, sliders, speaker, timer, tv, wifi };

/** Apple's own symbol, or a similar one without SF Pro. Its size is the font size of `node`. */
export function setSymbol(node: HTMLElement, name: SymbolName): void {
  node.classList.add("symbol");
  if (__SF_SYMBOLS__) node.textContent = String.fromCodePoint(parseInt(codes[name], 16));
  else node.innerHTML = drawn[name] || "";
}
