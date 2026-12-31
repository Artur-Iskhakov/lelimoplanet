import { WORLD_HALF, GRID_STEP, ISLAND_RADIUS, PLAZA_RADIUS, PLAZA_HEIGHT, WORLD_SEED, VOLCANO, ICE } from './config';
import { fbm, smoothstep, lerp, valueNoise } from './rng';
import { NOVA, onNova } from './planets';
import { TOY } from './toymoon';
import { GLOW_BIOME, GLOW_NAME, homeX, inGlow } from './glowside';
import { NEW_LANDS, TIDE, TIDE_BIOME, bridgeDist, onTide, tideHeight } from './shore';
export { tideHeight } from './shore';

/** Biomes: 0 Mint Meadows, 1 Violet Woods, 2 Sunny Dunes, 3 Volcano, 4 Ice Caves */
/** 5 = the planet Nova, 6 = Tide Shore (only when NEW_LANDS is on), 7 = the other side (only when GLOWSIDE is on) */
export const BIOME_NAMES = ['Mint Meadows', 'Violet Woods', 'Sunny Dunes', 'Volcano', 'Ice Caves', 'Libi Planet', 'Tide Shore', GLOW_NAME];
export function biomeAt(x: number, z: number): number {
  if (onNova(x)) return 5;
  if (inGlow(x)) return GLOW_BIOME;
  if (onTide(x, z)) return TIDE_BIOME;
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r + 6) return 3;
  if (Math.hypot(x - ICE.x, z - ICE.z) < ICE.r + 6) return 4;
  const v = valueNoise(x * 0.008 + 50, z * 0.008 - 20, WORLD_SEED + 7);
  if (v > 0.62) return 1;
  if (v < 0.3) return 2;
  return 0;
}

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz)));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/** Volcano cone with a crater (lava lake inside). */
export function volcanoHeight(x: number, z: number) {
  const d = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  const n = fbm(x * 0.05, z * 0.05, WORLD_SEED + 31, 3);
  const cone = (dd: number) => 3 + 42 * Math.pow(Math.max(0, 1 - dd / 60), 1.3);
  let h = cone(d) + (n - 0.5) * 3 * Math.min(1, d / 20);
  if (d < 13) { const rim = cone(13); h = 16.5 + Math.pow(d / 13, 2) * (rim - 16.5); }
  return lerp(h, -7, smoothstep(VOLCANO.r - 14, VOLCANO.r, d));
}

/** Ice plateau with frozen lakes (flat ice you can walk and slide on). */
export function iceHeight(x: number, z: number) {
  const d = Math.hypot(x - ICE.x, z - ICE.z);
  const n = fbm(x * 0.02, z * 0.02, WORLD_SEED + 41, 4);
  const ridge = 1 - Math.abs(fbm(x * 0.03, z * 0.03, WORLD_SEED + 43, 3) * 2 - 1);
  let h = 3 + (n - 0.45) * 12 + Math.pow(ridge, 3) * 16;
  const lake = valueNoise(x * 0.018 + 7, z * 0.018 - 3, WORLD_SEED + 47);
  if (lake > 0.64) h = lerp(h, 0.15, smoothstep(0.64, 0.72, lake)); // frozen lakes
  return lerp(h, -7, smoothstep(ICE.r - 14, ICE.r, d));
}

/** Is this a frozen lake (slippery, counts as water for pumps)? */
export function isIce(x: number, z: number) {
  return Math.hypot(x - ICE.x, z - ICE.z) < ICE.r - 10 && heightAt(x, z) < 0.35;
}

function bridge(x: number, z: number, to: { x: number; z: number; r: number }) {
  const len = Math.hypot(to.x, to.z), ux = to.x / len, uz = to.z / len;
  const ds = segDist(x, z, ux * (ISLAND_RADIUS - 25), uz * (ISLAND_RADIUS - 25), to.x - ux * to.r * 0.55, to.z - uz * to.r * 0.55);
  const h = 2.2 + (fbm(x * 0.04, z * 0.04, WORLD_SEED + 51, 2) - 0.5) * 2;
  return lerp(h, -7, smoothstep(6, 13, ds));
}

