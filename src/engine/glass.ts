/**
 * Baked glass.
 *
 * Refracting the page live is likely too much for the TV, so each pane is computed
 * once from the wallpaper and kept as a bitmap. The rim bends and sharpens what is
 * behind it like the edge of a lens; the middle is frosted so text stays readable.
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

const BEZEL = 30; // width of the bending rim
const BEND = 46; // how far the outermost pixels reach inward
const LIGHT = { x: -0.45, y: -0.89 }; // from the upper left
const TINT = 0.13;

export function makeBackdrop(wallpaper: HTMLCanvasElement): Backdrop {
  return { sharp: blurred(wallpaper, 3, 1.15), frosted: blurred(wallpaper, 26, 1.5) };
}

export function blurred(source: HTMLCanvasElement, radius: number, saturation = 1): HTMLCanvasElement {
  const { canvas, ctx } = newCanvas(source.width, source.height);
  ctx.filter = `blur(${radius}px) saturate(${saturation})`;
  // Overdraw so the blur does not pull in transparent pixels at the screen edge.
  const m = radius * 2;
  ctx.drawImage(source, -m, -m, source.width + 2 * m, source.height + 2 * m);
  return canvas;
}

export function bakeGlass(backdrop: Backdrop, rect: Rect, radius: number): HTMLCanvasElement {
  const { x: left, y: top, width: w, height: h } = rect;
  const pixels = (c: HTMLCanvasElement) => context(c).getImageData(left, top, w, h).data;
  const sharp = pixels(backdrop.sharp);
  const frosted = pixels(backdrop.frosted);

  const { canvas, ctx } = newCanvas(w, h);
  const image = ctx.createImageData(w, h);
  const out = image.data;

  for (let y = 0; y < h; y++) {
    const py = y + 0.5 - h / 2;
    const qy = Math.abs(py) - h / 2 + radius;
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const qx = Math.abs(px) - w / 2 + radius;

      // How far inside the rounded rectangle this pixel is.
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const corner = Math.sqrt(ox * ox + oy * oy);
      const depth = radius - corner - Math.min(Math.max(qx, qy), 0);
      if (depth <= 0) continue;

      const i = (y * w + x) * 4;
      let from = i;
      let edge = 0;
      let shine = 0;

      if (depth < BEZEL) {
        // Outward direction, then sample further in the closer we are to the edge.
        let nx = corner > 0 ? ox / corner : qx > qy ? 1 : 0;
        let ny = corner > 0 ? oy / corner : qx > qy ? 0 : 1;
        if (px < 0) nx = -nx;
        if (py < 0) ny = -ny;

        edge = (1 - depth / BEZEL) ** 2;
        const sx = clamp(Math.round(x - nx * edge * BEND), w - 1);
        const sy = clamp(Math.round(y - ny * edge * BEND), h - 1);
        from = (sy * w + sx) * 4;

        const facing = nx * LIGHT.x + ny * LIGHT.y;
        const lit = (facing > 0 ? facing : -facing * 0.55) ** 2;
        const line = Math.max(0, 1 - Math.abs(depth - 1.2) / 1.8);
        shine = (0.1 + 0.75 * lit) * line + 0.1 * edge * lit;
      }

      const white = TINT + (1 - TINT) * shine;
      for (let c = 0; c < 3; c++) {
        const behind = frosted[from + c]! * (1 - edge) + sharp[from + c]! * edge;
        out[i + c] = behind * (1 - white) + 255 * white;
      }
      out[i + 3] = 255 * Math.min(1, depth); // antialiased outline
    }
  }

  ctx.putImageData(image, 0, 0);
  return canvas;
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
