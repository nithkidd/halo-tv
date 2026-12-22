import { newCanvas } from "../engine/glass";

/** Mountain ridges at dusk, drawn in code so there is no image to ship or license. */
export function drawWallpaper(): HTMLCanvasElement {
  const W = 1920;
  const H = 1080;
  const { canvas, ctx } = newCanvas(W, H);

  const sky = ctx.createLinearGradient(0, 0, 0, 800);
  sky.addColorStop(0, "#16264f");
  sky.addColorStop(0.4, "#4a4f8c");
  sky.addColorStop(0.7, "#c8708a");
  sky.addColorStop(1, "#ffb98a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const sun = ctx.createRadialGradient(1330, 610, 0, 1330, 610, 620);
  sun.addColorStop(0, "rgba(255, 238, 200, 0.95)");
  sun.addColorStop(0.09, "rgba(255, 214, 160, 0.6)");
  sun.addColorStop(1, "rgba(255, 170, 130, 0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);

  // Far to near: lower, darker, rougher.
  const ridges: [number, number, string, string, number][] = [
    [600, 60, "#b9708f", "#d98f94", 1.3],
    [680, 85, "#80538a", "#a9688f", 2.1],
    [770, 95, "#4f3f78", "#75508a", 3.7],
    [870, 85, "#2e2d5c", "#46407a", 5.2],
    [980, 70, "#151a3a", "#252a58", 7.9],
  ];
  ridges.forEach(([base, height, top, bottom, seed]) => {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) ctx.lineTo(x, base - height * ridge(x / W, seed));
    ctx.lineTo(W, H);
    const fill = ctx.createLinearGradient(0, base - height, 0, base + 190);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    ctx.fillStyle = fill;
    ctx.fill();
  });
  return canvas;
}

/** Folded sine waves: sharp peaks, soft valleys. Roughly -1 to 1. */
function ridge(x: number, seed: number): number {
  let sum = 0;
  let size = 1;
  let frequency = 2.3;
  for (let i = 0; i < 6; i++) {
    sum += size * (1 - 2 * Math.abs(Math.sin(x * frequency * Math.PI + seed * (i + 1))));
    size *= 0.48;
    frequency *= 2.07;
  }
  return sum / 1.6;
}
