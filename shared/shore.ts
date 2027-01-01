// 🐚 Tide Shore (docs/specs/glowside.md, slice 1): a calm island with tide pools, shy animals and hidden shells.
// Everything here is pure and seeded, so the server and every client get the same places.
// The animals are drawn and moved by each client from its OWN player (one running child never spoils it for a friend);
// the server only checks "was the player near that spot" and remembers what was found.
import { ISLAND_RADIUS, WORLD_SEED } from './config';
import { pageSwitch } from './switches';
import { fbm, lerp, mulberry32, smoothstep } from './rng';

// ---------------------------------------------------------------- the switch and the place
// (These two belong in shared/config.ts; they live here until the producer moves them: config.ts has a single writer.)

/** Set by the client build ONLY when it was built with LEO_NEW_LANDS=1|0 (vite.config.ts); not defined otherwise, on the server and in tests. */
declare const __LEO_NEW_LANDS__: boolean | undefined;
/** The value on `main`. On for everyone since 2027-01-01 (Artur). Off in a hurry: Actions → Fly ops → switches (docs/DEPLOY.md). */
const NEW_LANDS_DEFAULT = true;
/** The switch from its three sources: the client build constant wins, else the variable LEO_NEW_LANDS ('1' on, '0' off,
 *  anything else = not set), else the default. Client and server built from the same commit with no variable both get the default. */
export function resolveNewLands(built: boolean | undefined, env: string | undefined, dflt: boolean): boolean {
  if (typeof built === 'boolean') return built;
  return env === '1' ? true : env === '0' ? false : dflt;
}
const built = pageSwitch('lands') ?? (typeof __LEO_NEW_LANDS__ !== 'undefined' ? __LEO_NEW_LANDS__ : undefined); // what the server wrote into the page comes first
const env = typeof process !== 'undefined' && process.env ? process.env.LEO_NEW_LANDS : undefined;
/** 🌗 New lands on/off. Read ONCE when the module loads (see `resolveNewLands`).
 *  The terrain is computed on both sides, so client and server must agree: the server says its value in `welcome.newLands`. */
export const NEW_LANDS: boolean = resolveNewLands(built, env, NEW_LANDS_DEFAULT);
/** Does a page disagree with its server about the new lands? (`welcome.newLands` is missing when the server has them off.) */
export const landsMismatch = (serverNewLands: boolean | undefined, pageNewLands: boolean) => !!serverNewLands !== pageNewLands;
/** What a page does on a mismatch: reload ONCE (a fresh page may be the right build); if it already did and still disagrees, only say so. */
export const mismatchStep = (alreadyReloaded: boolean): 'reload' | 'tell' => (alreadyReloaded ? 'tell' : 'reload');

/** The island: centre and radius (m). About 26 m of sea stays between it and the main coast. */
export const TIDE = { x: -192, z: -192, r: 85 };
/** Biome number of Tide Shore. */
export const TIDE_BIOME = 6;
/** On the island (same margin as the biome)? Always false while the switch is off. */
export const onTide = (x: number, z: number) => NEW_LANDS && Math.hypot(x - TIDE.x, z - TIDE.z) < TIDE.r + 6;

export interface Pt { x: number; z: number }
const LEN = Math.hypot(TIDE.x, TIDE.z);
/** unit vector from the plaza to the island, and one across it */
const U = { x: TIDE.x / LEN, z: TIDE.z / LEN }, V = { x: U.z, z: -U.x };
/** The land bridge's middle line: the same two points `bridge()` in shared/terrain.ts uses. */
export const TIDE_BRIDGE = {
  ax: U.x * (ISLAND_RADIUS - 25), az: U.z * (ISLAND_RADIUS - 25),
  bx: TIDE.x - U.x * TIDE.r * 0.55, bz: TIDE.z - U.z * TIDE.r * 0.55,
};
/** Where the bridge starts on the main island: the 🎯 objective points here until the first visit. */
export const SHORE_BRIDGE_HEAD: Pt = { x: TIDE_BRIDGE.ax, z: TIDE_BRIDGE.az };
/** The 🎯 objective for a player who has not been on the island yet (null when visited or the switch is off). */
export const shoreInvite = (visited: boolean): Pt | null => (NEW_LANDS && !visited ? SHORE_BRIDGE_HEAD : null);

