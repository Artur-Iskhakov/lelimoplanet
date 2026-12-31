import { WORLD_SEED, ISLAND_RADIUS, PLAZA_RADIUS, SHOP_POS, LAB_SCALE, labWorld, VOLCANO, ICE } from './config';
import { mulberry32 } from './rng';
import { NOVA, inBounds } from './planets';
import { onToy } from './toymoon';
import { PLAZA_SOLIDS, POD_POS } from './plaza';
import { heightAt, slopeAt, biomeAt, oldHeightAt, oldSlopeAt } from './terrain';
import { ARCH_LEGS, NEW_LANDS, SHORE_ROCKS, TIDE_BIOME, onTide } from './shore';

export type DecoKind = 'tree' | 'pine' | 'rock' | 'crystal' | 'obsidian' | 'icespike' | 'arch';
export interface Deco { kind: DecoKind; x: number; z: number; y: number; r: number; s: number; rot: number; biome: number; }

/** Static decorations — identical on server and client because they come from the same seed. */
export const decorations: Deco[] = [];
/** Crystal groves: homes of Rocko guardians and crystal pickups. */
export const groves: { x: number; z: number }[] = [];

function landOk(x: number, z: number, minH = 0.8, maxSlope = 0.9) {
  const d = Math.hypot(x, z);
  if (d < PLAZA_RADIUS + 6) return false;
  if (d > ISLAND_RADIUS + 5) return false;
  return oldHeightAt(x, z) > minH && oldSlopeAt(x, z) < maxSlope; // the old world's ground: see oldGrid in terrain.ts
}

{
  const rnd = mulberry32(WORLD_SEED);
  const R = ISLAND_RADIUS;
  // trees
  for (let k = 0; k < 900; k++) {
    const x = (rnd() * 2 - 1) * R, z = (rnd() * 2 - 1) * R;
    if (!landOk(x, z, 1.2, 0.7)) continue;
    const biome = biomeAt(x, z);
    if (biome === 2 && rnd() < 0.85) continue; // dunes: few trees
    const kind: DecoKind = biome === 1 ? (rnd() < 0.8 ? 'tree' : 'pine') : (oldHeightAt(x, z) > 12 || rnd() < 0.35 ? 'pine' : 'tree');
    const s = 0.8 + rnd() * 0.8;
    decorations.push({ kind, x, z, y: heightAt(x, z), r: 0.55 * s, s, rot: rnd() * Math.PI * 2, biome });
  }
  // rocks
  for (let k = 0; k < 260; k++) {
    const x = (rnd() * 2 - 1) * R, z = (rnd() * 2 - 1) * R;
    if (!landOk(x, z, 0.3, 1.5)) continue;
    const s = 0.6 + rnd() * rnd() * 3;
    decorations.push({ kind: 'rock', x, z, y: heightAt(x, z), r: 0.9 * s, s, rot: rnd() * Math.PI * 2, biome: biomeAt(x, z) });
  }
  // crystal groves
  let tries = 0;
  while (groves.length < 5 && tries++ < 500) {
    const a = rnd() * Math.PI * 2, dist = 55 + rnd() * 80;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
    if (!landOk(x, z, 1.5, 0.6)) continue;
    if (groves.some(g => Math.hypot(g.x - x, g.z - z) < 60)) continue;
    groves.push({ x, z });
    for (let c = 0; c < 6; c++) {
      const ca = rnd() * Math.PI * 2, cd = 4 + rnd() * 5;
      const cx = x + Math.cos(ca) * cd, cz = z + Math.sin(ca) * cd;
      const s = 0.8 + rnd() * 1.4;
      decorations.push({ kind: 'crystal', x: cx, z: cz, y: heightAt(cx, cz), r: 0.5 * s, s, rot: rnd() * Math.PI * 2, biome: biomeAt(cx, cz) });
    }
  }
}

/** Camps of the rival astronaut crews (index = crew id). */
export const camps: { x: number; z: number }[] = [];
{
  const rnd = mulberry32(WORLD_SEED + 555);
  const angles = [0.6, 2.7, 4.6];
  for (let c = 0; c < 3; c++) {
    let done = false;
    for (let k = 0; k < 400 && !done; k++) {
      const a = angles[c] + (rnd() - 0.5) * 0.8, d = 70 + rnd() * 45;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!landOk(x, z, 1.5, 0.45) || groves.some(g => Math.hypot(g.x - x, g.z - z) < 25)) continue;
      camps.push({ x, z }); done = true;
    }
    if (!done) camps.push({ x: Math.cos(angles[c]) * 60, z: Math.sin(angles[c]) * 60 });
  }
}

