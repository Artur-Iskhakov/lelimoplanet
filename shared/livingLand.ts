// 🌱 Living land (docs/specs/living-land.md): which ground is asleep and what the buildings wake up. Looks only: nothing here
// is saved or sent, every client works it out from the buildings it already knows, so everybody sees the same land.
import { ISLAND_RADIUS, VOLCANO } from './config';
import { computePowerTeams, greenhouseGrowth, isBroken, MODULE_BY_ID, POWER_RANGE, type Placed, type TeamOf } from './buildings';
import { DEPOSITS, DEPOSIT_RADIUS } from './resources';
import { biomeAt, heightAt, slopeAt } from './terrain';
import { onNova } from './planets';
import { onToy } from './toymoon';
import { smoothstep, valueNoise } from './rng';
import { solids } from './world';

/** The ring round the plaza that always stays bare (STYLE_LOCK §Plaza). */
export const BARE_RING = 22;
export const AIR_RADIUS = 45, DAMP_RADIUS = 9;
/** a greenhouse without water or CO₂ nearby / with everything / with many greenhouses together */
export const LIFE_RADIUS = { poor: 11, full: 18, max: 26 };
/** a pump alone gives only a little grass */
export const DAMP_LIFE = 0.35;

/** Land that is bare until somebody wakes it: Mint Meadows and Sunny Dunes on the main island (Violet Woods has its own water). */
export function asleepAt(x: number, z: number) {
  if (onNova(x) || onToy(x, z) || Math.hypot(x, z) > ISLAND_RADIUS + 40) return false;
  const b = biomeAt(x, z);
  return b === 0 || b === 2;
}

export type PatchKind = 'air' | 'water' | 'life';
export interface Patch { id: number; kind: PatchKind; x: number; z: number; r: number; owner: string }
export interface Pond { id: number; x: number; z: number; r: number; /** water surface when full */ y: number; /** lowest ground under it */ low: number }

/** What every working machine wakes up. "Working" = not broken and powered BY DAY (like Planet Readiness), whatever the server says at night. */
export function landPatches(mods: Iterable<Placed>, teamOf: TeamOf): Patch[] {
  const day = [...mods].filter(m => !onNova(m.x)).map(m => ({ ...m })).sort((a, b) => a.id - b.id);
  computePowerTeams(day, teamOf, false);
  const works = day.filter(m => m.powered && !isBroken(m));
  const houses = works.filter(m => m.type === 'greenhouse');
  const out: Patch[] = [];
  for (const m of works) {
    const base = { id: m.id, x: m.x, z: m.z, owner: m.owner };
    if (m.type === 'oxygen') out.push({ ...base, kind: 'air', r: AIR_RADIUS });
    else if (m.type === 'pump') out.push({ ...base, kind: 'water', r: DAMP_RADIUS });
    else if (m.type === 'greenhouse') {
      const near = houses.filter(h => h !== m && Math.hypot(h.x - m.x, h.z - m.z) <= POWER_RANGE).length;
      const r = greenhouseGrowth(m, works).growth >= 1 ? LIFE_RADIUS.full : LIFE_RADIUS.poor;
      out.push({ ...base, kind: 'life', r: Math.min(LIFE_RADIUS.max, r + 2 * near) });
    }
  }
  return out;
}

/** How awake one patch makes a spot, 0..1 (soft, uneven edge). `r` = its reach right now (it grows while it wakes). */
export function patchAt(kind: PatchKind, px: number, pz: number, r: number, x: number, z: number) {
  if (r <= 0.05) return 0;
  const d = Math.hypot(x - px, z - pz);
  if (d >= r) return 0;
  const edge = r * (0.78 + 0.22 * valueNoise(x * 0.22, z * 0.22, 616));
  return (1 - smoothstep(kind === 'water' ? edge - 2 : edge * 0.6, edge, d)) * smoothstep(BARE_RING, BARE_RING + 3, Math.hypot(x, z)) * (kind === 'water' ? DAMP_LIFE : 1);
}