export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz)));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}
/** distance to the bridge's middle line (the bridge is land up to 6 m from it and under water from 13 m) */
export const bridgeDist = (x: number, z: number) => segDist(x, z, TIDE_BRIDGE.ax, TIDE_BRIDGE.az, TIDE_BRIDGE.bx, TIDE_BRIDGE.bz);

// ---------------------------------------------------------------- landmark
/** The rocky headland on the far side of the island (up to 12 m). */
const HEAD: Pt = { x: TIDE.x + U.x * 30, z: TIDE.z + U.z * 30 };
const HEAD_FLAT = 9, HEAD_FOOT = 27, HEAD_RISE = 9.2;
/** 🪨 The Sea Arch on the headland: about 14 m tall, its opening looks down the bridge to the main island.
 *  The arch itself is client art; only its two legs are solid. */
export const SEA_ARCH = { x: HEAD.x, z: HEAD.z, height: 14, span: 10, /** turn of the arch: the opening faces this way (radians, atan2(x, z)) */ yaw: Math.atan2(-U.x, -U.z) };
export const ARCH_LEGS: (Pt & { r: number })[] = [-1, 1].map(s => ({ x: HEAD.x + V.x * s * SEA_ARCH.span / 2, z: HEAD.z + V.z * s * SEA_ARCH.span / 2, r: 1.5 }));
/** The chest behind the arch (opens once per player). */
export const SHORE_CHEST: Pt = { x: HEAD.x + U.x * 6.5, z: HEAD.z + U.z * 6.5 };

// ---------------------------------------------------------------- the ground
/** Sand, headland and the falloff into the sea: the island before the pools are dug. */
function tideBase(x: number, z: number) {
  const d = Math.hypot(x - TIDE.x, z - TIDE.z);
  let h = 1.8 + (fbm(x * 0.035, z * 0.035, WORLD_SEED + 71, 3) - 0.5) * 3;
  h += HEAD_RISE * (1 - smoothstep(HEAD_FLAT, HEAD_FOOT, Math.hypot(x - HEAD.x, z - HEAD.z)));
  return lerp(h, -7, smoothstep(TIDE.r - 14, TIDE.r, d));
}

/** A tide pool: a flat shallow basin (the water is ankle-deep). */
export interface Pool extends Pt { /** height of the flat bottom, -0.3 … -0.1 m */ bottom: number }
/** flat bottom up to POOL_FLAT m from the middle, back to the sand at POOL_RIM m; the water's edge is at about POOL_WATER m */
export const POOL_FLAT = 5, POOL_RIM = 10, POOL_WATER = 5.6;
export const POOL_COUNT = 8, SHELL_COUNT = 12;

const rnd = mulberry32(WORLD_SEED + 888);
const far = (list: Pt[], p: Pt, min: number) => list.every(q => Math.hypot(q.x - p.x, q.z - p.z) >= min);
const polar = (c: Pt, a: number, d: number): Pt => ({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d });
/** the dry way from the end of the bridge to the middle of the island */
const pathDist = (p: Pt) => segDist(p.x, p.z, TIDE_BRIDGE.bx, TIDE_BRIDGE.bz, TIDE.x, TIDE.z);

/** 8 tide pools (index = the `i` of a `pool` message). */
export const SHORE_POOLS: Pool[] = [];
for (let k = 0; k < 4000 && SHORE_POOLS.length < POOL_COUNT; k++) {
  const p = polar(TIDE, rnd() * Math.PI * 2, 20 + rnd() * 40), bottom = -0.28 + rnd() * 0.16;
  if (Math.hypot(p.x - HEAD.x, p.z - HEAD.z) < HEAD_FOOT + POOL_RIM) continue; // not on the headland
  if (bridgeDist(p.x, p.z) < 13 + POOL_RIM + 1 || pathDist(p) < POOL_RIM + 3) continue; // the bridge must not fill it, the way in stays dry
  if (!far(SHORE_POOLS, p, POOL_RIM * 2 + 3)) continue;
  SHORE_POOLS.push({ ...p, bottom });
}

