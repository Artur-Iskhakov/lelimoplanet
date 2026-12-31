// Base modules players can build, and the Planet Readiness rules.
import { heightAt, slopeAt, isIce } from './terrain';
import { VOLCANO } from './config';
import { NOVA, inBounds, onNova } from './planets';
import { onToy } from './toymoon';
import { onTide } from './shore';
import { FLIP_CLEAR, stoneAt } from './glowside';
import { rocketLevel, type RocketLevel } from './levels';
import { DEPOSITS, DEPOSIT_RADIUS, MINE_REACH, depositAt } from './resources';

export type ModuleId = 'solar' | 'oxygen' | 'pump' | 'greenhouse' | 'habitat' | 'pad' | 'turret' | 'wall' | 'lamp' | 'battery' | 'beacon' | 'school' | 'gym' | 'mine' | 'fuelplant' | 'gate' | 'shieldgen' | 'refinery' | 'cargo' | 'terrarium';

export interface ModuleDef {
  id: ModuleId; name: string; icon: string; price: number; desc: string;
  radius: number;          // footprint for collision and spacing
  stage?: number;          // which readiness stage it feeds (0 oxygen, 1 water, 2 life, 3 colony)
  points?: number;         // readiness points when working
  needsPower?: boolean;
  /** watts this machine needs (machines) or gives (solar by day, battery at night) */
  watts?: number;
  /** hit points: raiders can break it; a broken module does nothing until it is repaired */
  hp: number;
}

