import type { Spring } from "./spring";

const MAX_FRAME = 0.05;

interface Animation {
  springs: Spring[];
  apply: () => void;
}

const running = new Set<Animation>();
let last = 0;

/**
 * Ties springs to the function that draws them. Call the returned function after
 * changing a target; frames stop by themselves once everything has settled.
 */
export function animate(springs: Spring[], apply: () => void): () => void {
  const animation = { springs, apply };
  return () => {
    if (!running.size) {
      last = performance.now();
      requestAnimationFrame(frame);
    }
    running.add(animation);
  };
}

function frame(now: number): void {
  const dt = Math.min(MAX_FRAME, Math.max(0, now - last) / 1000);
  last = now;
  running.forEach((a) => {
    a.springs.forEach((s) => s.step(dt));
    a.apply();
    if (a.springs.every((s) => s.settled)) running.delete(a);
  });
  if (running.size) requestAnimationFrame(frame);
}
