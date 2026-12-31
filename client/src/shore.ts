// 🐚 Tide Shore on the client (docs/specs/glowside.md, slice 1): the Sea Arch, the pools, the shy animals, shells,
// footprints and ripples. Nothing here exists while the NEW_LANDS switch is off (WorldView never builds it).
//
// Two halves:
//   ShoreBrain — no graphics: the animals of THIS client (driven by the local player only, with the pure functions of
//                shared/shore.ts), what the player has found, and which `shore` messages still have to reach the server.
//   ShoreView  — the three.js side: 12 draw calls for the whole island (instanced or merged), no lights of its own.
//                The rocks are ordinary decorations (shared/world.ts), so they go through CulledInstances with all other rocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from '../../shared/terrain';
import { fbm, mulberry32 } from '../../shared/rng';
import {
  ARCH_LEGS, NEW_LANDS, POOL_WATER, SEA_ARCH, SHORE_ANIMALS, SHORE_CHEST, SHORE_CREATURES, SHORE_POOLS, SHORE_REACH, SHORE_ROCKS,
  SHORE_SHELLS, STILL_SPEED, SEEN_SECS, TIDE, TIDE_BIOME, flowerShowing, flowerStart, isShellWalker, poolAt, shellWalkPos, shellWalkShowing,
  shellWalkStart, stepPoolFlower, stepSeen, stepShellWalker, stepSideWalker, walkerPos, walkerShowing, walkerStart,
  type FlowerState, type Pt, type ShellWalkState, type ShoreKind, type ShoreView as ShoreState, type WalkerState,
} from '../../shared/shore';
import type { ClientMsg } from '../../shared/protocol';
import { sfx } from './audio';
import { isCalm } from './calm';
import { disposeTree } from './dispose';
import { PRESETS, type Engine, type Preset } from './engine';
import { ui } from './ui/store';

export { NEW_LANDS, landsMismatch, mismatchStep, shoreInvite } from '../../shared/shore';

// ---------------------------------------------------------------- rules of this client (pure)
/** a shell is picked up from this close (m); a shell-walker lets you this close to its place when it is back and you stand still */
export const SHELL_PICK = 1.6, WALKER_PICK = 2.2;
/** the arch counts (and echoes) when you are this close to the middle of its opening; the chest opens from this close */
export const ARCH_NEAR = 3.5, CHEST_NEAR = 2.2;
/** a pool is credited from this close to its middle (inside the server's SHORE_REACH) */
export const POOL_NEAR = SHORE_REACH - 0.3;
/** seconds between two `shore` messages (the server takes 2 a second), and before one that got no answer is sent again */
export const SEND_GAP = 0.55, RESEND_AFTER = 1.5;
/** a find is sent this many times; with no answer after the last one the server has said no (the player was too far): it is given up */
export const SEND_TRIES = 4;
/** footprints: one every FOOT_STEP m, gone after FOOT_SECS s (they fade over the last FOOT_FADE s) */
export const FOOT_STEP = 0.8, FOOT_SECS = 20, FOOT_FADE = 6;
export const RIPPLE_SECS = 1.4, RIPPLE_EVERY = 0.45;
const EPS = 1e-6;

export interface ShoreFound { kind: ShoreKind; i: number }
type ShoreMsg = Extract<ClientMsg, { t: 'shore' }>;
const key = (kind: ShoreKind, i: number) => `${kind}:${i}`;
/** Does the server's state already have this discovery? */
export function shoreHas(v: ShoreState | undefined | null, kind: ShoreKind, i: number) {
  if (!v) return false;
  return kind === 'pool' ? v.pools.includes(i) : kind === 'shell' ? v.shells.includes(i) : kind === 'seen' ? v.seen.includes(SHORE_ANIMALS[i]) : kind === 'arch' ? v.arch : v.chest;
}

/** Messages that still have to reach the server: at most one every SEND_GAP s, each one again after RESEND_AFTER s until `you.shore` has it.
 *  The server never says "no", it just does not save (the player ran more than SHORE_REACH away): after SEND_TRIES sends with no
 *  answer a find is given up and listed in `dropped`, so the shell or the sparkle can come back. */
export class ShoreOutbox {
  private wait = new Map<string, { kind: ShoreKind; i: number; at: number; tries: number }>();
  private last = -1e9;
  /** finds given up in the last `next()` call */
  dropped: ShoreFound[] = [];
  add(kind: ShoreKind, i: number) { if (!this.wait.has(key(kind, i))) this.wait.set(key(kind, i), { kind, i, at: -1e9, tries: 0 }); }
  has(kind: ShoreKind, i: number) { return this.wait.has(key(kind, i)); }
  get size() { return this.wait.size; }
  /** now = seconds on any steady clock. Returns the one message to send now, or null. */
  next(now: number, v: ShoreState | undefined | null): ShoreMsg | null {
    this.dropped = [];
    for (const [k, w] of this.wait) {
      if (shoreHas(v, w.kind, w.i)) this.wait.delete(k);
      else if (w.tries >= SEND_TRIES && now - w.at >= RESEND_AFTER - EPS) { this.wait.delete(k); this.dropped.push({ kind: w.kind, i: w.i }); }
    }
    if (now - this.last < SEND_GAP - EPS) return null;
    let pick: { kind: ShoreKind; i: number; at: number; tries: number } | null = null;
    for (const w of this.wait.values()) if (now - w.at >= RESEND_AFTER - EPS && (!pick || w.at < pick.at)) pick = w;
    if (!pick) return null;
    pick.at = this.last = now; pick.tries++;
    return { t: 'shore', kind: pick.kind, i: pick.i };
  }
}

export interface Footprint extends Pt { yaw: number; born: number }
export interface Ripple extends Pt { born: number }
/** What the brain needs to know about the LOCAL player each frame. Other players never come in here. */
export interface ShoreMe { x: number; z: number; /** m/s over the ground */ speed: number; /** feet on the ground */ grounded: boolean }

