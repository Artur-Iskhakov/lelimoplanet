// three.js draws a random UUID (4 Math.random calls) for every object, geometry and material it creates. The perf merges
// (merge.ts, culledInstances.ts, terrain tiles) create extra objects while the page starts, BEFORE main.ts rolls a new
// player's suit colour; those extra draws can shift that roll in the seeded test runs. The golden screenshots therefore pin the
// suit (localStorage 'leo.suit' = 3) instead of relying on the roll. Inside quietRandom() the draws come from a private
// generator, so the page's own random stream (particles, grass, rocks) is not disturbed by them.
let q = 0x2f6b1e3d;
const quiet = () => {
  q = (q + 0x6d2b79f5) | 0;
  let t = Math.imul(q ^ (q >>> 15), 1 | q);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function quietRandom<T>(fn: () => T): T {
  const page = Math.random;
  Math.random = quiet;
  try { return fn(); } finally { Math.random = page; }
}