/** Ground height of Tide Shore before it is put on the terrain grid (shared/terrain.ts samples this every 2 m). */
export function tideHeight(x: number, z: number) {
  let h = tideBase(x, z);
  for (const p of SHORE_POOLS) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < POOL_RIM) h = lerp(p.bottom, h, smoothstep(POOL_FLAT, POOL_RIM, d));
  }
  return h;
}
const slope = (x: number, z: number) => Math.hypot(tideHeight(x + 1, z) - tideHeight(x - 1, z), tideHeight(x, z + 1) - tideHeight(x, z - 1)) / 2;
/** index of the pool whose basin (x, z) is in, or -1 */
export function poolAt(x: number, z: number, r = POOL_WATER) {
  for (let i = 0; i < SHORE_POOLS.length; i++) if (Math.hypot(x - SHORE_POOLS[i].x, z - SHORE_POOLS[i].z) < r) return i;
  return -1;
}

// ---------------------------------------------------------------- rocks, shells, animals
/** A rock on the island (solid). pool = the pool it stands at (-1: a lone rock with a shell behind it). */
export interface ShoreRock extends Pt { r: number; s: number; rot: number; pool: number }
export const SHORE_ROCKS: ShoreRock[] = [];
const rockFree = (p: Pt, gap: number) => SHORE_ROCKS.every(q => Math.hypot(q.x - p.x, q.z - p.z) - q.r >= gap) && ARCH_LEGS.every(q => Math.hypot(q.x - p.x, q.z - p.z) - q.r >= gap);

// two rocks at the water's edge of every pool (rock hats sit on them)
SHORE_POOLS.forEach((p, pool) => {
  const a0 = rnd() * Math.PI * 2;
  for (let k = 0; k < 2; k++) {
    const s = 0.7 + rnd() * 0.5, c = polar(p, a0 + k * (1.9 + rnd() * 1.2), 6.6 + rnd() * 0.8);
    SHORE_ROCKS.push({ ...c, r: 0.9 * s, s, rot: rnd() * Math.PI * 2, pool });
  }
});

/** 12 shells (index = the `i` of a `shell` message), each hidden behind a lone rock as seen from the bridge. */
export const SHORE_SHELLS: (Pt & { rock: number })[] = [];
for (let k = 0; k < 6000 && SHORE_SHELLS.length < SHELL_COUNT; k++) {
  const c = polar(TIDE, rnd() * Math.PI * 2, 12 + rnd() * 52), s = 1 + rnd() * 1.1, r = 0.9 * s, rot = rnd() * Math.PI * 2;
  if (tideHeight(c.x, c.z) < 0.8 || slope(c.x, c.z) > 0.6) continue;
  if (Math.hypot(c.x - HEAD.x, c.z - HEAD.z) < 14 || poolAt(c.x, c.z, POOL_RIM + 4) >= 0) continue; // the arch and the pools stay clear
  if (bridgeDist(c.x, c.z) < 15 || pathDist(c) < 6 || !rockFree(c, 7)) continue;
  // the shell lies on the side that is away from the end of the bridge
  const ox = c.x - TIDE_BRIDGE.bx, oz = c.z - TIDE_BRIDGE.bz, ol = Math.hypot(ox, oz);
  const sh = { x: c.x + (ox / ol) * (r + 2.6), z: c.z + (oz / ol) * (r + 2.6) };
  if (tideHeight(sh.x, sh.z) < 0.7 || slope(sh.x, sh.z) > 0.6 || poolAt(sh.x, sh.z, POOL_RIM + 1) >= 0 || !rockFree(sh, 2.5)) continue;
  if (Math.hypot(sh.x - TIDE.x, sh.z - TIDE.z) > TIDE.r - 18 || Math.hypot(sh.x - HEAD.x, sh.z - HEAD.z) < 11) continue;
  if (!SHORE_SHELLS.every(q => Math.hypot(q.x - c.x, q.z - c.z) - r >= 2.5)) continue; // this rock must not sit on an older shell
  SHORE_ROCKS.push({ ...c, r, s, rot, pool: -1 });
  SHORE_SHELLS.push({ ...sh, rock: SHORE_ROCKS.length - 1 });
}
/** These shells are shell-walkers (they look like hermit crabs): they walk away when you reach for them. */
export const SHELL_WALKERS = [SHELL_COUNT - 2, SHELL_COUNT - 1];
export const isShellWalker = (i: number) => SHELL_WALKERS.includes(i);