/** 🧸 Toy Moon: a small, flat, round playground island in the sea south of the main island. */
function toyHeight(x: number, z: number) {
  const d = Math.hypot(x - TOY.x, z - TOY.z);
  const wave = (fbm(x * 0.08, z * 0.08, WORLD_SEED + 61, 2) - 0.5) * 0.5 * smoothstep(TOY.r - 12, TOY.r - 2, d);
  return lerp(TOY.h + wave, -7, smoothstep(TOY.r - 3, TOY.r + 7, d));
}

/** 🐚 Tide Shore and its land bridge on top of the old world. Points outside the island and the bridge keep their exact old value. */
function withTide(h: number, x: number, z: number): number {
  if (bridgeDist(x, z) < 13.5) h = Math.max(h, bridge(x, z, TIDE));
  if (Math.hypot(x - TIDE.x, z - TIDE.z) < TIDE.r + 2) h = Math.max(h, tideHeight(x, z));
  return h;
}

function rawHeight(x: number, z: number): number {
  let h = islandHeight(x, z);
  if (Math.hypot(x - TOY.x, z - TOY.z) < TOY.r + 10) h = Math.max(h, toyHeight(x, z));
  h = Math.max(h, bridge(x, z, VOLCANO), bridge(x, z, ICE));
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.r + 2) h = Math.max(h, volcanoHeight(x, z));
  if (Math.hypot(x - ICE.x, z - ICE.z) < ICE.r + 2) h = Math.max(h, iceHeight(x, z));
  return h;
}

function islandHeight(x: number, z: number): number {
  const d = Math.hypot(x, z);
  const base = fbm(x * 0.011, z * 0.011, WORLD_SEED, 5);
  let h = (base - 0.4) * 20 + 4.5;
  // mountain ridges in a few areas
  const m = valueNoise(x * 0.005 + 10, z * 0.005 + 10, WORLD_SEED + 3);
  const ridge = 1 - Math.abs(fbm(x * 0.02, z * 0.02, WORLD_SEED + 9, 3) * 2 - 1);
  h += smoothstep(0.55, 0.85, m) * ridge * ridge * 30;
  // a couple of lakes
  const lake = valueNoise(x * 0.012 - 33, z * 0.012 + 71, WORLD_SEED + 13);
  h -= smoothstep(0.72, 0.9, lake) * 9;
  // island falloff to ocean
  const wobble = (valueNoise(Math.atan2(z, x) * 3 + 5, 0.5, WORLD_SEED + 21) - 0.5) * 24;
  const edge = smoothstep(ISLAND_RADIUS - 30 + wobble, ISLAND_RADIUS + wobble, d);
  h = lerp(h, -7, edge);
  // flatten the spawn plaza
  const p = smoothstep(PLAZA_RADIUS, PLAZA_RADIUS + 16, d);
  h = lerp(PLAZA_HEIGHT, h, p);
  return h;
}

export const GRID_N = Math.round((WORLD_HALF * 2) / GRID_STEP) + 1;
export const heightGrid = new Float32Array(GRID_N * GRID_N);
for (let j = 0; j < GRID_N; j++) {
  for (let i = 0; i < GRID_N; i++) {
    heightGrid[j * GRID_N + i] = rawHeight(-WORLD_HALF + i * GRID_STEP, -WORLD_HALF + j * GRID_STEP);
  }
}
/** The world before the new lands. Everything that was placed by a seeded "try a spot, skip it if it is no good" loop
 *  (trees, rocks, groves, camps, deposits) and the spawn rule ask THIS grid, so nothing of the old world moves when
 *  NEW_LANDS is turned on. With the switch off it is the same array as `heightGrid`. */
export const oldGrid = NEW_LANDS ? heightGrid.slice() : heightGrid;
if (NEW_LANDS) for (let j = 0; j < GRID_N; j++) for (let i = 0; i < GRID_N; i++) {
  const x = -WORLD_HALF + i * GRID_STEP, z = -WORLD_HALF + j * GRID_STEP;
  heightGrid[j * GRID_N + i] = withTide(oldGrid[j * GRID_N + i], x, z);
}

