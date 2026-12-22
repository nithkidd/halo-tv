/**
 * Baked glass.
 *
 * Refracting the page live is likely too much for the TV, so each pane is computed
 * once from the wallpaper and kept as a bitmap. The rim bends what is behind it like the
 * edge of a thick lens; the middle is clear, only slightly soft so text stays readable.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Backdrop {
  sharp: HTMLCanvasElement;
  frosted: HTMLCanvasElement;
}

const SCREEN = { width: 1920, height: 1080 };
const BEZEL = 32; // width of the bending rim
const BEND = 84; // how far the outermost pixels reach inward
const LIGHT = { x: -0.45, y: -0.89 }; // from the upper left

/** How a pane looks: white and black over what is behind it, and light along its outline, white or in the colour behind. */
export interface Finish {
  white: number;
  black: number;
  shine: number;
  glow: number;
}
/** Bars and docks. */
export const LIGHT_GLASS: Finish = { white: 0.05, black: 0, shine: 1, glow: 0.25 };
/** Controls, after tvOS's Control Center. */
export const DARK_GLASS: Finish = { white: 0.02, black: 0.16, shine: 0.8, glow: 0.35 };

/** `source` may be smaller than the screen. Give both canvases back with `release`. */
export function makeBackdrop(source: HTMLCanvasElement): Backdrop {
  return { sharp: blurred(source, 0.6, 1.25, 1), frosted: enlarged(blurred(source, 7, 1.35, 0.5)) };
}

/**
 * A blurred copy of a full-screen picture. `radius` is in screen pixels; `scale` makes the
 * copy smaller, which a strong blur hides and which saves the TV most of the work.
 */
export function blurred(source: HTMLCanvasElement, radius: number, saturation: number, scale: number): HTMLCanvasElement {
  const { canvas, ctx } = newCanvas(SCREEN.width * scale, SCREEN.height * scale);
  ctx.filter = `blur(${radius * scale}px) saturate(${saturation})`;
  // Overdraw so the blur does not pull in transparent pixels at the screen edge.
  const m = radius * 2 * scale;
  ctx.drawImage(source, -m, -m, canvas.width + 2 * m, canvas.height + 2 * m);
  return canvas;
}