/** Working ids of the four animals (Lev picks the names children see). Index = the `i` of a `seen` message. */
export const SHORE_ANIMALS = ['sidewalker', 'poolflower', 'rockhat', 'shellwalker'] as const;
export type ShoreAnimal = (typeof SHORE_ANIMALS)[number];
/** One animal: where it lives; `pool` it belongs to (-1 none); side-walkers hide at rock `rock`; a shell-walker is shell `shell`. */
export interface Creature extends Pt { kind: ShoreAnimal; pool: number; rock: number; shell: number; /** its own phase 0..1 so they do not move in step */ ph: number }
export const SHORE_CREATURES: Creature[] = [];
const nearestRock = (p: Pt) => SHORE_ROCKS.reduce((b, q, i) => (Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(SHORE_ROCKS[b].x - p.x, SHORE_ROCKS[b].z - p.z) ? i : b), 0);
SHORE_POOLS.forEach((p, pool) => {
  // pool flowers: three in the water
  const a0 = rnd() * Math.PI * 2;
  for (let k = 0; k < 3; k++) SHORE_CREATURES.push({ kind: 'poolflower', ...polar(p, a0 + k * 2.1 + rnd() * 0.5, 1.4 + rnd() * 2.2), pool, rock: -1, shell: -1, ph: rnd() });
  // rock hats: one on each rock of the pool, on the side of the water
  SHORE_ROCKS.forEach((q, rock) => {
    if (q.pool !== pool) return;
    const d = Math.hypot(p.x - q.x, p.z - q.z);
    SHORE_CREATURES.push({ kind: 'rockhat', x: q.x + ((p.x - q.x) / d) * q.r * 0.7, z: q.z + ((p.z - q.z) / d) * q.r * 0.7, pool, rock, shell: -1, ph: rnd() });
  });
  // side-walkers: two on the sand around the pool
  for (let k = 0, made = 0; k < 60 && made < 2; k++) {
    const c = polar(p, rnd() * Math.PI * 2, POOL_RIM + 0.5 + rnd() * 2.5), ph = rnd();
    if (tideHeight(c.x, c.z) < 0.6 || !rockFree(c, 1.5) || !far(SHORE_CREATURES.filter(q => q.kind === 'sidewalker'), c, 4)) continue;
    SHORE_CREATURES.push({ kind: 'sidewalker', ...c, pool, rock: nearestRock(c), shell: -1, ph }); made++;
  }
});
for (const i of SHELL_WALKERS) if (SHORE_SHELLS[i]) SHORE_CREATURES.push({ kind: 'shellwalker', x: SHORE_SHELLS[i].x, z: SHORE_SHELLS[i].z, pool: -1, rock: SHORE_SHELLS[i].rock, shell: i, ph: rnd() });

/** Every solid circle of the island: rocks and the two legs of the Sea Arch. */
export const SHORE_SOLIDS: (Pt & { r: number })[] = [...SHORE_ROCKS.map(q => ({ x: q.x, z: q.z, r: q.r })), ...ARCH_LEGS];

// ---------------------------------------------------------------- discoveries (rules shared by server and client)
export const SHORE_KINDS = ['pool', 'shell', 'seen', 'arch', 'chest'] as const;
export type ShoreKind = (typeof SHORE_KINDS)[number];
/** how many `i` values each kind has */
export const SHORE_COUNT: Record<ShoreKind, number> = { pool: POOL_COUNT, shell: SHELL_COUNT, seen: SHORE_ANIMALS.length, arch: 1, chest: 1 };
/** The server accepts a discovery when the player is this close to its spot (m). */
export const SHORE_REACH = 6;
/** At most this many `shore` messages a second per player are handled; the rest are dropped without an answer (send again later). */
export const SHORE_PER_SEC = 2;
/** Coins: the gift for the first pool (once per player), the chest behind the arch (once per player). */
export const SHORE_GIFT = 20, SHORE_CHEST_COINS = 30;
/** Coins lying on the island: value 1, at most this many items on the island at once (docs/adr/001), refilled only while someone is there. */
export const SHORE_COINS_MAX = 20;

