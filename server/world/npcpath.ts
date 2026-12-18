// NPC movement around solid props, rocks and buildings. NPCs walk straight at their goal; only when that is blocked
// (a notch between plaza posts, a concave rock cluster) they ask for a short path on a 0.5 m grid and follow it.
import { inBounds } from '../../shared/planets';
import { heightAt } from '../../shared/terrain';
import { resolveCollision } from '../../shared/world';
import { DT } from './common';

const NPC_R = 0.5;          // collision radius of an NPC
const CELL = 0.5;           // path grid, metres (1 m misses gaps between rocks that an NPC fits through)
const WINDOW = 40;          // the search stays within this many metres of the NPC (x and z)
const MAX_NODES = 15_000;   // search budget (one stuck NPC, at most once per REPLAN_TICKS): a few ms
const STUCK_TICKS = 3;      // blocked this many ticks in a row -> look for a path
const REPLAN_TICKS = 40;    // at most one search per 2 s per NPC
const WAYPOINT_R = 0.8;

export interface NpcMove {
  x: number; z: number; vx: number; vz: number;
  /** waypoints x0, z0, x1, z1, ... (next first) and the goal they lead to */
  path?: number[]; pathGoal?: [number, number];
  stuck?: number; replanIn?: number;
}

const walkable = (x: number, z: number) => {
  if (!inBounds(x, z, 1) || heightAt(x, z) <= 0.2) return false;
  const p = resolveCollision(x, z, NPC_R);
  return Math.abs(p.x - x) < 1e-6 && Math.abs(p.z - z) < 1e-6;
};

/** A* on a CELL grid near (x, z) toward (gx, gz): waypoints [x0, z0, x1, z1, ...] to within `reach` of it, or a partial
 *  path to the reachable cell closest to it, or null. */
export function findPath(x: number, z: number, gx: number, gz: number, reach: number): number[] | null {
  const x0 = Math.floor((x - WINDOW) / CELL), z0 = Math.floor((z - WINDOW) / CELL);
  const w = Math.ceil((2 * WINDOW) / CELL) + 1, h = w;
  const N = w * h;
  const cx = (i: number) => (x0 + (i % w) + 0.5) * CELL, cz = (i: number) => (z0 + Math.floor(i / w) + 0.5) * CELL;
  const idx = (px: number, pz: number) => {
    const ix = Math.floor(px / CELL) - x0, iz = Math.floor(pz / CELL) - z0;
    return ix < 0 || iz < 0 || ix >= w || iz >= h ? -1 : iz * w + ix;
  };
  let start = idx(x, z); if (start < 0) return null;
  let lead: number[] = [];
  if (!walkable(cx(start), cz(start))) {
    // wedged in a gap narrower than itself (collision pushes one prop at a time): first step out to the nearest free cell
    let best = -1, bd = 2;
    const r = Math.ceil(2 / CELL), sx = start % w, sz = (start / w) | 0;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const ix = sx + dx, iz = sz + dz; if (ix < 0 || iz < 0 || ix >= w || iz >= h) continue;
      const j = iz * w + ix, d = Math.hypot(cx(j) - x, cz(j) - z);
      if (d < bd && walkable(cx(j), cz(j))) { bd = d; best = j; }
    }
    if (best < 0) return null;
    start = best; lead = [cx(best), cz(best)];
  }
  const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1);
  const state = new Uint8Array(N); // 0 unknown, 1 walkable, 2 blocked, 3 closed
  const heap: number[] = [], f = new Float32Array(N);
  const push = (i: number) => {
    heap.push(i); let k = heap.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (f[heap[p]] <= f[i]) break; heap[k] = heap[p]; k = p; }
    heap[k] = i;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      let k = 0;
      for (;;) {
        const a = 2 * k + 1, b = a + 1; let m = k, mv = f[last];
        if (a < heap.length && f[heap[a]] < mv) { m = a; mv = f[heap[a]]; }
        if (b < heap.length && f[heap[b]] < mv) m = b;
        if (m === k) break;
        heap[k] = heap[m]; k = m;
      }
      heap[k] = last;
    }
    return top;
  };
  const open = (i: number) => {
    if (state[i] === 0) state[i] = walkable(cx(i), cz(i)) ? 1 : 2;
    return state[i] === 1;
  };
  const hdist = (i: number) => Math.hypot(cx(i) - gx, cz(i) - gz);
  const trace = (i: number) => {
    const out: number[] = [];
    for (let k = i; k !== start && k >= 0; k = from[k]) out.push(cz(k), cx(k));
    return [...lead, ...out.reverse()];
  };
  g[start] = 0; f[start] = hdist(start); push(start);
  let seen = 0, best = start, bestH = hdist(start);
  while (heap.length && seen++ < MAX_NODES) {
    const i = pop();
    if (state[i] === 3) continue;
    state[i] = 3;
    const hi = hdist(i);
    if (hi <= reach) return trace(i);
    if (hi < bestH) { bestH = hi; best = i; }
    const ix = i % w, iz = (i / w) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = ix + dx, nz = iz + dz;
      if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
      const j = nz * w + nx;
      if (state[j] === 3 || !open(j)) continue;
      if (dx && dz && (!open(iz * w + nx) || !open(nz * w + ix))) continue; // no corner cutting
      const ng = g[i] + (dx && dz ? Math.SQRT2 : 1) * CELL;
      if (ng < g[j]) { g[j] = ng; from[j] = i; f[j] = ng + hdist(j); push(j); }
    }
  }
  // goal outside the window or the budget spent: the part of the way that gets closest (around the obstacle); the NPC
  // walks straight again from there and searches again if it is blocked again
  return best !== start && bestH < hdist(start) - 1 ? trace(best) : null;
}