export const MODULES: ModuleDef[] = [
  { id: 'solar',      name: 'Solar Panel',      icon: '☀️', price: 20,  radius: 1.2, hp: 30, watts: 900, desc: 'Gives 900 W by day to machines within 14 m. Panels that reach the same machines share their watts.' },
  { id: 'oxygen',     name: 'Oxygen Generator', icon: '🫧', price: 40,  radius: 1.1, hp: 40, stage: 0, points: 5, needsPower: true, watts: 200, desc: 'Makes air for the colonists. Needs 200 W.' },
  { id: 'pump',       name: 'Water Pump',       icon: '💧', price: 45,  radius: 1.1, hp: 40, stage: 1, points: 5, needsPower: true, watts: 300, desc: 'Must stand near water or ice (lake, sea, Ice Caves). Needs 300 W.' },
  { id: 'greenhouse', name: 'Greenhouse',       icon: '🌱', price: 60,  radius: 1.8, hp: 50, stage: 2, points: 5, needsPower: true, watts: 250, desc: 'Grows plants from home and pays coins to your Vault. Needs 250 W. Grows faster with a Water Pump and a Habitat Dome nearby.' },
  { id: 'habitat',    name: 'Habitat Dome',     icon: '🏠', price: 80,  radius: 2.0, hp: 80, stage: 3, points: 5, desc: 'A home for colonists. You respawn here after a knockout.' },
  { id: 'pad',        name: 'Landing Pad',      icon: '🛬', price: 200, radius: 3.2, hp: 160, stage: 3, points: 10, desc: 'Where the Colony Ship lands. Only one counts.' },
  { id: 'turret',     name: 'Laser Turret',     icon: '🔫', price: 80,  radius: 0.9, hp: 90, needsPower: true, watts: 150, desc: 'Zaps bots and enemy astronauts within 16 m. Needs 150 W.' },
  { id: 'wall',       name: 'Wall',             icon: '🧱', price: 5,   radius: 1.0, hp: 150, desc: 'Blocks bots, monsters and players. Very tough — build walls around what matters.' },
  { id: 'lamp',       name: 'Light Post',       icon: '💡', price: 6,   radius: 0.4, hp: 10, desc: 'Lights up your base at night.' },
  { id: 'battery',    name: 'Battery',          icon: '🔋', price: 35,  radius: 0.9, hp: 30, watts: 600, desc: 'Charged by a Solar Panel within 14 m by day. At night it gives 600 W to machines within 14 m.' },
  { id: 'beacon',     name: 'Command Beacon',   icon: '📡', price: 60,  radius: 1.3, hp: 150, desc: 'The heart of your base (one per player). Greenhouse coins collect here with +50% — press E to move them to your Vault. If raiders break it, they take 30% and occupy your base for a day.' },
  { id: 'school',     name: 'School',           icon: '🏫', price: 120, radius: 2.2, hp: 90, stage: 3, points: 5, needsPower: true, watts: 200, desc: 'Where the colonists\' children learn. Rocket level 4 and up needs a working School. Needs 200 W.' },
  { id: 'gym',        name: 'Gym',              icon: '🏃', price: 70,  radius: 1.6, hp: 60, needsPower: true, watts: 150, desc: 'Running machines! Press E next to it and train for 15 s: you run 15% faster for 10 minutes. Needs 150 W.' },
  { id: 'mine',       name: 'Mine',             icon: '⛏️', price: 90,  radius: 1.4, hp: 70, needsPower: true, watts: 250, desc: 'Build it ON an ore or ice deposit: every 30 s it digs 1 (a rich deposit: 2) into your team\'s storage. One mine per deposit — other clans want it too! Needs 250 W.' },
  { id: 'fuelplant',  name: 'Fuel Plant',       icon: '⛽', price: 110, radius: 1.8, hp: 70, needsPower: true, watts: 400, desc: 'Electrolysis: splits water (ice) into hydrogen and oxygen. Every 30 s it turns 2 ice into 1 rocket fuel. Rocket level 4+ needs fuel. Needs 400 W.' },
  { id: 'gate',       name: 'Gate',             icon: '🚪', price: 15,  radius: 1.0, hp: 150, desc: 'A wall that lets YOUR team and your allies walk through — monsters and enemies are blocked. E next to it with ore: reinforce it.' },
  { id: 'shieldgen',  name: 'Shield Generator', icon: '🛡️', price: 150, radius: 1.3, hp: 100, needsPower: true, watts: 500, desc: 'A force field: your team\'s buildings within 12 m take only HALF damage (raids, monsters, meteors). Needs 500 W.' },
  { id: 'refinery',   name: 'Crystal Refinery', icon: '⚗️', price: 140, radius: 1.6, hp: 80, needsPower: true, watts: 400, desc: 'ONLY on Libi Planet: melts the pink Libi crystals in the ground into rocket fuel — 1 ⛽ every 30 s, no ice needed. The fuel stays in your Libi storage until a Cargo Launcher ships it home. Needs 400 W.' },
  { id: 'cargo',      name: 'Cargo Launcher',   icon: '📦', price: 160, radius: 2.0, hp: 100, needsPower: true, watts: 300, desc: 'ONLY on Libi Planet: every 30 s a small cargo rocket flies up to 8 ore, ice or fuel from your Libi storage home to Leo Planet. Needs 300 W.' },
  { id: 'terrarium',  name: 'Worm Terrarium',   icon: '🪱', price: 30,  radius: 1.3, hp: 40, desc: 'A closed dish with computer worms, shown much bigger than real (a real one is about 1 mm long). Press E to tap the glass and watch! What happens after many taps?' },
];
export const MODULE_BY_ID = Object.fromEntries(MODULES.map(m => [m.id, m])) as Record<ModuleId, ModuleDef>;
/** True only for real module ids. */
export const isModuleId = (id: unknown): id is ModuleId => typeof id === 'string' && Object.hasOwn(MODULE_BY_ID, id);
export const MODULE_INDEX = Object.fromEntries(MODULES.map((m, i) => [m.id, i])) as Record<ModuleId, number>;

/** 🧮 No building limit (by decision) — but after a player's first 60 buildings every next one costs 2% more
 *  (the 61st +2%, the 70th +20%, the 110th +100%). One player can't cheaply fill the whole planet. */
export const CHEAP_BUILDINGS = 60, GROW_PER_BUILDING = 0.02;
export function buildPrice(type: ModuleId, owned: number, engineer = false) {
  const base = MODULE_BY_ID[type].price * (1 + GROW_PER_BUILDING * Math.max(0, owned + 1 - CHEAP_BUILDINGS));
  return Math.ceil(engineer ? base * 0.9 : base);
}

