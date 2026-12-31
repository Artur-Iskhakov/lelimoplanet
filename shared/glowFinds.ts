// 🌗 Things to find on Glowside (docs/specs/glowside.md, slice 2b): six places on the dry seabed, two glow pearls at each.
// Pure data for both sides. The server only checks "is this player on the other side, near that pearl" and remembers the finds.
import { BURROWS, MOUND, nearAnyLife, type GlowCall, type GlowCallView } from './glowLife';
import { GLOWSIDE } from './glowside';

export const GLOW_PLACES = ['ripples', 'columns', 'salt', 'vent', 'pillows', 'nodules'] as const;
export type GlowPlace = (typeof GLOW_PLACES)[number];

/** Middle of each place (normal coordinates, all on the seabed) and what is solid there: circles [dx, dz, radius, height]. The first two are near a flip stone. */
export const PLACES: Record<GlowPlace, { x: number; z: number; solid: readonly (readonly [number, number, number, number])[] }> = {
  ripples: { x: 10, z: -178, solid: [] },
  columns: { x: 172, z: 30, solid: [[4.5, 0, 3.4, 9]] },
  salt: { x: -190, z: 20, solid: [[0, 0, 2.6, 2.4]] },
  vent: { x: 70, z: -235, solid: [[0, 0, 2.4, 11]] },
  pillows: { x: -50, z: -225, solid: [[0, 0, 3, 3.8]] },
  nodules: { x: 235, z: -40, solid: [[0, 0, 1.7, 2.5]] },
};
/** Being this near (m) to the middle = being at the place (its card is on the screen). */
export const PLACE_NEAR = 14;

/** Where the two pearls of a place lie, from its middle. */
const PEARL_AT = [[-6, 5], [7, -6]] as const;
/** The twelve pearls: number i belongs to place floor(i / 2). */
export const PEARLS: readonly { x: number; z: number; place: GlowPlace }[] = GLOW_PLACES.flatMap(place => PEARL_AT.map(([dx, dz]) => ({ x: PLACES[place].x + dx, z: PLACES[place].z + dz, place })));
/** The page picks a pearl up at PEARL_TAKE m; the server allows a little more (the position it knows is a moment old). */
export const PEARL_TAKE = 2.5, PEARL_REACH = 6;
/** Levi Coins for a pearl, once per pearl and player. */
export const PEARL_COINS = 5;

/** What a player has found (saved in the profile, deleted with the player). */
export interface GlowFinds { pearls: number[]; /** slice 3b: flowers opened, creatures met, Dr. Molly's call */ flowers?: number[]; seen?: number[]; call?: GlowCall }
/** …and what the page gets. */
export interface GlowFindsView { pearls: number[]; flowers: number[]; seen: number[]; call: GlowCallView }
export const foundAt = (f: { pearls: number[] } | undefined, place: GlowPlace) => (f?.pearls ?? []).filter(i => PEARLS[i]?.place === place).length;

/** The place whose middle is within `max` metres, or null. */
export function placeAt(x: number, z: number, max = PLACE_NEAR): GlowPlace | null {
  if (GLOWSIDE) for (const k of GLOW_PLACES) if (Math.hypot(PLACES[k].x - x, PLACES[k].z - z) <= max) return k;
  return null;
}
/** Could a circle of 7 m (the peek lens) show anything of a place from here? */
export const nearAnyPlace = (x: number, z: number) => GLOW_PLACES.some(k => Math.hypot(PLACES[k].x - x, PLACES[k].z - z) < 32) || nearAnyLife(x, z, 12);
/** Push a walker of radius r, whose feet are `up` metres above the ground, out of the solid things of the places (they are only on Glowside, so the page does it, not shared/world.ts). */
export function outOfPlaces(x: number, z: number, r: number, up = 0): { x: number; z: number } {
  for (const k of GLOW_PLACES) for (const [dx, dz, sr, top] of PLACES[k].solid) {
    if (up > top) continue;
    const cx = PLACES[k].x + dx, cz = PLACES[k].z + dz, d = Math.hypot(x - cx, z - cz), min = sr + r;
    if (d < min) { const ux = d > 1e-4 ? (x - cx) / d : 1, uz = d > 1e-4 ? (z - cz) / d : 0; x = cx + ux * min; z = cz + uz * min; }
  }
  for (const b of BURROWS) if (up <= MOUND.h) { const d = Math.hypot(x - b.x, z - b.z), min = MOUND.r + r; if (d < min) { const ux = d > 1e-4 ? (x - b.x) / d : 1, uz = d > 1e-4 ? (z - b.z) / d : 0; x = b.x + ux * min; z = b.z + uz * min; } }
  return { x, z };
}