function enlarged(source: HTMLCanvasElement): HTMLCanvasElement {
  const { canvas, ctx } = newCanvas(SCREEN.width, SCREEN.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  release(source);
  return canvas;
}

/** A full-screen canvas takes 8 MB until it is emptied. */
export function release(...canvases: HTMLCanvasElement[]): void {
  canvases.forEach((c) => (c.width = c.height = 0));
}

/**
 * Only the corners are worked out pixel by pixel, which is slow on the TV. The middle
 * is one drawing, and along a straight side every line of the rim is one too.
 * The radius must be a whole number, at least the rim's width.
 */
export function bakeGlass(backdrop: Backdrop, rect: Rect, radius: number, finish = LIGHT_GLASS): HTMLCanvasElement {
  const { x: left, y: top, width: w, height: h } = rect;
  const { canvas, ctx } = newCanvas(w, h);
  const copy = (from: HTMLCanvasElement, sx: number, sy: number, x: number, y: number, cw: number, ch: number) =>
    ctx.drawImage(from, left + sx, top + sy, cw, ch, x, y, cw, ch);

  copy(backdrop.frosted, 0, 0, 0, 0, w, h);
  ctx.fillStyle = `rgba(0, 0, 0, ${finish.black})`;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = `rgba(255, 255, 255, ${finish.white})`;
  ctx.fillRect(0, 0, w, h);

  const wide = w - 2 * radius;
  const tall = h - 2 * radius;
  for (let i = 0; i < BEZEL; i++) {
    const depth = i + 0.5;
    const reach = Math.round(bend(depth));
    const line = (x: number, y: number, cw: number, ch: number, nx: number, ny: number) => {
      if (cw <= 0 || ch <= 0) return;
      const sx = clamp(x - nx * reach, w - 1);
      const sy = clamp(y - ny * reach, h - 1);
      ctx.clearRect(x, y, cw, ch);
      copy(backdrop.frosted, sx, sy, x, y, cw, ch);
      ctx.globalAlpha = clear(depth);
      copy(backdrop.sharp, sx, sy, x, y, cw, ch);
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(0, 0, 0, ${finish.black * (1 - outline(depth))})`;
      ctx.fillRect(x, y, cw, ch);
      if (finish.glow && outline(depth)) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = finish.glow * outline(depth);
        copy(backdrop.sharp, sx, sy, x, y, cw, ch);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.fillStyle = `rgba(255, 255, 255, ${whiteness(depth, nx, ny, finish)})`;
      ctx.fillRect(x, y, cw, ch);
      if (depth < 1) {
        ctx.globalCompositeOperation = "destination-out"; // antialiased outline
        ctx.fillStyle = `rgba(0, 0, 0, ${1 - depth})`;
        ctx.fillRect(x, y, cw, ch);
        ctx.globalCompositeOperation = "source-over";
      }
    };
    line(radius, i, wide, 1, 0, -1);
    line(radius, h - 1 - i, wide, 1, 0, 1);
    line(i, radius, 1, tall, -1, 0);
    line(w - 1 - i, radius, 1, tall, 1, 0);
  }

  for (const right of [false, true]) {
    for (const bottom of [false, true]) bakeCorner(ctx, backdrop, rect, radius, finish, right, bottom);
  }
  return canvas;
}

function bakeCorner(ctx: CanvasRenderingContext2D, backdrop: Backdrop, rect: Rect, radius: number, finish: Finish, right: boolean, bottom: boolean): void {
  const x0 = right ? rect.width - radius : 0;
  const y0 = bottom ? rect.height - radius : 0;
  // The rim samples towards the middle, so read a little more than the corner itself.
  const size = radius + BEND;
  const rx = clamp(right ? x0 - BEND : 0, rect.width - 1);
  const ry = clamp(bottom ? y0 - BEND : 0, rect.height - 1);
  const rw = Math.min(size, rect.width - rx);
  const rh = Math.min(size, rect.height - ry);
  const pixels = (c: HTMLCanvasElement) => context(c).getImageData(rect.x + rx, rect.y + ry, rw, rh).data;
  const sharp = pixels(backdrop.sharp);
  const frosted = pixels(backdrop.frosted);
  const image = ctx.createImageData(radius, radius);
  const out = image.data;

  for (let y = 0; y < radius; y++) {
    for (let x = 0; x < radius; x++) {
      const ox = right ? x + 0.5 : radius - x - 0.5;
      const oy = bottom ? y + 0.5 : radius - y - 0.5;
      const corner = Math.sqrt(ox * ox + oy * oy);
      const depth = radius - corner;
      if (depth <= 0) continue;

      let sx = x0 + x;
      let sy = y0 + y;
      let edge = 0;
      let line = 0;
      let white = finish.white;
      if (depth < BEZEL) {
        const nx = (right ? ox : -ox) / corner;
        const ny = (bottom ? oy : -oy) / corner;
        sx = clamp(Math.round(sx - nx * bend(depth)), rect.width - 1);
        sy = clamp(Math.round(sy - ny * bend(depth)), rect.height - 1);
        edge = clear(depth);
        line = outline(depth);
        white = whiteness(depth, nx, ny, finish);
      }
      const from = ((sy - ry) * rw + sx - rx) * 4;
      const i = (y * radius + x) * 4;
      for (let c = 0; c < 3; c++) {
        const behind = frosted[from + c]! * (1 - edge) + sharp[from + c]! * edge;
        const lit = Math.min(255, behind * (1 - finish.black * (1 - line)) + behind * finish.glow * line);
        out[i + c] = lit * (1 - white) + 255 * white;
      }
      out[i + 3] = 255 * Math.min(1, depth); // antialiased outline
    }
  }
  ctx.putImageData(image, x0, y0);
}

/** 1 at the outline, 0 where the rim ends. */
function rim(depth: number): number {
  return (1 - depth / BEZEL) ** 2;
}

/** How far towards the middle a rim pixel looks. */
function bend(depth: number): number {
  const t = 1 - depth / BEZEL; // the slope of a round edge: gentle inside, steep at the outline
  return (1 - Math.sqrt(1 - t * t)) * BEND;
}

/** How sharp what is behind shows: quite sharp in the rim, where the bending is to be seen. */
function clear(depth: number): number {
  return Math.min(1, (1 - depth / BEZEL) * 2);
}

/** 1 on the thin lit line along the edge. */
function outline(depth: number): number {
  return Math.max(0, 1 - Math.abs(depth - 1.2) / 1.8);
}

/** Tint plus the lit line along the outline. (nx, ny) points outwards. */
function whiteness(depth: number, nx: number, ny: number, { white, shine }: Finish): number {
  const facing = nx * LIGHT.x + ny * LIGHT.y;
  const lit = (facing > 0 ? facing : -facing * 0.55) ** 2;
  const line = (0.1 + 0.75 * lit) * outline(depth) + 0.32 * rim(depth) * lit;
  return white + (1 - white) * line * shine;
}

export function newCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: context(canvas) };
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");
  return ctx;
}

function clamp(v: number, max: number): number {
  return Math.min(max, Math.max(0, v));
}