export const BUILD_GRID = 2;
export const POWER_RANGE = 14;
/** Technical safety net for the server and slower laptops — not a game rule (there is no limit per player). */
export const MAX_MODULES_ON_PLANET = 2000;
/** 🏃 Gym (Lev): train 15 s next to a working Gym of your team → run 15% faster for 10 minutes. */
export const GYM_SECONDS = 15, FIT_MINUTES = 10, FIT_MUL = 1.15;
export const STAGE_CAP = 25;
export const STAGES = [
  { name: 'Oxygen', icon: '🫧', goal: 'Build powered Oxygen Generators' },
  { name: 'Water', icon: '💧', goal: 'Build powered Water Pumps near water' },
  { name: 'Life', icon: '🌱', goal: 'Build powered Greenhouses' },
  { name: 'Colony', icon: '🏠', goal: 'Build Habitat Domes and a Landing Pad' },
];

/** A placed module. rot = 0..3 (quarter turns). */
export interface Placed {
  id: number; type: ModuleId; x: number; z: number; rot: number; owner: string; powered?: boolean;
  /** hit points left (missing = full) */ hp?: number;
  /** Command Beacon: coins stored, and the clan occupying this base (until the time in ms) */
  store?: number; occupiedBy?: number; occupiedUntil?: number;
  /** the players of the occupying clan at the moment of capture (they share the income) */
  occupiers?: string[];
  /** 🧱 wall / gate level (1–3) */
  lvl?: number;
  /** 🔧 tuned with Lab knowledge: works 25% better until this time (ms) */
  tunedUntil?: number;
  /** ⬆️ Mk II / Mk III (the owner's research upgrade for this kind of building; missing = 1) */
  mk?: number;
  /** 📻 HQ already paid half of this damage (until it is repaired) */
  hqPaid?: boolean;
}

/** 🧱 Walls and gates can be reinforced with ore: level 2 = ×2 HP, level 3 = ×3.3 HP. */
export const WALL_LEVELS = [1, 2, 3.3];
export const REINFORCE_ORE = [0, 5, 10]; // ore to reach level 2, level 3
export const reinforceable = (t: ModuleId) => t === 'wall' || t === 'gate';
/** Full hit points of a building (with its level). */
export const maxHpOf = (m: Pick<Placed, 'type' | 'lvl' | 'mk'>) => Math.round(MODULE_BY_ID[m.type].hp * (WALL_LEVELS[(m.lvl ?? 1) - 1] ?? 1) * (m.type === 'habitat' || m.type === 'wall' || m.type === 'gate' ? 1 + 0.25 * ((m.mk ?? 1) - 1) : 1));
/** ⬆️ Watts with Mk II / Mk III: sources give more, machines need less. */
const MK_WATTS: Partial<Record<ModuleId, [number, number, number]>> = { solar: [900, 1100, 1300], battery: [600, 750, 900], oxygen: [200, 150, 110], pump: [300, 230, 170] };
export const wattsOf = (m: Pick<Placed, 'type' | 'mk'>) => MK_WATTS[m.type]?.[(m.mk ?? 1) - 1] ?? MODULE_BY_ID[m.type].watts ?? 0;
/** ⬆️ Turret reach with Mk II / Mk III (before tuning). */
export const turretRange = (m: Pick<Placed, 'mk'>) => 16 + 3 * ((m.mk ?? 1) - 1);
/** 🛡️ Force field: a working Shield Generator protects its team's buildings this close. */
export const SHIELD_RADIUS = 12, SHIELD_FACTOR = 0.5;
export const hpOf = (m: Placed) => m.hp ?? maxHpOf(m);
/** A broken module (0 HP): no power, no readiness, walls let everyone through. */
export const isBroken = (m: Placed) => hpOf(m) <= 0;
/** Coins to repair a module: half its price × the part that is damaged (at least 1). */
export const repairCost = (m: Placed) => { const def = MODULE_BY_ID[m.type]; const lost = 1 - hpOf(m) / maxHpOf(m); return lost <= 0 ? 0 : Math.max(1, Math.ceil(def.price * 0.5 * lost)); };

