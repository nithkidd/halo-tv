/** Physical channels closer than this are the same station; on a cable they lie at least 112 apart. */
const NEAR = 40;

/**
 * The number each station has in the owner's lists (my-channels.json and my-order.json), found by
 * its physical channel, as every TV numbers the same cable its own way. Stations not in the lists
 * come after them. On another cable or antenna, stations keep the TV's own numbers.
 */
export function stations(list: { major: number; ptc?: number }[], mine: Record<string, number>): number[] {
  const numbers = Object.keys(mine).map(Number);
  const pairs: { at: number; number: number; off: number }[] = [];
  list.forEach(({ ptc }, at) => {
    if (!ptc) return;
    for (const number of numbers) {
      const off = Math.abs(mine[number]! - ptc);
      if (off < NEAR) pairs.push({ at, number, off });
    }
  });
  const found: number[] = [];
  const taken = new Set<number>();
  for (const { at, number } of pairs.sort((a, b) => a.off - b.off)) {
    if (found[at] || taken.has(number)) continue;
    found[at] = number;
    taken.add(number);
  }
  if (!taken.size || taken.size < list.length / 2) return list.map((c) => c.major);
  let last = Math.max(...numbers);
  return list.map((_, at) => found[at] || ++last);
}