/** The animals of this client, the discoveries and the marks the player leaves. One instance per page. */
export class ShoreBrain {
  /** seconds this brain has run (its own clock: the animals, footprints and the outbox use it) */
  t = 0;
  readonly walkers = new Map<number, WalkerState>();
  readonly flowers = new Map<number, FlowerState>();
  readonly shellWalkers = new Map<number, ShellWalkState>();
  /** "looking at it" seconds per animal (index in SHORE_CREATURES) */
  readonly looking = new Float32Array(SHORE_CREATURES.length);
  /** found on this client (shown at once; the server's answer comes in `you.shore`) */
  private local = new Set<string>();
  /** pools whose animal was seen from too far for the server: credited when the player comes to the water */
  private poolWant = new Set<number>();
  readonly outbox = new ShoreOutbox();
  /** new discoveries of the last step */
  events: ShoreFound[] = [];
  /** true in the step the player walked in under the arch */
  archEnter = false;
  private underArch = false;
  /** pool the player stands in, or -1 */
  inPool = -1;
  near = false;
  footprints: Footprint[] = [];
  ripples: Ripple[] = [];
  /** how many footprints are kept (the quality preset sets it); 0 ripples = none */
  maxPrints = 32; maxRipples = 12;
  private stepLeft = 0; private side = 1; private rippleT = 0;
  private lx = NaN; private lz = NaN;
  private view: ShoreState | null = null;

  constructor() {
    SHORE_CREATURES.forEach((c, i) => {
      if (c.kind === 'sidewalker') this.walkers.set(i, walkerStart());
      else if (c.kind === 'poolflower') this.flowers.set(i, flowerStart());
      else if (c.kind === 'shellwalker') this.shellWalkers.set(i, shellWalkStart());
    });
  }

  /** found by this player (told by the server, or just now on this client) */
  has(kind: ShoreKind, i: number) { return this.local.has(key(kind, i)) || shoreHas(this.view, kind, i); }
  /** where animal `i` is right now */
  posOf(i: number): Pt {
    const c = SHORE_CREATURES[i];
    if (c.kind === 'sidewalker') return walkerPos(c, this.walkers.get(i)!, this.t);
    if (c.kind === 'shellwalker') return shellWalkPos(c, this.shellWalkers.get(i)!);
    return c;
  }
  private find(kind: ShoreKind, i: number) {
    if (this.has(kind, i)) return;
    this.local.add(key(kind, i)); this.outbox.add(kind, i); this.events.push({ kind, i });
  }

  /** One frame. `me` is the local player; `view` is `you.shore` from the server. */
  step(dt: number, me: ShoreMe, view: ShoreState | undefined | null) {
    this.t += dt; this.view = view ?? null;
    this.events = []; this.archEnter = false;
    const { x: px, z: pz, speed } = me;
    this.near = NEW_LANDS && Math.hypot(px - TIDE.x, pz - TIDE.z) < TIDE.r + 30;
    this.footprints = this.footprints.filter(f => this.t - f.born < FOOT_SECS);
    this.ripples = this.ripples.filter(r => this.t - r.born < RIPPLE_SECS);
    if (!this.near) { this.inPool = -1; this.underArch = false; this.lx = NaN; return; }
    this.inPool = poolAt(px, pz);

    // the animals
    SHORE_CREATURES.forEach((c, i) => {
      let showing = true;
      if (c.kind === 'sidewalker') {
        // it fears a runner near its patch of sand AND near the rock it hides at (else it would pop out while they still run about)
        const at = this.posOf(i), s = stepSideWalker(this.walkers.get(i)!, dt, Math.min(Math.hypot(at.x - px, at.z - pz), Math.hypot(c.x - px, c.z - pz)), speed);
        this.walkers.set(i, s); showing = walkerShowing(s);
      } else if (c.kind === 'poolflower') {
        const s = stepPoolFlower(this.flowers.get(i)!, dt, this.inPool === c.pool);
        this.flowers.set(i, s); showing = flowerShowing(s);
      } else if (c.kind === 'shellwalker') {
        const s = stepShellWalker(this.shellWalkers.get(i)!, dt, c, px, pz, speed);
        this.shellWalkers.set(i, s); showing = shellWalkShowing(s);
        if (showing && speed < STILL_SPEED && Math.hypot(c.x - px, c.z - pz) <= WALKER_PICK) this.find('shell', c.shell);
      }
      const at = this.posOf(i);
      const acc = stepSeen(this.looking[i], dt, Math.hypot(at.x - px, at.z - pz), speed, showing);
      this.looking[i] = acc;
      if (acc >= SEEN_SECS - EPS) {
        this.find('seen', SHORE_ANIMALS.indexOf(c.kind));
        if (c.pool >= 0 && !this.has('pool', c.pool)) this.poolWant.add(c.pool);
      }
    });
    for (const i of this.poolWant) {
      const p = SHORE_POOLS[i];
      if (this.has('pool', i)) this.poolWant.delete(i);
      else if (Math.hypot(p.x - px, p.z - pz) <= POOL_NEAR) { this.find('pool', i); this.poolWant.delete(i); }
    }
    // shells that lie still, the arch, the chest
    SHORE_SHELLS.forEach((s, i) => { if (!isShellWalker(i) && Math.hypot(s.x - px, s.z - pz) <= SHELL_PICK) this.find('shell', i); });
    const under = Math.hypot(SEA_ARCH.x - px, SEA_ARCH.z - pz) <= ARCH_NEAR;
    if (under && !this.underArch) { this.archEnter = true; this.find('arch', 0); }
    this.underArch = under;
    if (Math.hypot(SHORE_CHEST.x - px, SHORE_CHEST.z - pz) <= CHEST_NEAR) this.find('chest', 0);

    // the land answers: footprints in wet sand, ripples in a pool
    const moved = Number.isNaN(this.lx) ? 0 : Math.hypot(px - this.lx, pz - this.lz);
    if (me.grounded && moved > 0 && moved < 3) {
      const h = heightAt(px, pz);
      if (this.inPool >= 0 && h < 0.02) {
        this.rippleT -= dt;
        if (this.maxRipples > 0 && this.rippleT <= 0) { this.rippleT = RIPPLE_EVERY; this.ripples.push({ x: px, z: pz, born: this.t }); if (this.ripples.length > this.maxRipples) this.ripples.shift(); }
      } else if (h > 0.03 && h < 4.5 && Math.hypot(px - TIDE.x, pz - TIDE.z) < TIDE.r) {
        this.rippleT = 0; this.stepLeft -= moved;
        if (this.maxPrints > 0 && this.stepLeft <= 0) {
          this.stepLeft = FOOT_STEP; this.side = -this.side;
          const yaw = Math.atan2(px - this.lx, pz - this.lz);
          this.footprints.push({ x: px + Math.cos(yaw) * 0.16 * this.side, z: pz - Math.sin(yaw) * 0.16 * this.side, yaw, born: this.t });
          while (this.footprints.length > this.maxPrints) this.footprints.shift();
        }
      }
    }
    this.lx = px; this.lz = pz;
  }

