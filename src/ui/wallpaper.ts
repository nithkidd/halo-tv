import { newCanvas } from "../engine/glass";
import autumn from "../photos/autumn.jpg";

interface Palette {
  name: string;
  /** Top to horizon. */
  sky: [string, string, string, string];
  /** Red, green, blue of the light: its middle, its ring and its glow. */
  light: [string, string, string];
  /** Top and foot of each ridge, far to near. */
  ridges: [string, string][];
}

const drawn: Palette[] = [
  {
    name: "Dusk",
    sky: ["#16264f", "#4a4f8c", "#c8708a", "#ffb98a"],
    light: ["255, 238, 200", "255, 214, 160", "255, 170, 130"],
    ridges: [["#b9708f", "#d98f94"], ["#80538a", "#a9688f"], ["#4f3f78", "#75508a"], ["#2e2d5c", "#46407a"], ["#151a3a", "#252a58"]],
  },
  {
    name: "Night",
    sky: ["#040817", "#0c1738", "#1f3566", "#47669c"],
    light: ["236, 243, 255", "168, 194, 240", "96, 132, 200"],
    ridges: [["#34507f", "#48689a"], ["#263d68", "#36537f"], ["#1a2c50", "#273f67"], ["#101d39", "#1a2c4e"], ["#070e20", "#0e1a33"]],
  },
  {
    name: "Morning",
    sky: ["#2f6cad", "#6fa6d6", "#f2c9b6", "#ffe6c2"],
    light: ["255, 252, 236", "255, 236, 196", "255, 214, 170"],
    ridges: [["#a7b6d2", "#d3cbd4"], ["#7f97bd", "#a9b4cc"], ["#577399", "#7f97b6"], ["#36527a", "#54729a"], ["#1b3154", "#2e4a72"]],
  },
  {
    name: "Forest",
    sky: ["#0d2b33", "#2b615c", "#8fae7f", "#ecd9a0"],
    light: ["255, 248, 214", "250, 230, 164", "220, 200, 130"],
    ridges: [["#7fa07f", "#a9bd8e"], ["#547f6c", "#7a9c7b"], ["#34604f", "#4f7f66"], ["#1d4238", "#2f5c4b"], ["#0c241f", "#183a31"]],
  },
  {
    name: "Graphite",
    sky: ["#15171c", "#343840", "#6d727c", "#a9adb5"],
    light: ["250, 250, 252", "214, 218, 226", "160, 166, 178"],
    ridges: [["#7c818b", "#959aa3"], ["#5c616b", "#747983"], ["#40444d", "#565b65"], ["#282b32", "#3a3e47"], ["#131519", "#20232a"]],
  },
];

/** Detail for the glass to bend, as in Apple's own pictures. */
const photos = [{ name: "Autumn", url: autumn, image: undefined as HTMLImageElement | undefined }];

export const wallpapers: { name: string }[] = [...drawn, ...photos];

/** Loads the wallpaper if it is a photo; drawWallpaper needs that first. */
export async function wallpaperReady(name: string): Promise<void> {
  const photo = photos.find((p) => p.name === name);
  if (!photo || photo.image) return;
  const image = new Image();
  image.src = photo.url;
  await image.decode();
  photo.image = image;
}

/** A photo, or mountain ridges drawn in code. */
export function drawWallpaper(name = "", width = 1920): HTMLCanvasElement {
  const W = 1920;
  const H = 1080;
  const { canvas, ctx } = newCanvas(width, (width * H) / W);
  ctx.scale(width / W, width / W);
  const image = photos.find((p) => p.name === name)?.image;
  if (image) {
    ctx.drawImage(image, 0, 0, W, H);
    return canvas;
  }
  const { sky: colors, light, ridges } = drawn.find((w) => w.name === name) || drawn[0]!;

  const sky = ctx.createLinearGradient(0, 0, 0, 800);
  [0, 0.4, 0.7, 1].forEach((at, i) => sky.addColorStop(at, colors[i]!));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const sun = ctx.createRadialGradient(1330, 610, 0, 1330, 610, 620);
  sun.addColorStop(0, `rgba(${light[0]}, 0.95)`);
  sun.addColorStop(0.09, `rgba(${light[1]}, 0.6)`);
  sun.addColorStop(1, `rgba(${light[2]}, 0)`);
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);

  // Far to near: lower, darker, rougher.
  const shapes: [number, number, number][] = [[600, 60, 1.3], [680, 85, 2.1], [770, 95, 3.7], [870, 85, 5.2], [980, 70, 7.9]];
  shapes.forEach(([base, height, seed], i) => {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) ctx.lineTo(x, base - height * ridge(x / W, seed));
    ctx.lineTo(W, H);
    const fill = ctx.createLinearGradient(0, base - height, 0, base + 190);
    fill.addColorStop(0, ridges[i]![0]);
    fill.addColorStop(1, ridges[i]![1]);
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