/** Circles that block movement for a placed module. */
export function moduleSolids(m: Placed): { x: number; z: number; r: number }[] {
  const def = MODULE_BY_ID[m.type];
  if ((m.type === 'wall' || m.type === 'gate') && isBroken(m)) return []; // a broken wall has a hole
  if (m.type === 'wall' || m.type === 'gate') {
    const a = (m.rot * Math.PI) / 2, dx = Math.cos(a), dz = -Math.sin(a);
    return [-0.6, 0, 0.6].map(o => ({ x: m.x + dx * o, z: m.z + dz * o, r: 0.45 }));
  }
  if (m.type === 'pad') return []; // you can walk on the pad
  return [{ x: m.x, z: m.z, r: def.radius * 0.85 }];
}

export const snap = (v: number) => Math.round(v / BUILD_GRID) * BUILD_GRID;

export function nearWater(x: number, z: number) {
  for (let a = 0; a < 16; a++) for (const r of [6, 12, 18]) {
    const sx = x + Math.cos(a / 16 * Math.PI * 2) * r, sz = z + Math.sin(a / 16 * Math.PI * 2) * r;
    if (heightAt(sx, sz) < -0.3 || isIce(sx, sz)) return true; // water, or ice to melt
  }
  return false;
}

/** Shared placement rules (server enforces, client previews). Returns an error text or null if OK. */
export function placementError(type: ModuleId, x: number, z: number, existing: Iterable<Placed>, camps: { x: number; z: number }[]): string | null {
  const def = MODULE_BY_ID[type];
  if (!def) return 'Unknown module.';
  if (onToy(x, z)) return 'Toy Moon is a playground — no building here.';
  if (onTide(x, z)) return 'Tide Shore is a quiet place — no building here.';
  if (stoneAt(x, z, FLIP_CLEAR + def.radius) >= 0) return 'Too close to a flip stone.';
  if (onNova(x)) {
    if (type === 'pad') return 'Libi Planet has a spaceport — Landing Pads are built on Leo Planet.';
    if (Math.hypot(x - NOVA.x, z - NOVA.z) < NOVA.portR + 10) return 'Too close to the spaceport.';
  }
  else if (type === 'refinery' || type === 'cargo') return `The ${def.name} works only on Libi Planet — fly there in your rocket.`;
  else if (Math.hypot(x, z) < 24) return 'Too close to the plaza.';
  if (!inBounds(x, z, 8)) return 'Too close to the edge of the world.';
  if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < 18) return 'Too hot — that\'s the volcano crater!';
  if (heightAt(x, z) < 0.6 && !isIce(x, z)) return 'Can\'t build in water.';
  if (slopeAt(x, z) > (type === 'wall' || type === 'gate' || type === 'lamp' ? 0.9 : 0.6)) return 'Too steep here.';
  if (camps.some(c => Math.hypot(c.x - x, c.z - z) < 10)) return 'Too close to a crew camp.';
  for (const m of existing) {
    const other = MODULE_BY_ID[m.type];
    const wallish = (t: ModuleId) => t === 'wall' || t === 'gate';
    const min = wallish(type) && wallish(m.type) ? 1.9 : def.radius + other.radius;
    if (Math.hypot(m.x - x, m.z - z) < min - 0.01) return 'Something is already here.';
  }
  if (type === 'pump' && !nearWater(x, z)) return 'A Water Pump must stand near water.';
  if (type === 'mine') {
    const dep = depositAt(x, z, MINE_REACH);
    if (!dep) return 'A Mine must stand on an ore or ice deposit (look for the glowing crystals).';
    for (const m of existing) if (m.type === 'mine' && Math.hypot(m.x - dep.x, m.z - dep.z) <= MINE_REACH + 0.5) return 'This deposit already has a mine.';
  } else if (DEPOSITS.some(d => Math.hypot(d.x - x, d.z - z) < DEPOSIT_RADIUS + def.radius)) return 'Keep deposits free — only a Mine can stand there.';
  return null;
}

export interface GridInfo { supply: number; used: number; count: number; sources: number }