/** What the server keeps per player (optional in saves). */
export interface ShoreState { pools: number[]; shells: number[]; seen: string[]; arch: boolean; chest: boolean; gift: boolean }
/** What a client gets in `you.shore`: the state plus "has been on the island". */
export interface ShoreView extends ShoreState { visited: boolean }
export const emptyShore = (): ShoreState => ({ pools: [], shells: [], seen: [], arch: false, chest: false, gift: false });
/** all 8 pools seen: the "Shore Explorer" stamp */
export const shoreExplorer = (s: ShoreState | undefined) => !!s && s.pools.length >= POOL_COUNT;

/** The spot of a discovery, or null when `i` is not a whole number in range. For `seen` (i = animal index) it is the animal
 *  of that kind nearest to `near` (animals of one kind live in many places). */
export function shoreSpot(kind: ShoreKind, i: number, near?: Pt): Pt | null {
  if (!Number.isInteger(i) || i < 0 || i >= (SHORE_COUNT[kind] ?? 0)) return null;
  switch (kind) {
    case 'pool': return SHORE_POOLS[i] ?? null;
    case 'shell': return SHORE_SHELLS[i] ?? null;
    case 'arch': return SEA_ARCH;
    case 'chest': return SHORE_CHEST;
    case 'seen': {
      let best: Creature | null = null, bd = Infinity;
      for (const c of SHORE_CREATURES) {
        if (c.kind !== SHORE_ANIMALS[i]) continue;
        const d = near ? Math.hypot(c.x - near.x, c.z - near.z) : 0;
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    }
  }
  return null;
}

// ---------------------------------------------------------------- how the animals behave (pure; the client calls these every frame)
// Inputs are always the LOCAL player: distance to the animal (m) and speed (m/s). Other players are never passed in.

/** frame times do not add up exactly (0.05 × 80 is a hair under 4): timers compare with this slack */
const EPS = 1e-6;
/** slower than this = "standing still" (m/s) */
export const STILL_SPEED = 0.5;
/** "Seen": stand still within SEEN_DIST of an animal that shows itself for SEEN_SECS. */
export const SEEN_DIST = 3, SEEN_SECS = 2;
/** Add up "looking at it" time; it starts again when the player moves, walks away or the animal hides. Seen when the result >= SEEN_SECS. */
export function stepSeen(acc: number, dt: number, dist: number, speed: number, showing: boolean) {
  return showing && dist <= SEEN_DIST && speed < STILL_SPEED ? acc + dt : 0;
}

/** Side-walker (looks like a crab): hides from a player MOVING within WALKER_FEAR m; peeks after WALKER_PEEK s without that, out after WALKER_OUT s. */
export const WALKER_FEAR = 5, WALKER_HIDE_SECS = 1, WALKER_PEEK = 1.5, WALKER_OUT = 4;
export interface WalkerState { mode: 'out' | 'hiding' | 'hidden' | 'peek'; /** 0 = at home on the sand, 1 = tucked in at its rock */ hide: number; /** seconds since it was last scared */ calm: number }
export const walkerStart = (): WalkerState => ({ mode: 'out', hide: 0, calm: WALKER_OUT });
export function stepSideWalker(s: WalkerState, dt: number, dist: number, speed: number): WalkerState {
  if (dist < WALKER_FEAR && speed >= STILL_SPEED) {
    const hide = Math.min(1, s.hide + dt / WALKER_HIDE_SECS);
    return { mode: hide >= 1 ? 'hidden' : 'hiding', hide, calm: 0 };
  }
  if (s.mode === 'out') return s;
  const calm = s.calm + dt;
  if (calm >= WALKER_OUT - EPS) return { mode: 'out', hide: 0, calm: WALKER_OUT };
  const hide = Math.min(1, s.hide + dt / WALKER_HIDE_SECS); // it finishes tucking in before it dares to look
  return { mode: calm >= WALKER_PEEK - EPS ? 'peek' : hide >= 1 ? 'hidden' : 'hiding', hide, calm };
}
/** a side-walker can be "seen" only when it is fully out */
export const walkerShowing = (s: WalkerState) => s.mode === 'out';
/** Where a side-walker is: pacing sideways at home when out, at its rock when hidden (time in seconds). */
export function walkerPos(c: Creature, s: WalkerState, time: number): Pt {
  const rock = SHORE_ROCKS[c.rock], a = c.ph * Math.PI * 2, pace = Math.sin(time * 0.9 + a * 3) * 1.2 * (1 - s.hide);
  const hx = c.x + Math.cos(a) * pace, hz = c.z + Math.sin(a) * pace;
  if (!rock) return { x: hx, z: hz };
  const d = Math.hypot(c.x - rock.x, c.z - rock.z) || 1;
  const tx = rock.x + ((c.x - rock.x) / d) * (rock.r + 0.2), tz = rock.z + ((c.z - rock.z) / d) * (rock.r + 0.2);
  return { x: lerp(hx, tx, s.hide), z: lerp(hz, tz, s.hide) };
}

/** Pool flower (looks like an anemone): closes while the player stands in its pool, opens FLOWER_WAIT s after they step out (a game rule). */
export const FLOWER_WAIT = 6, FLOWER_CLOSE_SECS = 0.6, FLOWER_OPEN_SECS = 1.5;
export interface FlowerState { /** 0 closed … 1 open */ open: number; /** seconds since the player left the pool */ away: number }
export const flowerStart = (): FlowerState => ({ open: 1, away: FLOWER_WAIT });
export function stepPoolFlower(s: FlowerState, dt: number, inPool: boolean): FlowerState {
  if (inPool) return { open: Math.max(0, s.open - dt / FLOWER_CLOSE_SECS), away: 0 };
  const away = Math.min(FLOWER_WAIT, s.away + dt);
  return { open: away >= FLOWER_WAIT - EPS ? Math.min(1, s.open + dt / FLOWER_OPEN_SECS) : s.open, away };
}
export const flowerShowing = (s: FlowerState) => s.open >= 1;

/** Shell-walker (looks like a hermit crab): walks up to SHELLWALK_FAR m away when a moving player reaches for it,
 *  comes back to its place when the player has stood still for SHELLWALK_WAIT s. */
export const SHELLWALK_REACH = 2.5, SHELLWALK_FAR = 3, SHELLWALK_SPEED = 2, SHELLWALK_BACK = 1, SHELLWALK_WAIT = 1;
export interface ShellWalkState { /** metres away from its place, 0 … SHELLWALK_FAR */ off: number; /** unit direction it walked off in */ dx: number; dz: number; /** seconds the player has stood still */ still: number }
export const shellWalkStart = (): ShellWalkState => ({ off: 0, dx: 0, dz: 0, still: 0 });
/** home = the shell's place; (px, pz) and speed = the local player. */
export function stepShellWalker(s: ShellWalkState, dt: number, home: Pt, px: number, pz: number, speed: number): ShellWalkState {
  const at = shellWalkPos(home, s), d = Math.hypot(at.x - px, at.z - pz);
  if (speed >= STILL_SPEED) {
    if (d >= SHELLWALK_REACH || s.off >= SHELLWALK_FAR) return { ...s, still: 0 };
    let { dx, dz } = s;
    if (s.off === 0) { const l = Math.hypot(home.x - px, home.z - pz); dx = l > 1e-6 ? (home.x - px) / l : 1; dz = l > 1e-6 ? (home.z - pz) / l : 0; } // straight away from the player
    return { off: Math.min(SHELLWALK_FAR, s.off + SHELLWALK_SPEED * dt), dx, dz, still: 0 };
  }
  const still = s.still + dt;
  return { ...s, off: still >= SHELLWALK_WAIT - EPS ? Math.max(0, s.off - SHELLWALK_BACK * dt) : s.off, still };
}
export const shellWalkPos = (home: Pt, s: ShellWalkState): Pt => ({ x: home.x + s.dx * s.off, z: home.z + s.dz * s.off });
/** a shell-walker can be picked up (and "seen") only when it is back at its place */
export const shellWalkShowing = (s: ShellWalkState) => s.off === 0;