/**
 * One NPC step toward (gx, gz) at `speed`, with collision. Straight while that makes progress; when blocked for a few
 * ticks (props, rocks, buildings, water) it finds a path around them and follows its waypoints (dropped when the goal moves more than 3 m).
 */
export function npcStep(n: NpcMove, gx: number, gz: number, speed: number, reach = 3): { x: number; z: number } {
  if (n.replanIn) n.replanIn--;
  if (n.path && n.pathGoal && Math.hypot(n.pathGoal[0] - gx, n.pathGoal[1] - gz) > 3) n.path = undefined;
  while (n.path?.length && Math.hypot(n.path[0] - n.x, n.path[1] - n.z) < WAYPOINT_R) n.path.splice(0, 2);
  if (n.path && !n.path.length) n.path = undefined;
  const tx = n.path ? n.path[0] : gx, tz = n.path ? n.path[1] : gz;
  const ox = tx - n.x, oz = tz - n.z, ol = Math.hypot(ox, oz);
  const mx = ol > 0.01 ? (ox / ol) * speed : 0, mz = ol > 0.01 ? (oz / ol) * speed : 0;
  let r = resolveCollision(n.x + (mx + n.vx) * DT, n.z + (mz + n.vz) * DT, NPC_R);
  if (heightAt(r.x, r.z) <= 0.2 || !inBounds(r.x, r.z)) r = { x: n.x, z: n.z }; // water or the world's edge: blocked too
  const gain = speed > 0 ? ((r.x - n.x) * mx + (r.z - n.z) * mz) / speed : 0;
  if (speed <= 0 || gain >= speed * DT * 0.3) { n.stuck = 0; return r; }
  n.stuck = (n.stuck ?? 0) + 1;
  if (n.stuck >= STUCK_TICKS && !n.replanIn) {
    n.replanIn = REPLAN_TICKS; n.stuck = 0;
    const p = findPath(n.x, n.z, gx, gz, reach);
    n.path = p?.length ? p : undefined; n.pathGoal = [gx, gz];
  }
  return r;
}
