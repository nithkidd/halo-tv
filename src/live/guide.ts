import { HALF_HOUR, programmeAt } from "../engine/channels";
import type { Channel, Programme } from "../platform/types";
import { el, toast } from "../ui/dom";
import { logoCard, span, text, time, title } from "./parts";
import type { Live, Overlay } from "./types";

const SPAN = 5 * HALF_HOUR; // time on screen
const WIDTH = 1440;
const ROW = 104;
const VISIBLE = 6;
const AHEAD = 24 * 2 * HALF_HOUR;

/** Everything but a rounded window where the shrunk picture is (see live.css). */
const PICTURE_HOLE = (() => {
  const [left, top, width, height, radius] = [1360, 60, 480, 270, 26];
  const points = ["0 0", "1920px 0", "1920px 1080px", "0 1080px", "0 0"];
  const [right, bottom] = [left + width - radius, top + height - radius];
  const corners = [[right, bottom], [left + radius, bottom], [left + radius, top + radius], [right, top + radius]] as const;
  corners.forEach(([cx, cy], quarter) => {
    for (let i = 0; i <= 6; i++) {
      const angle = ((quarter * 6 + i) * Math.PI) / 12;
      points.push(`${(cx + Math.cos(angle) * radius).toFixed(1)}px ${(cy + Math.sin(angle) * radius).toFixed(1)}px`);
    }
  });
  points.push(points[5]!, "0 0");
  return `polygon(evenodd, ${points.join(", ")})`;
})();

/** Full guide: time across, channels down, the picture in the corner. */
export function guide(live: Live, stage: HTMLElement): Overlay {
  const node = el("layer guide");
  node.style.clipPath = PICTURE_HOLE;
  const about = el("guide-about", node);
  const times = el("guide-times", node);
  const rows = el("guide-rows", el("guide-window", node));

  let opened = 0; // earliest time shown, the last half hour
  let from = 0; // left edge
  let cursor = 0; // stays put while moving between channels
  let index = 0;
  let blocks: { node: HTMLElement; programme: Programme }[][] = [];

  const line = (channel: Channel) => live.programmes(channel, opened, opened + AHEAD);
  const x = (ms: number) => Math.max(0, Math.min(WIDTH, ((ms - from) / SPAN) * WIDTH));

  function render(): void {
    times.innerHTML = "";
    for (let t = from; t < from + SPAN; t += HALF_HOUR) text("guide-time dimmed", time(t), times).style.left = x(t) + "px";
    rows.innerHTML = "";
    // First, so it shines through the blocks without crossing their titles.
    const now = el("guide-now", rows);
    now.style.left = 320 + x(Date.now()) + "px";
    now.style.height = live.channels.length * ROW + "px";
    now.style.display = Date.now() < from ? "none" : "block";
    blocks = [];
  }

  /** Builds a row when it first comes near; with 80 channels, all at once takes too long. */
  function build(i: number): void {
    const channel = live.channels[i];
    if (!channel || blocks[i]) return;
    const row = el("guide-row", rows);
    row.style.top = i * ROW + "px";
    logoCard(channel, row);
    text("guide-number", String(channel.number), row);
    const shown = line(channel).filter((p) => p.end > from && p.start < from + SPAN);
    blocks[i] = shown.map((programme) => {
      const block = text("guide-block", title(programme), row);
      const left = x(programme.start);
      block.style.left = 320 + left + "px";
      block.style.width = x(programme.end) - left - 8 + "px";
      block.classList.toggle("is-now", programme.start <= Date.now() && Date.now() < programme.end);
      return { node: block, programme };
    });
  }

  function focus(): void {
    const channel = live.channels[index] as Channel;
    const programme = programmeAt(line(channel), cursor);
    if (!programme) return;
    if (programme.start >= from + SPAN - HALF_HOUR || programme.start < from) {
      const left = Math.floor(programme.start / HALF_HOUR) * HALF_HOUR - HALF_HOUR;
      const next = Math.max(opened, left);
      if (next !== from) {
        from = next;
        render();
      }
    }
    const first = Math.max(0, Math.min(index - 2, live.channels.length - VISIBLE));
    for (let i = first - 1; i <= first + VISIBLE + 1; i++) build(i);
    blocks.forEach((row, i) => row.forEach((b) => b.node.classList.toggle("is-focused", i === index && b.programme.start === programme.start)));
    rows.style.transform = `translate3d(0, ${-first * ROW}px, 0)`;
    about.innerHTML = "";
    text("dimmed", `${channel.number}   ${channel.name}`, about);
    text("guide-title", title(programme), about);
    text("dimmed", span(programme), about);
  }

  /** Moves to whatever is on just before or after the focused programme. */
  function shift(later: boolean): void {
    const all = line(live.channels[index] as Channel);
    const programme = programmeAt(all, cursor);
    if (!programme) return;
    const next = programmeAt(all, later ? programme.end : programme.start - 1);
    if (!next || next.end <= Date.now()) return;
    cursor = Math.max(next.start, Date.now());
    focus();
  }

  function choose(): void {
    const channel = live.channels[index] as Channel;
    const programme = programmeAt(line(channel), cursor);
    if (programme && programme.start > Date.now()) toast(stage, `Starts at ${time(programme.start)}`);
    else live.tune(channel);
  }

  return {
    node,
    timeout: 0,
    show() {
      cursor = Date.now();
      opened = from = Math.floor(cursor / HALF_HOUR) * HALF_HOUR;
      index = live.channels.indexOf(live.current);
      render();
      focus();
    },
    onKey(key) {
      if (key === "up" || key === "down") {
        index = Math.max(0, Math.min(live.channels.length - 1, index + (key === "up" ? -1 : 1)));
        focus();
      } else if (key === "left" || key === "right") shift(key === "right");
      else if (key === "ok") choose();
      else if (key === "hold") live.toggleFavourite(live.channels[index] as Channel);
      else return false;
      return true;
    },
  };
}