  /** The `shore` message to send now, if any (call once a frame). */
  toSend() {
    const m = this.outbox.next(this.t, this.view);
    for (const d of this.outbox.dropped) this.forget(d.kind, d.i);
    return m;
  }
  /** The server did not take this find: it is not found any more on this client (the shell lies there again, the pool sparkles
   *  again), and the player can find it again the usual way. */
  private forget(kind: ShoreKind, i: number) {
    this.local.delete(key(kind, i));
    if (kind === 'seen') SHORE_CREATURES.forEach((c, ci) => { if (c.kind === SHORE_ANIMALS[i]) this.looking[ci] = 0; }); // look at it again
    if (kind === 'arch') this.underArch = false;
  }
}

// ---------------------------------------------------------------- look: ground, map, mood (called from worldView.ts, main.ts, env.ts)
const C = (hex: number) => new THREE.Color(hex);
const GROUND = { pool: C(0x6f6a52), wet: C(0x9c8660), sand: C(0xcdb688), pale: C(0xdcc9a0), rock: C(0x625d6a), rock2: C(0x777180) };
/** Ground colour of biome 6: pool bottoms, wet sand that dries as it rises, dark rock on the headland and on steep ground. */
export function shoreGround(y: number, slope: number, n: number, n2: number, out: THREE.Color) {
  if (y < 0.05) out.copy(GROUND.pool).lerp(GROUND.wet, THREE.MathUtils.smoothstep(y, -0.3, 0.05));
  else out.copy(GROUND.wet).lerp(GROUND.sand, THREE.MathUtils.smoothstep(y + n * 0.8, 0.3, 2.4)).lerp(GROUND.pale, n2 * 0.35);
  const rock = Math.max(THREE.MathUtils.smoothstep(y + n * 1.5, 4.2, 7.5), THREE.MathUtils.smoothstep(slope, 0.4, 0.85));
  return out.lerp(n > 0.5 ? GROUND.rock2 : GROUND.rock, rock);
}
/** Minimap colour: `c` unless the place is Tide Shore land (pale sand, light pools, dark headland). */
export function shoreMapColor(biome: number, h: number, c: number[]) {
  if (biome !== TIDE_BIOME || h < -0.3) return c;
  return h < 0.05 ? [112, 204, 214] : h > 6 ? [104, 98, 112] : [226, 208, 160];
}
const SEA_HAZE = C(0xcfe6ea);
/** 0..1: how much of the shore's mood (bright air, pale sea haze) applies at a place. 0 with the switch off. */
export function shoreMood(x: number, z: number) {
  return NEW_LANDS ? 1 - THREE.MathUtils.smoothstep(Math.hypot(x - TIDE.x, z - TIDE.z), TIDE.r * 0.6, TIDE.r * 1.3) : 0;
}
/** Tide Shore's mood on the fog and the sky light (env.ts calls it after its own moods). */
export function applyShoreMood(k: number, day: number, fog: THREE.Fog, hemi: THREE.HemisphereLight) {
  if (k <= 0) return;
  fog.color.lerp(SEA_HAZE, k * 0.5 * day); hemi.intensity += 0.3 * k * day;
}

