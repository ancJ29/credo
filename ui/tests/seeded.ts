/** A seeded stream of colours (mulberry32), the same on every run. */
export function seeded(seed: number, count: number) {
  let state = seed;
  return Array.from({ length: count }, () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const unit = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return `#${Math.floor(unit * 0x1000000)
      .toString(16)
      .padStart(6, '0')}`;
  });
}