/** Which machines have power — real watts, shared in a grid.
 *  By day each Solar Panel gives 900 W; at night each Battery that a panel can charge (a panel within 14 m) gives 600 W.
 *  Sources and the machines within 14 m of them join into one grid: all their watts are added up and shared.
 *  Machines are switched on in build order while the grid still has enough watts for the next one.
 *  So: panels needed = total watts ÷ watts per panel, rounded UP — the same maths as in the Lab.
 *  Returns, for every source, the grid it belongs to. */
export function computePower(mods: Placed[], night = false, batteryMul = 1): Map<number, GridInfo> {
  const machines = mods.filter(m => MODULE_BY_ID[m.type].needsPower).sort((a, b) => a.id - b.id);
  for (const m of machines) m.powered = false;
  const working = mods.filter(m => !isBroken(m));
  const near = (a: Placed, b: Placed) => Math.hypot(a.x - b.x, a.z - b.z) <= POWER_RANGE;
  const sources = night
    ? working.filter(b => b.type === 'battery' && working.some(s => s.type === 'solar' && near(s, b)))
    : working.filter(m => m.type === 'solar');
  // union-find over sources: two sources are in one grid when a machine is in range of both
  const parent = new Map<number, number>(sources.map(s => [s.id, s.id]));
  const find = (id: number): number => { let r = id; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(id, r); return r; };
  const reach = new Map<number, Placed[]>(); // machine id → sources in range
  for (const m of machines) {
    const rs = sources.filter(s => near(s, m));
    reach.set(m.id, rs);
    for (let i = 1; i < rs.length; i++) parent.set(find(rs[i].id), find(rs[0].id));
  }
  const grids = new Map<number, GridInfo>();
  for (const s of sources) {
    const g = grids.get(find(s.id)) ?? { supply: 0, used: 0, count: 0, sources: 0 };
    g.supply += Math.round(wattsOf(s) * (s.type === 'battery' ? batteryMul : 1) * ((s.tunedUntil ?? 0) > Date.now() ? 1.25 : 1)); g.sources++; // 🔧 tuned: +25%
    grids.set(find(s.id), g);
  }
  for (const m of machines) {
    const rs = reach.get(m.id)!;
    if (!rs.length || isBroken(m)) continue;
    const g = grids.get(find(rs[0].id))!, w = wattsOf(m);
    if (g.used + w <= g.supply) { m.powered = true; g.used += w; g.count++; }
  }
  for (const m of mods) if (!MODULE_BY_ID[m.type].needsPower) m.powered = !isBroken(m);
  return new Map(sources.map(s => [s.id, grids.get(find(s.id))!]));
}

/** The team a building belongs to: its owner's clan, or 'free' for all players without a clan. */
export type TeamOf = (owner: string) => string;
export const FREE_TEAM = 'free';

/** Power works only inside a team: a clan's panels never feed another clan's machines (players without a clan share one grid). */
export function computePowerTeams(mods: Placed[], teamOf: TeamOf, night = false, batteryMul?: (team: string) => number): Map<number, GridInfo> {
  const groups = new Map<string, Placed[]>();
  for (const m of mods) { const k = teamOf(m.owner); const g = groups.get(k); if (g) g.push(m); else groups.set(k, [m]); }
  const all = new Map<number, GridInfo>();
  for (const [k, g] of groups) for (const [id, info] of computePower(g, night, batteryMul?.(k) ?? 1)) all.set(id, info);
  return all;
}

/** Power at a spot (for the build-mode planner): the grids a new machine here would join, by day and at night. */
export function powerAt(mods: Placed[], x: number, z: number) {
  const copy = mods.map(m => ({ ...m }));
  const inRange = (m: Placed) => Math.hypot(m.x - x, m.z - z) <= POWER_RANGE;
  const sum = (night: boolean) => {
    const rep = computePower(copy, night);
    const seen = new Set<GridInfo>();
    let n = 0;
    for (const m of copy) { const g = rep.get(m.id); if (g && inRange(m)) { n++; seen.add(g); } }
    let supply = 0, spare = 0;
    for (const g of seen) { supply += g.supply; spare += g.supply - g.used; }
    const unpowered = copy.filter(m => MODULE_BY_ID[m.type].needsPower && !m.powered && inRange(m)).reduce((a, m) => a + wattsOf(m), 0);
    return { n, supply, spare, unpowered };
  };
  return { day: sum(false), night: sum(true) };
}

