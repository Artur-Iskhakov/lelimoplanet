// 🪐 Planets: Leo Planet (home, around 0,0) and Nova — a second, alien planet far away on the same map (around x = 1200).
// Teams fly there in their own rocket (from their Landing Pad, for rocket fuel) and can build colonies there.
import { WORLD_LIMIT } from './config';
import { GLOW_DX, homeX, inGlow } from './glowside';

export const NOVA = {
  id: 1, name: 'Libi Planet', x: 1200, z: 0,
  /** island radius, grid half-size, how far players may go */
  r: 140, half: 190, limit: 176,
  /** the spaceport in the middle: safe, no building, rockets home */
  portR: 14,
  /** lower gravity: you jump higher! */
  gravity: 0.6,
};
export const PLANET_NAMES = ['Leo Planet', 'Libi Planet'] as const; // the second planet was named by Lev
/** 🚩 A team's colony on Libi Planet grows in 3 stages (counted from its working buildings there). Rewards go to every player once per stage. */
export const LIBI_STAGES = [
  { n: 1, name: 'Outpost', icon: '⛺', reward: 100, need: 'a Habitat Dome on Libi Planet', habitats: 1, buildings: 1, has: undefined },
  { n: 2, name: 'Town', icon: '🏘️', reward: 150, need: '8 buildings on Libi with 2 Habitat Domes and a Crystal Refinery', habitats: 2, buildings: 8, has: 'refinery' },
  { n: 3, name: 'City', icon: '🏙️', reward: 300, need: '20 buildings on Libi with 3 Habitat Domes and a Cargo Launcher', habitats: 3, buildings: 20, has: 'cargo' },
] as const;
/** The colony stage (0 = none) of a team from the types of its WORKING buildings on Libi Planet. */
export function libiStage(types: string[]): number {
  const n = (t: string) => types.filter(x => x === t).length;
  let s = 0;
  for (const st of LIBI_STAGES) { if (n('habitat') >= st.habitats && types.length >= st.buildings && (!st.has || n(st.has) >= 1)) s = st.n; else break; }
  return s;
}
/** a Cargo Launcher ships this much (ore + ice + fuel) home every 30 s */
export const CARGO_LOAD = 8;
/** Rocket fuel for one flight to Nova (the flight home is free). */
export const FLY_FUEL = 5;

export const onNova = (x: number) => x > 700;
export const planetOf = (x: number) => (onNova(x) ? 1 : 0);
export const gravityAt = (x: number) => (onNova(x) ? NOVA.gravity : 1);
/** Inside the playable area of the planet at this spot (minus a margin). */
export function inBounds(x: number, z: number, margin = 0) {
  if (onNova(x)) return Math.abs(x - NOVA.x) <= NOVA.limit - margin && Math.abs(z - NOVA.z) <= NOVA.limit - margin;
  return Math.abs(homeX(x)) <= WORLD_LIMIT - margin && Math.abs(z) <= WORLD_LIMIT - margin;
}
/** Keep a position inside its planet's playable area. */
export function clampBounds(x: number, z: number): [number, number] {
  if (onNova(x)) return [Math.max(NOVA.x - NOVA.limit, Math.min(NOVA.x + NOVA.limit, x)), Math.max(-NOVA.limit, Math.min(NOVA.limit, z))];
  if (inGlow(x)) { const [hx, hz] = clampBounds(homeX(x), z); return [hx + GLOW_DX, hz]; } // 🌗 the same area, seen from the other side
  return [Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, x)), Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, z))];
}
/** Distance from the planet's centre (the plaza on Leo Planet, the spaceport on Nova). */
export const fromCentre = (x: number, z: number) => (onNova(x) ? Math.hypot(x - NOVA.x, z - NOVA.z) : Math.hypot(x, z));