// ---------------- 🪐 Nova: red-purple crystal desert with mesas and craters, low gravity ----------------
export const NOVA_CRATERS = [{ x: -60, z: 40, r: 18, depth: 6 }, { x: 70, z: -50, r: 24, depth: 8 }, { x: 30, z: 85, r: 13, depth: 5 }, { x: -85, z: -60, r: 16, depth: 6 }, { x: 95, z: 30, r: 11, depth: 4 }];
function novaRaw(lx: number, lz: number): number {
  const d = Math.hypot(lx, lz);
  const n = fbm(lx * 0.012, lz * 0.012, WORLD_SEED + 101, 5);
  let h = (n - 0.4) * 14 + 4;
  const m = valueNoise(lx * 0.01 + 3, lz * 0.01 - 7, WORLD_SEED + 103); // terraced mesas
  if (m > 0.6) h = lerp(h, 10 + Math.floor(n * 3) * 3.5, smoothstep(0.6, 0.66, m));
  for (const c of NOVA_CRATERS) {
    const dc = Math.hypot(lx - c.x, lz - c.z);
    if (dc < c.r * 1.3) h += -(1 - smoothstep(0, c.r, dc)) * c.depth + smoothstep(c.r * 0.75, c.r, dc) * (1 - smoothstep(c.r, c.r * 1.3, dc)) * 2.5;
  }
  const wobble = (valueNoise(Math.atan2(lz, lx) * 3 + 9, 0.5, WORLD_SEED + 107) - 0.5) * 20;
  h = lerp(h, -7, smoothstep(NOVA.r - 25 + wobble, NOVA.r + wobble, d));
  return lerp(3, h, smoothstep(NOVA.portR, NOVA.portR + 14, d)); // the flat spaceport
}
export const NOVA_N = Math.round((NOVA.half * 2) / GRID_STEP) + 1;
export const novaGrid = new Float32Array(NOVA_N * NOVA_N);
for (let j = 0; j < NOVA_N; j++) for (let i = 0; i < NOVA_N; i++) novaGrid[j * NOVA_N + i] = novaRaw(-NOVA.half + i * GRID_STEP, -NOVA.half + j * GRID_STEP);

function sampleGrid(grid: Float32Array, n: number, half: number, x: number, z: number) {
  const gx = (x + half) / GRID_STEP, gz = (z + half) / GRID_STEP;
  const i = Math.max(0, Math.min(n - 2, Math.floor(gx)));
  const j = Math.max(0, Math.min(n - 2, Math.floor(gz)));
  const fx = Math.min(1, Math.max(0, gx - i)), fz = Math.min(1, Math.max(0, gz - j));
  const h00 = grid[j * n + i], h10 = grid[j * n + i + 1];
  const h01 = grid[(j + 1) * n + i], h11 = grid[(j + 1) * n + i + 1];
  // same diagonal split as three.js PlaneGeometry (a-b-d / b-c-d)
  if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
  return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
}

/** Ground height at any point (on either planet). Matches the rendered terrain triangles. */
export function heightAt(x: number, z: number): number {
  if (onNova(x)) return sampleGrid(novaGrid, NOVA_N, NOVA.half, x - NOVA.x, z - NOVA.z);
  return sampleGrid(heightGrid, GRID_N, WORLD_HALF, homeX(x), z); // 🌗 both sides stand on the same ground
}
export function slopeAt(x: number, z: number): number {
  const e = 1;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}
/** Height and slope of the world WITHOUT the new lands (see `oldGrid`). Equal to heightAt / slopeAt while NEW_LANDS is off. */
export function oldHeightAt(x: number, z: number): number {
  if (!NEW_LANDS || onNova(x)) return heightAt(x, z);
  return sampleGrid(oldGrid, GRID_N, WORLD_HALF, x, z);
}
export function oldSlopeAt(x: number, z: number): number {
  if (!NEW_LANDS) return slopeAt(x, z);
  return Math.hypot(oldHeightAt(x + 1, z) - oldHeightAt(x - 1, z), oldHeightAt(x, z + 1) - oldHeightAt(x, z - 1)) / 2;
}