/** A greenhouse grows as fast as its SMALLEST input (the limiting factor, as in the Lab):
 *  ☀️ light = it has power, 💧 water = a working Water Pump within 14 m, 🌫 CO₂ = a Habitat Dome within 14 m (colonists breathe it out).
 *  Each input is full (1) or poor (0.5); no power = no growth. Coins every 30 s = 2 × the smallest input. */
export function greenhouseGrowth(m: { x: number; z: number; powered?: boolean }, mods: Placed[]) {
  const near = (o: Placed) => Math.hypot(o.x - m.x, o.z - m.z) <= POWER_RANGE;
  const light = m.powered ? 1 : 0;
  const water = mods.some(o => o.type === 'pump' && o.powered && near(o)) ? 1 : 0.5;
  const co2 = mods.some(o => o.type === 'habitat' && near(o)) ? 1 : 0.5;
  const growth = Math.min(light, water, co2);
  return { light, water, co2, growth, coins: Math.round(growth * 2) };
}

/** What the last 5% of the planet readiness waits for, in simple words. */
export const LACKS = { pad: '🚀 a powered Landing Pad', turret: '🛡️ a powered Laser Turret near the Landing Pad', school: '🏫 a powered School', fuel: '⛽ more rocket fuel' } as const;
export type Lack = keyof typeof LACKS;

/** Planet readiness for a rocket level: each stage counts only when the stage before it is full.
 *  `mods` = modules with their DAYTIME power; `nightMods` (same order) = with night power, used on 🌙 levels.
 *  parts are percent (0–25 each): points ÷ points needed × 25. */
export function readiness(mods: Placed[], lv: RocketLevel = rocketLevel(1), nightMods?: Placed[], fuel = 0) {
  const nightOn = new Map((nightMods ?? []).map(m => [m.id, !!m.powered]));
  const works = (m: Placed) => !!m.powered && (!lv.night || !nightMods || nightOn.get(m.id) === true);
  const raw = [0, 0, 0, 0];
  let pad = false, guarded = false, school = false;
  for (const m of mods) {
    const def = MODULE_BY_ID[m.type];
    if (def.stage === undefined || !works(m)) continue;
    if (m.type === 'pad') {
      if (pad) continue;
      pad = true;
      guarded = mods.some(t => t.type === 'turret' && works(t) && Math.hypot(t.x - m.x, t.z - m.z) <= POWER_RANGE);
    }
    if (m.type === 'school') school = true;
    raw[def.stage] += def.points! * ((m.tunedUntil ?? 0) > Date.now() ? 1.25 : 1); // 🔧 tuned machines count 25% more
  }
  const parts = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    if (i > 0 && parts[i - 1] < STAGE_CAP) break;
    parts[i] = Math.min(STAGE_CAP, Math.floor((raw[i] * STAGE_CAP) / (i === 0 ? lv.oxygenPoints : lv.points)));
  }
  // the last 5% needs a Landing Pad (guarded by a turret on 🛡 levels)
  // (and a working School on 🏫 levels)
  // (and enough ⛽ rocket fuel on fuel levels)
  const lacks: Lack | undefined = !pad ? 'pad' : lv.guard && !guarded ? 'turret' : lv.school && !school ? 'school' : fuel < lv.fuel ? 'fuel' : undefined;
  const miss = lacks && parts[3] > STAGE_CAP - 5 ? lacks : undefined; // enough points, one thing is still missing: the HUD names it
  if (lacks) parts[3] = Math.min(parts[3], STAGE_CAP - 5);
  const total = parts.reduce((a, b) => a + b, 0);
  const stage = parts.findIndex(p => p < STAGE_CAP);
  return { parts, total, stage: stage === -1 ? 4 : stage, pad, guarded, raw, miss };
}