// Decorations of the new lands (own random stream so the main island stays the same).
{
  const rnd = mulberry32(WORLD_SEED + 777);
  const ring = (c: { x: number; z: number; r: number }, minR: number) => {
    const a = rnd() * Math.PI * 2, d = minR + Math.sqrt(rnd()) * (c.r - 14 - minR);
    return { x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d };
  };
  const put = (kind: DecoKind, x: number, z: number, s: number, rr: number) =>
    decorations.push({ kind, x, z, y: heightAt(x, z), r: rr * s, s, rot: rnd() * Math.PI * 2, biome: biomeAt(x, z) });
  for (let k = 0; k < 70; k++) { const p = ring(VOLCANO, 16); if (heightAt(p.x, p.z) > 1 && slopeAt(p.x, p.z) < 1.4) put('rock', p.x, p.z, 0.7 + rnd() * 1.8, 0.9); }
  for (let k = 0; k < 30; k++) { const p = ring(VOLCANO, 18); if (heightAt(p.x, p.z) > 1 && slopeAt(p.x, p.z) < 1.2) put('obsidian', p.x, p.z, 0.8 + rnd() * 1.2, 0.5); }
  for (let k = 0; k < 90; k++) { const p = ring(ICE, 0); if (heightAt(p.x, p.z) > 1.2 && slopeAt(p.x, p.z) < 0.8) put('pine', p.x, p.z, 0.8 + rnd() * 0.9, 0.55); }
  for (let k = 0; k < 45; k++) { const p = ring(ICE, 0); if (heightAt(p.x, p.z) > 0.5 && slopeAt(p.x, p.z) < 1.2) put('icespike', p.x, p.z, 0.8 + rnd() * 1.6, 0.6); }
  for (let k = 0; k < 5; k++) { const p = ring(ICE, 10); if (heightAt(p.x, p.z) > 1) put('arch', p.x, p.z, 1 + rnd() * 0.6, 0); }
}
// 🪐 Nova: crystal spires, red rocks and stone arches (own random stream)
{
  const rnd = mulberry32(WORLD_SEED + 4242);
  const spot = (minR: number) => { const a = rnd() * Math.PI * 2, d = minR + Math.sqrt(rnd()) * (NOVA.r - 16 - minR); return { x: NOVA.x + Math.cos(a) * d, z: NOVA.z + Math.sin(a) * d }; };
  const put = (kind: DecoKind, x: number, z: number, s: number, rr: number) =>
    decorations.push({ kind, x, z, y: heightAt(x, z), r: rr * s, s, rot: rnd() * Math.PI * 2, biome: 5 });
  for (let k = 0; k < 120; k++) { const p = spot(NOVA.portR + 12); if (heightAt(p.x, p.z) > 1 && slopeAt(p.x, p.z) < 0.9) put('crystal', p.x, p.z, 0.8 + rnd() * 1.6, 0.5); }
  for (let k = 0; k < 90; k++) { const p = spot(NOVA.portR + 12); if (heightAt(p.x, p.z) > 1 && slopeAt(p.x, p.z) < 1.3) put('rock', p.x, p.z, 0.7 + rnd() * 1.8, 0.9); }
  for (let k = 0; k < 6; k++) { const p = spot(30); if (heightAt(p.x, p.z) > 1) put('arch', p.x, p.z, 1 + rnd() * 0.6, 0); }
}
// 🐚 Tide Shore: its rocks (places from shared/shore.ts, random stream WORLD_SEED + 888). The Sea Arch is client art;
// its two legs are solid (below) but it is not a decoration.
if (NEW_LANDS) for (const q of SHORE_ROCKS) decorations.push({ kind: 'rock', x: q.x, z: q.z, y: heightAt(q.x, q.z), r: q.r, s: q.s, rot: q.rot, biome: TIDE_BIOME });