// ---------------------------------------------------------------- models (small, procedural, vertex-coloured)
/** paint a geometry: one colour, or a blend from its bottom to its top */
function paint(g: THREE.BufferGeometry, lo: number, hi = lo) {
  const p = g.attributes.position, a = new Float32Array(p.count * 3), c1 = C(lo), c2 = C(hi), c = new THREE.Color();
  g.computeBoundingBox();
  const y0 = g.boundingBox!.min.y, h = Math.max(1e-6, g.boundingBox!.max.y - y0);
  for (let i = 0; i < p.count; i++) { c.copy(c1).lerp(c2, (p.getY(i) - y0) / h); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const join = (parts: THREE.BufferGeometry[]) => {
  const flat = parts.map(p => (p.index ? p.toNonIndexed() : p));
  const g = mergeGeometries(flat)!;
  for (const p of [...parts, ...flat]) p.dispose();
  return g;
};
const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z);

/** Side-walker (looks like a crab): faces +z, walks along its own x. About 0.7 m wide with the claws. */
function sideWalkerGeo() {
  const shell = 0xe2603c, dark = 0xb8442c, parts: THREE.BufferGeometry[] = [paint(ball(0.24, 0, 0.2, 0, 1.25, 0.5, 0.9, 12, 8), dark, shell)];
  for (const s of [-1, 1]) {
    parts.push(paint(new THREE.CylinderGeometry(0.022, 0.028, 0.2, 5).translate(s * 0.1, 0.36, 0.13), shell));
    parts.push(paint(ball(0.055, s * 0.1, 0.48, 0.13), 0xfff6e6), paint(ball(0.028, s * 0.1, 0.485, 0.175), 0x1b1b22));
    parts.push(paint(ball(0.1, s * 0.4, 0.2, 0.2, 1.15, 0.7, 0.85, 8, 6), dark, 0xf2805a));
    parts.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 5).rotateZ(Math.PI / 2).rotateY(-s * 0.5).translate(s * 0.3, 0.19, 0.1), dark));
    for (let k = 0; k < 3; k++) parts.push(paint(new THREE.CylinderGeometry(0.02, 0.014, 0.26, 4).rotateZ(s * 0.95).translate(s * 0.36, 0.1, -0.14 + k * 0.1), dark));
  }
  return join(parts);
}
/** Pool flower (looks like an anemone): a column that is 1 m tall here (scaled to the water) and a crown of arms drawn on top of it. */
function flowerColumnGeo() { return join([paint(new THREE.CylinderGeometry(0.17, 0.24, 1, 12, 1).translate(0, 0.5, 0), 0x8f3a66, 0xd65a8e)]); }
function flowerCrownGeo() {
  const parts: THREE.BufferGeometry[] = [paint(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12).translate(0, 0.01, 0), 0xffe7a8)];
  const arm = (ring: number, n: number, tilt: number, len: number, a0: number) => {
    for (let k = 0; k < n; k++) parts.push(paint(new THREE.ConeGeometry(0.04, len, 5).translate(0, len / 2, 0), 0xff86b4, 0xfff0d8).rotateZ(-tilt).translate(ring, 0, 0).rotateY(a0 + (k / n) * Math.PI * 2));
  };
  arm(0.14, 12, 1.05, 0.34, 0); arm(0.09, 8, 0.55, 0.3, 0.3);
  return join(parts);
}
/** Rock hat (looks like a limpet): a low ridged cone on a little bump of rock. Its axis is +y. */
function rockHatGeo() {
  const cone = new THREE.ConeGeometry(0.24, 0.2, 14, 1).toNonIndexed(), p = cone.attributes.position;
  for (let i = 0; i < p.count; i++) { // ridges: every other rim vertex stands out
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r > 0.01 && Math.round((Math.atan2(z, x) / (Math.PI * 2)) * 14 + 14) % 2 === 0) p.setXYZ(i, x * 1.16, p.getY(i), z * 1.16);
    else if (r <= 0.01) p.setXYZ(i, 0.04, p.getY(i), 0.02); // the top sits a little off the middle
  }
  cone.computeVertexNormals();
  return join([paint(cone.translate(0, 0.1, 0), 0x9c8a70, 0xeee2c6), paint(ball(0.3, 0, -0.14, 0, 1, 0.6, 1, 8, 5), 0x6a6470, 0x7a7480)]);
}
/** A spiral shell lying on its side, about 0.45 m long. White: each copy gets its own colour. */
function shellGeo() {
  const parts: THREE.BufferGeometry[] = [];
  let r = 0.17, x = 0;
  for (let k = 0; k < 5; k++) { parts.push(paint(ball(r, x, r * 0.15 * (k % 2 ? 1 : -1), 0, 0.8, 1, 1, 9, 6), k % 2 ? 0xffffff : 0xd9c4b4)); x += r * 0.95; r *= 0.72; }
  parts.push(paint(new THREE.ConeGeometry(r * 1.1, 0.1, 6).rotateZ(-Math.PI / 2).translate(x, 0, 0), 0xffffff));
  return join(parts).rotateZ(0.5).translate(-0.12, 0.15, 0);
}
/** What shows under a shell-walker's shell (it looks like a hermit crab): a small body, eyes on stalks, four legs. Faces +z. */
function shellWalkerGeo() {
  const parts: THREE.BufferGeometry[] = [paint(ball(0.1, 0, 0.1, 0.16, 1, 0.8, 1.1, 8, 6), 0xd9623c, 0xf08a5c)];
  for (const s of [-1, 1]) {
    parts.push(paint(new THREE.CylinderGeometry(0.016, 0.02, 0.14, 5).translate(s * 0.05, 0.22, 0.2), 0xf08a5c));
    parts.push(paint(ball(0.04, s * 0.05, 0.3, 0.2), 0xfff6e6), paint(ball(0.02, s * 0.05, 0.305, 0.235), 0x1b1b22));
    for (let k = 0; k < 2; k++) parts.push(paint(new THREE.CylinderGeometry(0.018, 0.012, 0.2, 4).rotateZ(s * 1.0).translate(s * 0.15, 0.07, 0.1 + k * 0.1), 0xb8442c));
  }
  return join(parts);
}
/** The chest behind the arch: one mesh (wood, a round lid, brass bands and a lock). About 1.2 m wide. */
function chestGeo() {
  const wood = 0x6b4526, brass = 0xe0b050;
  const parts = [
    paint(new THREE.BoxGeometry(1.2, 0.62, 0.8).translate(0, 0.31, 0), 0x55361c, wood),
    paint(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0.62, 0), wood, 0x7c5230),
    paint(new THREE.BoxGeometry(0.2, 0.24, 0.08).translate(0, 0.56, 0.42), brass),
  ];
  for (const s of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.1, 0.66, 0.86).translate(s * 0.4, 0.33, 0), brass), paint(new THREE.CylinderGeometry(0.43, 0.43, 0.1, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(s * 0.4, 0.62, 0), brass));
  return join(parts);
}
/** 🪨 The Sea Arch: one worn tube of rock from leg to leg, 14 m tall, with ledges and a few blocks at its feet.
 *  Local frame: x across the opening (legs at ±span/2), y up from the ground at the legs, z through the opening. */