/** Awake 0..1 at a spot (the client keeps the same thing on a grid; this one is for tests and single spots). */
export function lifeAt(patches: Patch[], x: number, z: number) {
  if (!asleepAt(x, z)) return 1;
  let l = 0;
  for (const p of patches) if (p.kind !== 'air') l = Math.max(l, patchAt(p.kind, p.x, p.z, p.r, x, z));
  return l;
}

/** Clean air 0..1: every Oxygen Generator in reach filters away half of the dust that is left. `k` = how far a machine has started up. */
export function cleanAirAt(gens: Iterable<{ x: number; z: number; k: number }>, x: number, z: number) {
  let dust = 1;
  for (const g of gens) dust *= 1 - 0.52 * g.k * (1 - smoothstep(AIR_RADIUS * 0.6, AIR_RADIUS, Math.hypot(g.x - x, g.z - z)));
  return Math.min(1, (1 - dust) * 1.03);
}

/** A pond next to the pumps: pumps within 14 m of each other share one. It stands on the flattest free spot, never on a building. */
export function landPonds(patches: Patch[], mods: Iterable<Placed>): Pond[] {
  const pumps = patches.filter(p => p.kind === 'water').sort((a, b) => a.id - b.id), all = [...mods], used = new Set<number>();
  const out: Pond[] = [];
  for (const first of pumps) {
    if (used.has(first.id)) continue;
    const group = [first]; used.add(first.id);
    for (const g of group) for (const p of pumps) if (!used.has(p.id) && Math.hypot(p.x - g.x, p.z - g.z) <= POWER_RANGE) { used.add(p.id); group.push(p); }
    // only what can be in the way of this group (a pond is at most 3.6 m wide and 3.5 m off its pump)
    const near = (x: number, z: number) => group.some(p => Math.abs(p.x - x) < 24 && Math.abs(p.z - z) < 24);
    const mine = all.filter(m => near(m.x, m.z)), rocks = solids.filter(s => near(s.x, s.z)), ore = DEPOSITS.filter(s => near(s.x, s.z));
    let best: Pond | null = null, bestDiff = 1;
    for (let r = Math.min(3.6, 1.6 + 0.5 * group.length); r >= 1.5 && !best; r -= 0.7) for (const pump of group) for (const gap of [0.5, 2, 3.5]) for (let a = 0; a < 16; a++) {
      const d = MODULE_BY_ID.pump.radius + r + gap, x = pump.x + Math.cos(a / 8 * Math.PI) * d, z = pump.z + Math.sin(a / 8 * Math.PI) * d;
      if (mine.some(m => Math.hypot(m.x - x, m.z - z) < MODULE_BY_ID[m.type].radius + r + 0.3)) continue;
      if (rocks.some(s => Math.hypot(s.x - x, s.z - z) < s.r + r + 0.3) || ore.some(s => Math.hypot(s.x - x, s.z - z) < DEPOSIT_RADIUS + r)) continue;
      if (out.some(p => Math.hypot(p.x - x, p.z - z) < p.r + r + 1)) continue;
      if (biomeAt(x, z) > 2 || onToy(x, z) || Math.hypot(x, z) < BARE_RING + 2 + r || Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r || slopeAt(x, z) > 0.6) continue;
      let low = heightAt(x, z), high = low;
      for (let b = 0; b < 12; b++) { const h = heightAt(x + Math.cos(b / 6 * Math.PI) * r, z + Math.sin(b / 6 * Math.PI) * r); low = Math.min(low, h); high = Math.max(high, h); }
      if (low < 0.5 || high - low >= bestDiff) continue;
      best = { id: first.id, x, z, r, y: high + 0.1, low }; bestDiff = high - low;
    }
    if (best) out.push(best);
  }
  return out;
}