/** Solid circles for collision: decorations + shop kiosk pillars. */
export const solids: { x: number; z: number; r: number }[] = decorations.filter(d => d.r > 0).map(d => ({ x: d.x, z: d.z, r: d.r }));
for (let k = 0; k < 6; k++) {
  const a = (k / 6) * Math.PI * 2;
  solids.push({ x: SHOP_POS.x + Math.cos(a) * 3.6, z: SHOP_POS.z + Math.sin(a) * 3.6, r: 0.35 });
}
solids.push({ x: SHOP_POS.x, z: SHOP_POS.z, r: 1.3 }); // counter in the middle
solids.push({ x: POD_POS.x, z: POD_POS.z, r: 1.6 });  // landing pod
solids.push(...PLAZA_SOLIDS);                          // VS-05: pylons, safe-zone bollards, crates, charger, solar posts
// Molly Institute (VS-06): body, two glass wings and the airlock chamber; the steps in front stay walkable
export const INSTITUTE_SOLIDS: { lx: number; lz: number; r: number }[] = [
  { lx: -3.2, lz: 0.8, r: 3.4 }, { lx: 0, lz: 0.8, r: 3.4 }, { lx: 3.2, lz: 0.8, r: 3.4 },
  { lx: -6.6, lz: 0, r: 2.6 }, { lx: 6.6, lz: 0, r: 2.6 }, { lx: 0, lz: 5.0, r: 1.6 },
];
for (const c of INSTITUTE_SOLIDS) solids.push({ ...labWorld(c.lx, c.lz), r: c.r * LAB_SCALE });
for (const c of camps) solids.push({ x: c.x, z: c.z, r: 2.2 });   // crew camp domes
solids.push({ x: NOVA.x, z: NOVA.z - 6, r: 2.4 });                // the rocket at the Nova spaceport
if (NEW_LANDS) solids.push(...ARCH_LEGS); // 🐚 the legs of the Sea Arch (the shore rocks are decorations)

const CELL = 8;
const grid = new Map<number, number[]>();
const key = (cx: number, cz: number) => (cx + 1000) * 4096 + (cz + 1000);
solids.forEach((s, idx) => {
  const cx = Math.floor(s.x / CELL), cz = Math.floor(s.z / CELL);
  const k = key(cx, cz);
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k)!.push(idx);
});

// Dynamic solids (player-built modules), kept in their own grid so they can be added and removed.
const dyn = new Map<number, { x: number; z: number; r: number }[]>();
const dynGrid = new Map<number, Set<number>>();
export function setDynamicSolids(id: number, circles: { x: number; z: number; r: number }[] | null) {
  const old = dyn.get(id);
  if (old) for (const c of old) dynGrid.get(key(Math.floor(c.x / CELL), Math.floor(c.z / CELL)))?.delete(id);
  dyn.delete(id);
  if (!circles?.length) return;
  dyn.set(id, circles);
  for (const c of circles) {
    const k = key(Math.floor(c.x / CELL), Math.floor(c.z / CELL));
    if (!dynGrid.has(k)) dynGrid.set(k, new Set());
    dynGrid.get(k)!.add(id);
  }
}

function push(x: number, z: number, radius: number, s: { x: number; z: number; r: number }) {
  const ox = x - s.x, oz = z - s.z;
  const min = s.r + radius;
  const d2 = ox * ox + oz * oz;
  if (d2 < min * min && d2 > 1e-6) { const d = Math.sqrt(d2); return { x: s.x + (ox / d) * min, z: s.z + (oz / d) * min }; }
  return null;
}

/** Push a circle (x,z,radius) out of all solids. Returns the corrected position. */
/** 🚪 Gates: the client lets its own team (and allies) walk through them (the server never asks). */
let passable: ((id: number) => boolean) | null = null;
export function setPassable(f: ((id: number) => boolean) | null) { passable = f; }

export function resolveCollision(x: number, z: number, radius: number): { x: number; z: number } {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const k = key(cx + dx, cz + dz);
    const list = grid.get(k);
    if (list) for (const i of list) { const p = push(x, z, radius, solids[i]); if (p) { x = p.x; z = p.z; } }
    const dl = dynGrid.get(k);
    if (dl) for (const id of dl) if (!passable?.(id)) for (const c of dyn.get(id) ?? []) { const p = push(x, z, radius, c); if (p) { x = p.x; z = p.z; } }
  }
  return { x, z };
}

export function isSpawnable(x: number, z: number) {
  if (!inBounds(x, z, 6)) return false;
  if (onToy(x, z)) return false; // 🧸 Toy Moon: no bots, no coins — only the play stations
  if (onTide(x, z)) return false; // 🐚 Tide Shore is safe land: nothing spawns there (its own coins: server/world/items.ts)
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < 15) return false; // not in the crater
  // the old world's ground: the new land bridge is no spawn place, and seeded placements (deposits) never move
  if (oldHeightAt(x, z) < 0.6 || oldSlopeAt(x, z) > 0.8) return false;
  const p = resolveCollision(x, z, 0.8);
  return Math.abs(p.x - x) < 1e-3 && Math.abs(p.z - z) < 1e-3;
}