function archGeo() {
  const half = SEA_ARCH.span / 2, top = SEA_ARCH.height;
  const line = new THREE.CatmullRomCurve3([[-half - 0.2, -2.5], [-half - 0.35, 3.5], [-half + 0.5, 8], [-2.6, top - 3.1], [0.3, top - 2.1], [3, top - 3.3], [half - 0.2, 7.6], [half + 0.3, 3.4], [half + 0.1, -2.5]].map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'catmullrom', 0.5);
  const N = 46, M = 11, pos: number[] = [], col: number[] = [], idx: number[] = [];
  const P = new THREE.Vector3(), T = new THREE.Vector3(), c = new THREE.Color();
  // paler than the headland it stands on (GROUND.rock), with a sunlit top edge: the arch must read as a shape from the main coast
  const strata = [C(0xa39caa), C(0xc2b9c4), C(0xaea5b0), C(0xd0c5c4), C(0xb6aebf), C(0xddd1c8)], wetRock = C(0x5a5560), sun = C(0xfff0d6);
  const sq = (v: number) => Math.sign(v) * Math.abs(v) ** 0.7; // a squarer cross-section: blocks, not a pipe
  const shade = (x: number, y: number, z: number) => {
    const band = y * 0.55 + fbm(x * 0.2 + z * 0.3, y * 0.1, 311, 2) * 2.2, k = Math.floor(band), f = THREE.MathUtils.smoothstep(band - k, 0.75, 1);
    c.copy(strata[((k % strata.length) + strata.length) % strata.length]).lerp(strata[(((k + 1) % strata.length) + strata.length) % strata.length], f);
    c.lerp(sun, 0.45 * THREE.MathUtils.smoothstep(y, top - 4.5, top - 0.5)); // the sun edge on top (painted: no new light)
    return c.lerp(wetRock, 1 - THREE.MathUtils.smoothstep(y, 0.2, 2.6)); // darker where the sea reaches it
  };
  for (let i = 0; i <= N; i++) {
    const u = i / N; line.getPoint(u, P); line.getTangent(u, T);
    const lift = Math.sin(u * Math.PI); // 0 at the feet, 1 on top
    const rn = 1.75 - 0.3 * Math.sin(u * Math.PI * 2) ** 2 + 0.3 * lift ** 6 + (1 - lift) * 0.45, rz = 1.85 - 0.45 * lift;
    for (let j = 0; j < M; j++) {
      const a = (j / M) * Math.PI * 2, ca = sq(Math.cos(a)), sa = sq(Math.sin(a));
      let x = P.x - T.y * rn * ca, y = P.y + T.x * rn * ca, z = rz * sa;
      const k = 1 + (fbm(x * 0.45 + z * 0.4, y * 0.45 - z * 0.3, 77, 3) - 0.5) * 0.55 + Math.sin(y * 1.9 + x * 0.3) * 0.05; // worn rock with ledges
      x = P.x + (x - P.x) * k; y = P.y + (y - P.y) * k; z *= k;
      pos.push(x, y, z); shade(x, y, z); col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * M + j, b = i * M + ((j + 1) % M), d = a + M, e = b + M;
    idx.push(a, b, d, b, e, d);
  }
  const tube = new THREE.BufferGeometry();
  tube.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tube.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  tube.setIndex(idx);
  const parts = [tube.toNonIndexed()];
  // fallen blocks at the feet and a shoulder: the arch is what the sea left of a bigger rock
  const rnd = mulberry32(8813);
  const block = (x: number, y: number, z: number, r: number) => {
    const g: THREE.BufferGeometry = new THREE.DodecahedronGeometry(r, 1), p = g.attributes.position, a = new Float32Array(p.count * 3);
    g.scale(1, 0.7 + rnd() * 0.3, 0.85).rotateY(rnd() * 6).translate(x, y, z);
    for (let i = 0; i < p.count; i++) { shade(p.getX(i), p.getY(i), p.getZ(i)); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal');
    parts.push(g);
  };
  for (const s of [-1, 1]) { block(s * (half + 1.9), 0.3, 0.9 * s, 1.5); block(s * (half + 0.6), 0.2, -1.9 * s, 1.1); block(s * (half - 1.7), 0.1, 1.5 * s, 0.8); }
  block(-half - 1.1, 6.4, 0.2, 1.5); block(half + 0.9, 8.6, -0.2, 1.2);
  const g = mergeGeometries(parts)!;
  for (const p of [tube, ...parts]) p.dispose();
  g.computeVertexNormals();
  return g;
}

function canvasTex(size: number, draw: (x: CanvasRenderingContext2D, s: number) => void) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  draw(cv.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** A flat material whose copies fade one by one (instanced attribute `aFade`, 0..1). */
function fadeMaterial(map: THREE.Texture, color: number) {
  const m = new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= vFade;');
  };
  m.customProgramCacheKey = () => 'shore-fade';
  return m;
}
const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** the animals are small, but a child must see them from a few steps away */
const CRAB_SIZE = 1.4, FLOWER_SIZE = 1.25, HAT_SIZE = 1.3;
const MAX_PRINTS = 48, MAX_RIPPLES = 12, POOL_SPARKS = 4;
/** ✨ the minimap sparkle: its colour and its size (px, from the middle to a point) */
export const MAP_SPARKLE_COLOR = '#fff7c2', MAP_SPARKLE = 15;
const SHELL_TINTS = [0xfff1dc, 0xffc9b8, 0xf7d9a8, 0xe9c8f0, 0xffe0c8, 0xd8ecf0];
const PRINTS: Record<Preset, number> = { low: 12, medium: 32, high: MAX_PRINTS };

/** Everything of Tide Shore that is drawn. Build it once (WorldView does, only when NEW_LANDS is on); call update() every frame in the game. */
export class ShoreView {
  readonly group = new THREE.Group();
  readonly brain = new ShoreBrain();
  /** the small things: hidden as a whole when the island is out of view or too far */
  private life = new THREE.Group();
  private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  private crabs: THREE.InstancedMesh; private columns: THREE.InstancedMesh; private crowns: THREE.InstancedMesh;
  private shells: THREE.InstancedMesh; private legs: THREE.InstancedMesh; private chest: THREE.Mesh;
  private prints: THREE.InstancedMesh; private rings: THREE.InstancedMesh; private sparks: THREE.Points;
  private ids = { crab: [] as number[], flower: [] as number[], walker: [] as number[] };
  /** where each side-walker is drawn (it walks to where the rules say it is) and how deep it sits in the sand */
  private crabAt: { x: number; z: number; bury: number }[] = [];
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  private sphere = new THREE.Sphere(new THREE.Vector3(TIDE.x, 6, TIDE.z), TIDE.r + 12);
  private frustum = new THREE.Frustum();
  /** 🌗 the player is on the other side: the animals and shells are not there */
  quiet = false;
  private chimeAt = -9; private flyN = 0;
  private readonly onPre = () => this.cull();
  private readonly onPreset = (p: Preset) => this.setPreset(p);

  constructor(private engine: Engine, private env: { dayFactor: number }) {
    const g = this.group, add = <T extends THREE.Object3D>(o: T, to: THREE.Object3D = this.life) => { to.add(o); return o; };
    g.name = 'tide-shore';
    // the Sea Arch (static, casts a shadow)
    const base = Math.min(...ARCH_LEGS.map(l => heightAt(l.x, l.z)));
    const arch = add(new THREE.Mesh(archGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: true })), g);
    arch.position.set(SEA_ARCH.x, base, SEA_ARCH.z); arch.rotation.y = SEA_ARCH.yaw; arch.castShadow = arch.receiveShadow = true; arch.name = 'sea-arch';
    // pool water: a clear light sheet over the sea's own surface (one mesh for the 8 pools, soft at the rim)
    const r1 = POOL_WATER - 0.7, r2 = POOL_WATER + 0.5;
    const sheets = SHORE_POOLS.flatMap(p => [new THREE.CircleGeometry(r1, 28), new THREE.RingGeometry(r1, r2, 28, 1)].map(src => {
      const c = src.rotateX(-Math.PI / 2).translate(p.x, 0.02, p.z).toNonIndexed(), n = c.attributes.position.count, a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { const d = Math.hypot(c.attributes.position.getX(i) - p.x, c.attributes.position.getZ(i) - p.z); a.set([0.5, 0.92, 0.9, d > (r1 + r2) / 2 ? 0 : 1], i * 4); }
      c.setAttribute('color', new THREE.BufferAttribute(a, 4)); src.dispose();
      return c;
    }));
    const water = add(new THREE.Mesh(mergeGeometries(sheets)!, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0, depthWrite: false })), g);
    sheets.forEach(s => s.dispose()); water.renderOrder = 2; water.name = 'pool-water';
    // the chest behind the arch (this player's own: it goes when they have opened it)
    this.chest = add(new THREE.Mesh(chestGeo(), this.mat), g);
    this.chest.position.set(SHORE_CHEST.x, heightAt(SHORE_CHEST.x, SHORE_CHEST.z), SHORE_CHEST.z); this.chest.rotation.y = SEA_ARCH.yaw; this.chest.castShadow = true;
    g.add(this.life);

    // the animals: one draw call per kind
    SHORE_CREATURES.forEach((c, i) => { (c.kind === 'sidewalker' ? this.ids.crab : c.kind === 'poolflower' ? this.ids.flower : c.kind === 'shellwalker' ? this.ids.walker : []).push(i); });
    const im = (geo: THREE.BufferGeometry, n: number, mat: THREE.Material = this.mat) => { const m = add(new THREE.InstancedMesh(geo, mat, n)); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };
    this.crabs = im(sideWalkerGeo(), this.ids.crab.length); this.crabs.castShadow = true;
    this.crabAt = this.ids.crab.map(i => ({ x: SHORE_CREATURES[i].x, z: SHORE_CREATURES[i].z, bury: 0 }));
    this.columns = im(flowerColumnGeo(), this.ids.flower.length); this.crowns = im(flowerCrownGeo(), this.ids.flower.length);
    this.legs = im(shellWalkerGeo(), this.ids.walker.length);
    this.shells = im(shellGeo(), SHORE_SHELLS.length); this.shells.castShadow = true;
    const tint = new THREE.Color();
    SHORE_SHELLS.forEach((_, i) => this.shells.setColorAt(i, tint.setHex(SHELL_TINTS[i % SHELL_TINTS.length])));
    // rock hats never move: placed once, on the pool side of their rock
    const hatIds = SHORE_CREATURES.map((c, i) => (c.kind === 'rockhat' ? i : -1)).filter(i => i >= 0);
    const hats = add(new THREE.InstancedMesh(rockHatGeo(), this.mat, hatIds.length));
    const up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3();
    hatIds.forEach((ci, k) => {
      const c = SHORE_CREATURES[ci], rock = SHORE_ROCKS[c.rock], d = Math.hypot(c.x - rock.x, c.z - rock.z) || 1;
      nrm.set(((c.x - rock.x) / d) * 0.55, 0.83, ((c.z - rock.z) / d) * 0.55).normalize();
      hats.setMatrixAt(k, this.m4.compose(this.p.set(c.x, heightAt(rock.x, rock.z) + rock.s * 0.65, c.z), this.q.setFromUnitVectors(up, nrm), this.s.setScalar((0.9 + c.ph * 0.3) * HAT_SIZE)));
    });
    hats.castShadow = true; hats.name = 'rock-hats';

    // marks: footprints (they fade one by one) and ripples
    const fade = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
    const printTex = canvasTex(64, (x, s) => { // a boot print: sole and heel
      x.fillStyle = '#fff'; x.filter = 'blur(2px)';
      x.beginPath(); x.ellipse(s / 2, s * 0.36, s * 0.2, s * 0.25, 0, 0, 7); x.fill();
      x.beginPath(); x.ellipse(s / 2, s * 0.78, s * 0.16, s * 0.13, 0, 0, 7); x.fill();
    });
    this.prints = im(flat(), MAX_PRINTS, fadeMaterial(printTex, 0x4b3a26)); this.prints.geometry.setAttribute('aFade', fade(MAX_PRINTS)); this.prints.count = 0;
    const ringTex = canvasTex(128, (x, s) => {
      const gr = x.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, s, s);
    });
    this.rings = im(flat(), MAX_RIPPLES, fadeMaterial(ringTex, 0xffffff)); this.rings.geometry.setAttribute('aFade', fade(MAX_RIPPLES)); this.rings.count = 0; this.rings.renderOrder = 3;

    // sparkles: 4 over every pool this player has not seen yet, a glint on every shell not found yet (one draw call)
    const rnd = mulberry32(4107), sp: number[] = [];
    for (const p of SHORE_POOLS) for (let k = 0; k < POOL_SPARKS; k++) { const a = rnd() * 6.28, d = 0.8 + rnd() * 3.6; sp.push(p.x + Math.cos(a) * d, 0.5 + rnd() * 0.9, p.z + Math.sin(a) * d); }
    for (const s of SHORE_SHELLS) sp.push(s.x, heightAt(s.x, s.z) + 0.45, s.z);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sp.length), 3).setUsage(THREE.DynamicDrawUsage));
    const starTex = canvasTex(64, (x, s) => {
      const gr = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, s, s);
      x.fillStyle = '#fff'; x.beginPath();
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, r = k % 2 ? s * 0.06 : s * 0.48; x.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); }
      x.fill();
    });
    this.sparks = add(new THREE.Points(sg, new THREE.PointsMaterial({ map: starTex, size: 1.9, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    this.sparks.renderOrder = 4;

    engine.scene.add(g);
    engine.preRender.push(this.onPre); engine.onPreset.push(this.onPreset);
    this.setPreset(engine.preset);
    this.draw(0, 0);
  }

  /** Low graphics: fewer footprints and no ripples. */
  private setPreset(p: Preset) { this.brain.maxPrints = PRINTS[p]; this.brain.maxRipples = PRESETS[p].shadows ? MAX_RIPPLES : 0; }

  /** Right before every render: the small things are drawn only when the island is in view and inside the fog. */
  private cull() {
    const cam = this.engine.camera;
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    this.life.visible = !this.quiet && cam.position.distanceTo(this.sphere.center) < this.sphere.radius + PRESETS[this.engine.preset].far && this.frustum.intersectsSphere(this.sphere);
  }

  /** Shell `i` still lies there for this player (shell-walkers keep their shell: it is their home). */
  shellShown(i: number) { return isShellWalker(i) || !this.brain.has('shell', i); }

  /**
   * One frame in the game. `me` = the LOCAL player (animals never look at anyone else); `view` = `you.shore`;
   * `send` = how a `shore` message goes to the server.
   */
  update(t: number, dt: number, me: { x: number; z: number; vx: number; vz: number; onGround: boolean }, view: ShoreState | undefined | null, send: (m: ClientMsg) => void) {
    const b = this.brain;
    b.step(dt, { x: me.x, z: me.z, speed: Math.hypot(me.vx, me.vz), grounded: me.onGround }, view);
    const m = b.toSend();
    if (m) send(m);
    if (b.archEnter) sfx.shoreEcho();
    if (b.events.length) {
      if (t - this.chimeAt > 0.5) { this.chimeAt = t; sfx.shoreChime(); } // one soft chime, however many things were found in this step
      const f = b.events.find(e => e.kind === 'seen') ?? b.events[0];
      ui.set({ shoreNew: { kind: f.kind, i: f.i, n: ++this.flyN } });
    }
    if (b.near || this.prints.count || this.rings.count) this.draw(t, dt);
  }

  private draw(t: number, dt: number) {
    const b = this.brain, { m4, q, e, p, s } = this, calm = isCalm();
    // side-walkers: walk (sideways) to where the rules put them; hidden = under the sand at their rock, peek = eyes out
    this.ids.crab.forEach((ci, k) => {
      const c = SHORE_CREATURES[ci], st = b.walkers.get(ci)!, to = b.posOf(ci), at = this.crabAt[k];
      const dx = to.x - at.x, dz = to.z - at.z, d = Math.hypot(dx, dz), go = Math.min(d, 3.2 * dt);
      if (d > 1e-4) { at.x += (dx / d) * go; at.z += (dz / d) * go; }
      const want = st.mode === 'peek' ? 0.3 : st.mode === 'out' ? 0 : st.hide * 0.52;
      at.bury += Math.max(-dt * 0.5, Math.min(dt * 0.9, want - at.bury));
      const moving = d > 0.02 || st.mode === 'out';
      e.set(0, -c.ph * Math.PI * 2, moving && !calm ? Math.sin(t * 9 + ci) * 0.07 : 0);
      this.crabs.setMatrixAt(k, m4.compose(p.set(at.x, heightAt(at.x, at.z) - at.bury * CRAB_SIZE, at.z), q.setFromEuler(e), s.setScalar(CRAB_SIZE)));
    });
    this.crabs.instanceMatrix.needsUpdate = true;
    // pool flowers: the column reaches the water, the crown opens and closes
    this.ids.flower.forEach((ci, k) => {
      const c = SHORE_CREATURES[ci], o = b.flowers.get(ci)!.open, y0 = heightAt(c.x, c.z), top = 0.03 + 0.07 * o, wide = 1.25 - 0.25 * o;
      this.columns.setMatrixAt(k, m4.compose(p.set(c.x, y0, c.z), q.identity(), s.set(wide * FLOWER_SIZE, top - y0, wide * FLOWER_SIZE)));
      e.set(calm ? 0 : Math.sin(t * 1.3 + c.ph * 6) * 0.06 * o, c.ph * 6, calm ? 0 : Math.cos(t * 1.1 + c.ph * 9) * 0.06 * o);
      this.crowns.setMatrixAt(k, m4.compose(p.set(c.x, top, c.z), q.setFromEuler(e), s.set(0.3 + 0.7 * o, 0.25 + 0.75 * o, 0.3 + 0.7 * o).multiplyScalar(FLOWER_SIZE)));
    });
    this.columns.instanceMatrix.needsUpdate = this.crowns.instanceMatrix.needsUpdate = true;
    // shells: gone when found; a shell-walker carries its shell
    SHORE_SHELLS.forEach((sh, i) => {
      const yaw = i * 2.4;
      if (!isShellWalker(i)) { this.shells.setMatrixAt(i, m4.compose(p.set(sh.x, heightAt(sh.x, sh.z), sh.z), q.setFromEuler(e.set(0, yaw, 0)), s.setScalar(this.shellShown(i) ? 1 : 0))); return; }
      const k = this.ids.walker.findIndex(ci => SHORE_CREATURES[ci].shell === i), ci = this.ids.walker[k], st = b.shellWalkers.get(ci)!, at = shellWalkPos(sh, st);
      const walking = st.off > 0 && (st.off < 3 - 1e-3 || st.still >= 1), face = st.off > 0 ? Math.atan2(st.dx, st.dz) + (st.still >= 1 ? Math.PI : 0) : yaw;
      const y = heightAt(at.x, at.z), hop = walking && !calm ? Math.abs(Math.sin(t * 8)) * 0.03 : 0, out = st.off > 0 ? 1 : 0.55;
      this.legs.setMatrixAt(k, m4.compose(p.set(at.x, y + hop, at.z), q.setFromEuler(e.set(0, face, 0)), s.setScalar(out * 1.2)));
      this.shells.setMatrixAt(i, m4.compose(p.set(at.x, y + 0.1 * out + hop, at.z), q.setFromEuler(e.set(0, face + Math.PI / 2, 0.25 * out)), s.setScalar(1)));
    });
    this.shells.instanceMatrix.needsUpdate = this.legs.instanceMatrix.needsUpdate = true;
    this.chest.visible = !b.has('chest', 0);
    // sparkles: big, soft and slow: one swell every 3.7 s (pools) or 4.5 s (shells), far under 3 flashes a second; Calm lights: a steady glow
    const col = this.sparks.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < SHORE_POOLS.length; i++) for (let k = 0; k < POOL_SPARKS; k++) {
      const n = i * POOL_SPARKS + k, v = b.has('pool', i) ? 0 : calm ? 0.35 : Math.max(0, Math.sin(t * 1.7 + n * 2.4)) ** 3 * 1.1;
      col.setXYZ(n, v, v * 0.96, v * 0.8);
    }
    for (let i = 0; i < SHORE_SHELLS.length; i++) {
      const x = (t + i * 1.37) % 4.5, v = !this.shellShown(i) || isShellWalker(i) ? 0 : calm ? 0.25 : x < 0.9 ? Math.sin((x / 0.9) * Math.PI) ** 2 : 0;
      col.setXYZ(SHORE_POOLS.length * POOL_SPARKS + i, v, v, v * 0.85);
    }
    col.needsUpdate = true;
    // footprints and ripples
    const day = 0.3 + 0.7 * this.env.dayFactor;
    const pf = this.prints.geometry.attributes.aFade as THREE.InstancedBufferAttribute;
    b.footprints.forEach((f, k) => {
      const age = b.t - f.born;
      this.prints.setMatrixAt(k, m4.compose(p.set(f.x, heightAt(f.x, f.z) + 0.03, f.z), q.setFromEuler(e.set(0, f.yaw + Math.PI, 0)), s.set(0.32, 1, 0.56)));
      pf.setX(k, 0.72 * Math.min(1, (FOOT_SECS - age) / FOOT_FADE));
    });
    this.prints.count = b.footprints.length; this.prints.instanceMatrix.needsUpdate = pf.needsUpdate = true;
    const rf = this.rings.geometry.attributes.aFade as THREE.InstancedBufferAttribute;
    b.ripples.forEach((r, k) => {
      const u = (b.t - r.born) / RIPPLE_SECS, size = 0.5 + u * (calm ? 1.4 : 2.4);
      this.rings.setMatrixAt(k, m4.compose(p.set(r.x, 0.035, r.z), q.identity(), s.set(size, 1, size)));
      rf.setX(k, (1 - u) * 0.75);
    });
    this.rings.count = b.ripples.length; this.rings.instanceMatrix.needsUpdate = rf.needsUpdate = true;
    (this.rings.material as THREE.MeshBasicMaterial).color.setScalar(day);
  }

  /** ✨ on the minimap: the island sparkles until this player has been there (steady in Calm lights). */
  drawMap(mm: CanvasRenderingContext2D, toMap: (x: number, z: number) => number[], view: ShoreState | undefined | null) {
    if (view?.visited) return;
    // clearly the biggest mark on the map (the others are 3 to 6 px); one slow swell every 2.6 s, steady in Calm lights
    const [x, y] = toMap(TIDE.x, TIDE.z), k = isCalm() ? 0.9 : 0.8 + 0.2 * Math.sin(performance.now() / 420), r = MAP_SPARKLE * k;
    mm.save();
    mm.fillStyle = MAP_SPARKLE_COLOR; mm.strokeStyle = 'rgba(60,40,0,0.9)'; mm.lineWidth = 1.6;
    mm.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, d = i % 2 ? r * 0.42 : r; mm.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    mm.closePath(); mm.fill(); mm.stroke();
    mm.restore();
  }

  /** Free everything this view made and take its hooks off the engine. */
  dispose() {
    const cut = <T>(list: T[], f: T) => { const i = list.indexOf(f); if (i >= 0) list.splice(i, 1); };
    cut(this.engine.preRender, this.onPre); cut(this.engine.onPreset, this.onPreset);
    disposeTree(this.group); // geometries, instance buffers, materials and their canvas textures (nothing here is shared)
  }
}
