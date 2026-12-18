// 🪰 Neuro Lab: the fly's world. Pure logic (no DOM, no three.js): VIZ renders it.
// Arena, T-maze, drops, odour plumes, shadow, air puffs, sensors, the body (motor Hz -> movement) and the
// navigation glue (mushroom-body valence -> steering). Units: millimetres and milliseconds. y points "down" on the
// top-down view, th = heading in radians, the RIGHT of the fly is (-sin th, cos th).
//
// Arena / sensors / body logic ported from FLY67 src/arena.js, MIT, (c) 2026 Ruben Gexhaw, https://github.com/znatgost/fly67
// (the "six-seven" easter egg is dropped; randomness is seeded so runs are repeatable).
//
// Everything marked MODEL is NOT from the connectome: it stands for body mechanics, muscles, the ventral nerve cord,
// the lateral horn and other circuits that are not simulated.

import { mulberry32, valueNoise } from '../../../shared/rng';
import type { SpikingSense } from './types';
import { type OdorEncoder, type OdorId, ODORS, VINEGAR_HIGH, innateValence, odorById, odorEncoder, odorVector } from './odors';

const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const smooth = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** MODEL: body kinematics per Hz of descending-neuron firing (hand-tuned in FLY67: the nerve cord and legs are not in the brain connectome). */
export const MOTOR_GAIN = {
  forwardPerHz: 0.22, // mm/s per Hz of mean P9 (DNp09); Bidaye et al. 2020
  backPerHz: 0.35, // mm/s per Hz of MDN (moonwalker); Bidaye et al. 2014
  turnDNa02: 0.055, // rad/s per Hz of DNa02 R-L difference; Rayshubskiy 2020 / Yang 2024
  turnP9: 0.03, // rad/s per Hz of P9 R-L difference
};

/** MODEL constants of the world and the navigation glue. */
export const MODEL = {
  /** arena radius, mm (FLY67) */
  arenaR: 24,
  /** how far the body may go toward the wall, mm (FLY67) */
  wallMargin: 1.6,
  /** head is 1.5 mm ahead of the body centre (FLY67) */
  headReach: 1.5,
  /** antennae are 0.3 mm apart in a real fly; x3 in the game so the left-right gradient is usable (spec 6) */
  antennaSpacing: 0.9,
  /** taste Hz when the head touches a drop (FLY67) */
  tasteHz: { sugar: 110, bitter: 160, water: 150 } as Record<string, number>,
  /** Johnston's organ Hz while an air puff blows (FLY67) */
  puffHz: 160,
  /** puff length, ms (FLY67) */
  puffMs: 400,
  /** Gaussian plume width, mm (spec 6) */
  plumeSigma: 6,
  /** plume noise: relative amplitude of the slow concentration wobble */
  plumeNoise: 0.1,
  /** odours weaker than this are not smelt at all (receptor threshold); also what the brain sees as "no smell" */
  odorThreshold: 0.02,
  /** a drop lasts about 20 s of eating at 0.05 per s (FLY67) */
  eatRate: 0.05,
  /** navigation: steering Hz per unit relative gradient x drive. With 0.055 rad/s per Hz that is about 1.1 rad/s per 0.1 relative gradient */
  steerGain: 200,
  /** navigation: largest DNa02 Hz we ask for */
  steerMaxHz: 70,
  /** walking drive (P9/DNp09) when hungry / fed, Hz. 70 Hz x 0.22 = 15 mm/s (real flies walk 0 to ~20 mm/s) */
  walkHungryHz: 70,
  walkFedHz: 38,
  /** OU noise on walking: stationary sigma (Hz) and time constant (s) */
  walkNoiseSigma: 14,
  walkNoiseTau: 2.5,
  /** OU noise on turning: sigma (Hz of DNa02 difference) and time constant (s): a slow random walk of heading */
  turnNoiseSigma: 9,
  turnNoiseTau: 1.2,
  /** run-and-tumble: turn noise multiplier when the smell gets worse and we want it (klinotaxis) */
  tumbleGain: 3,
  /** fly stops to eat: walking drive is cut by this fraction when the head is on sugar and the fly is hungry */
  sugarStop: 0.7,
  /** eating sugar for this long (ms) makes the fly fed */
  fullAfterMs: 3000,
  /** hunger comes back over this time, ms of sim time */
  hungerReturnMs: 120_000,
  /** fed fly: sugar taste is weaker (MN9 less likely), 0.45 of full */
  fedTasteGain: 0.45,
  /** obstacle "whiskers": lookahead mm and side angle, rad */
  whiskerLen: 3.2,
  whiskerAngle: 0.7,
  /** DNa02 Hz of the wall-avoidance turn */
  wallSteerHz: 45,
  /**
   * course control, s (0 = off): a slow adaptive trim cancels a CONSTANT turning bias of the body. Real flies keep a
   * straight course with visual (optomotor) and proprioceptive feedback, which is not simulated. Needed because the
   * whole-brain model itself turns right: with symmetric P9 drive at 70 Hz it fires DNa02 R ≈ 12 Hz vs L ≈ 3 Hz (FlyWire
   * v783, measured 2026-11-21), which sent 25 of 32 naive flies into the right T-maze arm. Turns shorter than a few
   * seconds (smell steering, noise, walls) pass almost unchanged.
   */
  courseTrimTau: 10,
  /** looming escape: cool-down, ms (FLY67) */
  escapeCooldownMs: 1500,
  /** T-maze corridor half width and layout, mm */
  tmazeHalfWidth: 2.4,
  tmazeStart: { x: 0, y: 14 },
  tmazeJunctionY: -2,
  tmazeArm: 16,
  /** a choice is registered when the body goes this far into an arm, mm */
  tmazeChoiceX: 7,
  /** vinegar "too strong" narration fires above this concentration (Semmelhack & Wang 2009 DM5 switch) */
  vinegarStrong: VINEGAR_HIGH,
};

export type DropKind = 'sugar' | 'bitter' | 'water';
export interface Drop { x: number; y: number; kind: DropKind; r: number; amount: number }
export interface OdorSource { id: number; odor: OdorId; x: number; y: number; strength: number; sigma: number }
export interface Threat { x: number; y: number; size: number; holding: boolean; auto?: number }
export interface Puff { x: number; y: number; side: 'L' | 'R'; until: number; t0: number }
export type Layout = 'arena' | 'tmaze';

/** Same fields as FLY67 arena.fly (arena3d.js reads exactly these). */
export interface FlyBody {
  x: number; y: number; th: number;
  /** gait phase (legs): grows with distance walked */
  gait: number;
  /** 0..1 proboscis out and eating */
  feed: number;
  /** 0..1 front legs on antennae */
  groom: number;
  /** 1 -> 0 while flying after an escape (0 = on the ground) */
  fly: number;
  flyFrom: { x: number; y: number } | null;
  flyTo: { x: number; y: number; th: number } | null;
  /** 0..1 wings spread */
  wings: number;
  /** mm/s forward, signed */
  speed: number;
  /** rad/s */
  omega: number;
}

export type WorldEventName =
  | 'escape' | 'landed' | 'ateSugar' | 'tasted' | 'groomed' | 'reachedGoal' | 'choice'
  | 'fed' | 'hungry' | 'puff' | 'loom' | 'state' | 'vinegarTooStrong' | 'dropGone';
export interface WorldEvent { id: number; name: WorldEventName; t: number; data?: Record<string, number | string | boolean | null> }

export interface WorldOptions {
  seed?: number;
  layout?: Layout;
  /** glomerulus names in the order of MBData.glomeruli (the odour vectors use this order) */
  glomeruli?: readonly string[];
}

export interface Drives { walkL: number; walkR: number; steerL: number; steerR: number }
export interface WorldSense {
  /** taste, Johnston's organ, loom (walk/steer are filled by drives()) */
  spiking: Omit<SpikingSense, 'walkL' | 'walkR' | 'steerL' | 'steerR'>;
  /** glomerular activation 0..1 at the left / right antenna and their mean. Buffers are REUSED on every call: copy if you keep them. */
  odorL: Float32Array; odorR: Float32Array; odorMean: Float32Array;
  /** concentration of each odour at the head (after the detection threshold), only odours that are smelt */
  conc: Partial<Record<OdorId, number>>;
}
/** What the page tells the world about the learning centre. */
export interface MBInput {
  /** learned valence of the CURRENT smell (squashed, -1..1) */
  valence: number;
  /** optional: learned valence of each odour alone (from `probe`), makes the T-maze choice between two odours possible */
  byOdor?: Partial<Record<OdorId, number>>;
}

/** time step of the very first navigation call (before any update), ms */
const NAV_DT_MS = 1000 / 30;

export const DEFAULT_GLOMERULI: readonly string[] = [...new Set(ODORS.flatMap(o => Object.keys(o.profile)).concat('DM5'))].sort();

interface Seg { ax: number; ay: number; bx: number; by: number }

export class World {
  readonly R = MODEL.arenaR;
  layout: Layout = 'arena';
  fly: FlyBody = { x: 0, y: 3, th: -Math.PI / 2, gait: 0, feed: 0, groom: 0, fly: 0, flyFrom: null, flyTo: null, wings: 0, speed: 0, omega: 0 };
  drops: Drop[] = [];
  odors: OdorSource[] = [];
  /** uniform odour everywhere (training phases: the whole tube smells of it), odour id -> concentration */
  ambient: Partial<Record<OdorId, number>> = {};
  threat: Threat | null = null;
  puffs: Puff[] = [];
  /** wind pushes plumes downwind by this vector, mm (optional) */
  wind = { x: 0, y: 0 };
  trail: { x: number; y: number }[] = [];
  /** smoothed motor rates (Hz) */
  motor: Record<string, number> = {};
  /** sim time, ms */
  simT = 0;
  /** hunger 0 (fed) .. 1 (starved) */
  hunger = 1;
  /** current behaviour label: resting | walking | backing up | feeding | grooming | flying */
  state = 'resting';
  /** the two arms of the T-maze (odour id or null) */
  arms: { L: OdorId | null; R: OdorId | null } = { L: null, R: null };
  /** optional target: emits `reachedGoal` once when the body gets within r */
  goal: { x: number; y: number; r: number } | null = null;
  onEvent: ((e: WorldEvent) => void) | null = null;
  /**
   * 🪰 Fly School stage `drive` (GAME_RULE): when set, the walk / steer drives come ONLY from here (the wire pad) and the
   * navigation glue is off, so a fly with no wire switched on rests. null = the fly walks and steers by itself.
   */
  manual: Drives | null = null;
  /** switch the wire pad on (its drives object, read every step) or off; the drives change at once, not one frame later */
  setManual(d: Drives | null) { this.manual = d; if (d) { this.d.walkL = d.walkL; this.d.walkR = d.walkR; this.d.steerL = d.steerL; this.d.steerR = d.steerR; } }

  readonly glomeruli: readonly string[];
  private rng: () => number;
  private seed: number;
  private segs: Seg[] = [];
  private eventLog: WorldEvent[] = [];
  private nextEventId = 1;
  private nextSourceId = 1;
  private lastEscape = -1e9;
  private threatSince: number | null = null;
  private touching: DropKind | null = null;
  private sugarEat = 0;
  private sugarEatTotal = 0;
  private fedFlag = false;
  private goalHit = false;
  private choiceLocked = false;
  private groomHigh = false;
  private strongVinegar = false;
  private strongVinegarAt = -1e9;
  private lastStateLabel = '';
  // navigation state
  private walkNoise = 0;
  private turnNoise = 0;
  private tumble = 1;
  private prevConc = 0;
  private avoidSide = 1;
  /** running estimate of the body's constant turning bias, rad/s (course control) */
  private omegaBias = 0;
  private trimAge = 0;
  private d: Drives = { walkL: 0, walkR: 0, steerL: 0, steerR: 0 };
  private bufL: Float32Array; private bufR: Float32Array; private bufM: Float32Array;
  private enc: OdorEncoder;
  private mixL: Record<string, number> = {}; private mixR: Record<string, number> = {}; private mixM: Record<string, number> = {};

  constructor(opts: WorldOptions = {}) {
    this.seed = opts.seed ?? 1;
    this.rng = mulberry32(this.seed);
    this.glomeruli = opts.glomeruli ?? DEFAULT_GLOMERULI;
    this.bufL = new Float32Array(this.glomeruli.length);
    this.bufR = new Float32Array(this.glomeruli.length);
    this.bufM = new Float32Array(this.glomeruli.length);
    this.enc = odorEncoder(this.glomeruli);
    this.setLayout(opts.layout ?? 'arena');
    this.avoidSide = this.rng() < 0.5 ? -1 : 1;
    this.navigate({ valence: 0 }, NAV_DT_MS);
  }

  // ------------------------------------------------------------ random helpers (seeded)
  rand() { return this.rng(); }
  /** standard normal */
  private gauss() { const u = Math.max(1e-9, this.rng()); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * this.rng()); }
  /** one step of an Ornstein-Uhlenbeck process with stationary sigma */
  private ou(x: number, sigma: number, tau: number, dt: number) { return x + (-x / tau) * dt + sigma * Math.sqrt((2 / tau) * dt) * this.gauss(); }

  // ------------------------------------------------------------ layout
  setLayout(layout: Layout) {
    this.layout = layout;
    if (layout === 'tmaze') {
      const y = MODEL.tmazeJunctionY, a = MODEL.tmazeArm;
      this.segs = [
        { ax: MODEL.tmazeStart.x, ay: MODEL.tmazeStart.y, bx: 0, by: y },
        { ax: -a, ay: y, bx: a, by: y },
      ];
    } else this.segs = [];
    this.resetFly();
  }
  /** T-maze: put the two odours at the ends of the arms (clears other odour sources). */
  setTMaze(left: OdorId | null, right: OdorId | null, strength = 1, sigma = 7) {
    if (this.layout !== 'tmaze') this.setLayout('tmaze');
    this.odors = []; this.arms = { L: left, R: right };
    const y = MODEL.tmazeJunctionY, a = MODEL.tmazeArm - 1;
    if (left) this.addOdor(left, -a, y, strength, sigma);
    if (right) this.addOdor(right, a, y, strength, sigma);
    this.choiceLocked = false;
  }
  /** wall segments of the T-maze (for drawing), with the corridor half width */
  get walls() { return { segs: this.segs, halfWidth: MODEL.tmazeHalfWidth }; }

  private nearestOnSegs(x: number, y: number) {
    let best = Infinity, px = x, py = y;
    for (const s of this.segs) {
      const dx = s.bx - s.ax, dy = s.by - s.ay, l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? clamp(((x - s.ax) * dx + (y - s.ay) * dy) / l2, 0, 1) : 0;
      const qx = s.ax + dx * t, qy = s.ay + dy * t, d = Math.hypot(x - qx, y - qy);
      if (d < best) { best = d; px = qx; py = qy; }
    }
    return { d: best, px, py };
  }
  /** is (x, y) walkable ground? `margin` shrinks the free space (mm) */
  isFree(x: number, y: number, margin = 0) {
    if (this.layout === 'arena') return Math.hypot(x, y) < this.R - margin;
    return this.nearestOnSegs(x, y).d < MODEL.tmazeHalfWidth - margin;
  }
  private clampFree(x: number, y: number): [number, number] {
    if (this.layout === 'arena') {
      const r = Math.hypot(x, y), lim = this.R - MODEL.wallMargin;
      return r > lim ? [x * lim / r, y * lim / r] : [x, y];
    }
    const n = this.nearestOnSegs(x, y), lim = MODEL.tmazeHalfWidth - 0.4;
    if (n.d <= lim) return [x, y];
    return [n.px + (x - n.px) * lim / n.d, n.py + (y - n.py) * lim / n.d];
  }

  /** Put the fly back at the start of the current layout (or at a given pose) and forget the current choice. */
  resetFly(pose?: { x?: number; y?: number; th?: number }) {
    const f = this.fly;
    const start = this.layout === 'tmaze' ? { x: MODEL.tmazeStart.x, y: MODEL.tmazeStart.y, th: -Math.PI / 2 } : { x: 0, y: 3, th: -Math.PI / 2 };
    f.x = pose?.x ?? start.x; f.y = pose?.y ?? start.y; f.th = pose?.th ?? start.th;
    f.fly = 0; f.flyFrom = f.flyTo = null; f.wings = 0; f.feed = 0; f.groom = 0; f.speed = 0; f.omega = 0;
    this.trail = []; this.choiceLocked = false; this.goalHit = false; this.touching = null; this.sugarEat = 0;
  }
  setHunger(h: number) { this.hunger = clamp(h, 0, 1); this.sugarEatTotal = 0; this.fedFlag = this.hunger < 0.2; }
  /** remove drops, odours, shadow, puffs, ambient, goal (keeps the fly and the layout) */
  clearObjects() { this.drops = []; this.odors = []; this.ambient = {}; this.threat = null; this.puffs = []; this.goal = null; this.arms = { L: null, R: null }; this.goalHit = false; this.threatSince = null; }

  // ------------------------------------------------------------ objects
  addDrop(x: number, y: number, kind: DropKind, amount = 1) {
    const d: Drop = { x, y, kind, r: kind === 'sugar' ? 2.2 : 1.9, amount };
    this.drops.push(d);
    if (this.drops.length > 14) this.drops.shift();
    return d;
  }
  addOdor(odor: OdorId, x: number, y: number, strength = 1, sigma = MODEL.plumeSigma): number {
    const id = this.nextSourceId++;
    this.odors.push({ id, odor, x, y, strength, sigma });
    if (this.odors.length > 12) this.odors.shift();
    return id;
  }
  removeOdor(id: number) { this.odors = this.odors.filter(o => o.id !== id); }
  /** The tool of the UI at a point (mm): 'sugar' | 'bitter' | 'water' | 'threat' | 'puff' | 'erase' | an odour id. */
  placeAt(tool: string, x: number, y: number): boolean {
    if (this.layout === 'arena' && Math.hypot(x, y) > this.R) return false;
    if (tool === 'sugar' || tool === 'bitter' || tool === 'water') this.addDrop(x, y, tool);
    else if (tool === 'threat') { this.threat = { x, y, size: 0, holding: true }; this.threatSince = this.simT; this.emit('loom', { x, y }); }
    else if (tool === 'puff') this.puffAt(x, y);
    else if (tool === 'erase') { this.drops = this.drops.filter(d => Math.hypot(d.x - x, d.y - y) > d.r + 1); this.odors = this.odors.filter(o => Math.hypot(o.x - x, o.y - y) > 2.5); }
    else if (odorById(tool)) this.addOdor(tool as OdorId, x, y);
    else return false;
    return true;
  }
  moveThreat(x: number, y: number) { if (this.threat?.holding) { this.threat.x = x; this.threat.y = y; } }
  releaseThreat() { if (this.threat) this.threat.holding = false; }
  puffAt(x: number, y: number) {
    const f = this.fly, rx = -Math.sin(f.th), ry = Math.cos(f.th);
    const side = (x - f.x) * rx + (y - f.y) * ry > 0 ? 'R' : 'L';
    this.puffs.push({ x, y, side, until: this.simT + MODEL.puffMs, t0: this.simT });
    this.emit('puff', { side });
  }
  /** A looming shadow from one side (FLY67). */
  loomFrom(side: 'L' | 'R') {
    const f = this.fly, d = 7, a = f.th + (side === 'L' ? -Math.PI / 2 : Math.PI / 2);
    this.threat = { x: f.x + Math.cos(a) * d, y: f.y + Math.sin(a) * d, size: 0, holding: true, auto: this.simT + 900 };
    this.threatSince = this.simT; this.emit('loom', { side });
  }
  /** Touch an antenna (puff on one Johnston's organ), FLY67. */
  touchAntenna(side: 'L' | 'R') {
    const f = this.fly, a = f.th + (side === 'L' ? -0.9 : 0.9);
    this.puffAt(f.x + Math.cos(a) * 3, f.y + Math.sin(a) * 3);
  }
  placeFoodAhead(kind: DropKind) { const f = this.fly; this.addDrop(f.x + Math.cos(f.th) * 1.6, f.y + Math.sin(f.th) * 1.6, kind); }
  /** Standard FLY67 start: one drop of each kind. */
  demoDrops() { this.addDrop(-7, -6, 'sugar'); this.addDrop(8, -9, 'bitter'); this.addDrop(6, 8, 'water'); }
  /** Odour ids that are in the world now (sources, ambient, arms): VIZ should `probe` these for MBInput.byOdor. */
  odorIdsInPlay(): OdorId[] {
    const s = new Set<OdorId>();
    for (const o of this.odors) s.add(o.odor);
    for (const k in this.ambient) if ((this.ambient[k as OdorId] ?? 0) > 0) s.add(k as OdorId);
    return [...s];
  }
  /** Glomerular vector of one odour alone, for `probe` messages. */
  probeVector(odor: OdorId, conc = 0.5): Float32Array { return odorVector(this.glomeruli, { [odor]: conc }); }

  // ------------------------------------------------------------ events
  private emit(name: WorldEventName, data?: WorldEvent['data']) {
    const e: WorldEvent = { id: this.nextEventId++, name, t: this.simT, data };
    this.eventLog.push(e);
    if (this.eventLog.length > 256) this.eventLog.shift();
    this.onEvent?.(e);
  }
  /** Events with id > afterId (each consumer keeps its own cursor). `last` is the newest id. */
  eventsSince(afterId: number): { events: WorldEvent[]; last: number } {
    const events = this.eventLog.filter(e => e.id > afterId);
    return { events, last: this.nextEventId - 1 };
  }
  /** Newest event id (start a cursor here to skip the past). */
  get lastEventId() { return this.nextEventId - 1; }

  // ------------------------------------------------------------ plumes and sensors
  /** concentration of one source at a point, with slow noise and wind */
  private plume(o: OdorSource, x: number, y: number) {
    const dx = x - (o.x + this.wind.x), dy = y - (o.y + this.wind.y);
    const c = o.strength * Math.exp(-(dx * dx + dy * dy) / (2 * o.sigma * o.sigma));
    if (c < 1e-4) return 0;
    const n = (valueNoise(x / 5 + this.simT / 5000, y / 5, this.seed + o.id * 7) - 0.5) * 2; // -1..1
    return c * (1 + MODEL.plumeNoise * n);
  }
  /** per-odour concentration at a point (adds the ambient), written into `mix`; returns total */
  private concAt(x: number, y: number, mix: Record<string, number>) {
    for (const k in mix) mix[k] = 0;
    for (const o of this.odors) mix[o.odor] = (mix[o.odor] ?? 0) + this.plume(o, x, y);
    for (const k in this.ambient) mix[k] = (mix[k] ?? 0) + (this.ambient[k as OdorId] ?? 0);
    let tot = 0;
    for (const k in mix) { mix[k] = Math.max(0, mix[k] - MODEL.odorThreshold); tot += mix[k]; }
    return tot;
  }
  private antennae() {
    const f = this.fly, c = Math.cos(f.th), s = Math.sin(f.th), hx = f.x + c * MODEL.headReach, hy = f.y + s * MODEL.headReach;
    const h = MODEL.antennaSpacing / 2, ax = hx + c * 0.3, ay = hy + s * 0.3;
    return { hx, hy, lx: ax + s * h, ly: ay - c * h, rx: ax - s * h, ry: ay + c * h };
  }

  /** Sensors for the next brain tick. */
  sense(): WorldSense {
    const f = this.fly, a = this.antennae();
    const spiking = { sugar: 0, bitter: 0, water: 0, joL: 0, joR: 0, loomL: 0, loomR: 0 };
    if (f.fly <= 0) {
      for (const d of this.drops) {
        if (d.amount <= 0.02) continue;
        if (Math.hypot(d.x - a.hx, d.y - a.hy) < d.r * Math.sqrt(d.amount) + 0.4) spiking[d.kind] = Math.max(spiking[d.kind], MODEL.tasteHz[d.kind]);
      }
      // MODEL: a fed fly tastes sugar less strongly (MN9 less likely)
      if (spiking.sugar > 0) spiking.sugar *= MODEL.fedTasteGain + (1 - MODEL.fedTasteGain) * this.hunger;
      for (const p of this.puffs) if (this.simT < p.until) spiking[p.side === 'L' ? 'joL' : 'joR'] = MODEL.puffHz;
      const t = this.threat;
      if (t && t.size > 0.02) {
        const dx = t.x - f.x, dy = t.y - f.y, rx = -Math.sin(f.th), ry = Math.cos(f.th);
        const fwd = dx * Math.cos(f.th) + dy * Math.sin(f.th), lat = dx * rx + dy * ry;
        const ang = Math.atan2(lat, fwd); // + = right side of the fly
        const hz = clamp(25 + 110 * t.size, 0, 135) * (t.holding ? 1 : 0.15);
        if (Math.abs(ang) < 0.3) { spiking.loomL = hz; spiking.loomR = hz; } else if (ang > 0) spiking.loomR = hz; else spiking.loomL = hz;
      }
    }
    this.concAt(a.lx, a.ly, this.mixL); this.concAt(a.rx, a.ry, this.mixR); this.concAt(a.hx, a.hy, this.mixM);
    this.enc.encode(this.mixL, this.bufL); this.enc.encode(this.mixR, this.bufR); this.enc.encode(this.mixM, this.bufM);
    const conc: Partial<Record<OdorId, number>> = {};
    for (const k in this.mixM) if (this.mixM[k] > 0) conc[k as OdorId] = this.mixM[k];
    return { spiking, odorL: this.bufL, odorR: this.bufR, odorMean: this.bufM, conc };
  }
  /** SpikingSense with walk/steer filled from the last navigation step: what the page sends to the worker. */
  spikingFull(s: WorldSense = this.sense()): SpikingSense { return { ...s.spiking, ...this.d }; }
  /** Walk and steer drives (Hz) computed by the last update(): send them with the next sense message. */
  drives(): Drives { return this.d; }

  // ------------------------------------------------------------ physics + navigation
  /**
   * Advance the world by dtMs of sim time. motorHz = motor rates from the brain (MotorKey -> Hz).
   * mb = what the learning centre says about smells. Computes drives() for the next tick.
   */
  update(dtMs: number, motorHz: Partial<Record<string, number>>, mb: MBInput = { valence: 0 }) {
    if (!(dtMs > 0)) return;
    let left = dtMs;
    while (left > 0) { const s = Math.min(left, 50); this.step(s, motorHz); left -= s; }
    this.navigate(mb, dtMs);
  }

  private step(dtSim: number, motorHz: Partial<Record<string, number>>) {
    const dt = dtSim / 1000;
    this.simT += dtSim;
    const f = this.fly, m = this.motor;
    const k = 1 - Math.exp(-dtSim / 80);
    for (const key in motorHz) m[key] = (m[key] || 0) + ((motorHz[key] ?? 0) - (m[key] || 0)) * k;

    // shadow grows while held (FLY67)
    const t = this.threat;
    if (t) {
      if (t.auto && this.simT > t.auto) t.holding = false;
      t.size = t.holding ? Math.min(1, t.size + dt / 0.7) : t.size - dt / 0.35;
      if (!t.holding && t.size <= 0) { this.threat = null; this.threatSince = null; }
    }
    this.puffs = this.puffs.filter(p => this.simT < p.until + 600);
    // MODEL: hunger returns slowly
    this.hunger = Math.min(1, this.hunger + dtSim / MODEL.hungerReturnMs);
    if (this.fedFlag && this.hunger > 0.5) { this.fedFlag = false; this.emit('hungry'); }

    // flight after a Giant Fiber escape (FLY67)
    if (f.fly > 0) {
      f.fly = Math.max(0, f.fly - dt / 0.9);
      const u = 1 - f.fly, e = u * u * (3 - 2 * u);
      f.x = f.flyFrom!.x + (f.flyTo!.x - f.flyFrom!.x) * e;
      f.y = f.flyFrom!.y + (f.flyTo!.y - f.flyFrom!.y) * e;
      f.wings = 1; this.state = 'flying';
      if (f.fly === 0) { f.th = f.flyTo!.th; this.emit('landed'); }
      return;
    }
    f.wings = Math.max(0, f.wings - dt * 3);

    const feedT = smooth(m.mn9 || 0, 8, 45), groomT = smooth(m.groom || 0, 3, 16);
    f.feed += (feedT - f.feed) * Math.min(1, dt * 8);
    f.groom += (groomT - f.groom) * Math.min(1, dt * 6);
    if (f.groom > 0.5 && !this.groomHigh) { this.groomHigh = true; this.emit('groomed'); } else if (f.groom < 0.25) this.groomHigh = false;

    if ((m.gf || 0) > 35 && this.simT - this.lastEscape > MODEL.escapeCooldownMs) {
      this.lastEscape = this.simT;
      const away = this.threat ? Math.atan2(f.y - this.threat.y, f.x - this.threat.x) : f.th + Math.PI;
      const dist = 10 + this.rand() * 6;
      let [tx, ty] = this.clampFree(f.x + Math.cos(away) * dist, f.y + Math.sin(away) * dist);
      if (this.layout === 'arena') { const r = Math.hypot(tx, ty); if (r > this.R - 3) { tx *= (this.R - 3) / r; ty *= (this.R - 3) / r; } }
      f.flyFrom = { x: f.x, y: f.y }; f.flyTo = { x: tx, y: ty, th: away + (this.rand() - 0.5) };
      f.fly = 1; f.feed = 0; f.groom = 0;
      this.emit('escape', { latencyMs: this.threatSince === null ? null : this.simT - this.threatSince });
      return;
    }

    const p9 = ((m.walkL || 0) + (m.walkR || 0)) / 2;
    let v = MOTOR_GAIN.forwardPerHz * p9 - MOTOR_GAIN.backPerHz * (m.back || 0);
    const busy = Math.max(f.feed, f.groom);
    v *= 1 - 0.9 * busy;
    let w = MOTOR_GAIN.turnDNa02 * ((m.turnR || 0) - (m.turnL || 0)) + MOTOR_GAIN.turnP9 * ((m.walkR || 0) - (m.walkL || 0));
    w *= 1 - 0.7 * busy;
    // wire pad: the course trim works only while ▲ alone is on (it cancels the model's own drift); a turn asked for by ◀ ▶ is never undone
    const man = this.manual;
    if (MODEL.courseTrimTau > 0 && busy < 0.5 && (!man || (man.walkL > 0 && man.steerL === 0 && man.steerR === 0))) {
      // converges fast while the fly is new (τ grows from 1 s to courseTrimTau over the first walking seconds)
      this.trimAge += dt;
      const tau = Math.min(MODEL.courseTrimTau, 1 + 0.5 * this.trimAge);
      this.omegaBias += (w - this.omegaBias) * Math.min(1, dt / tau); w -= this.omegaBias;
    }
    f.speed = v; f.omega = w;
    f.th += w * dt;
    [f.x, f.y] = this.clampFree(f.x + Math.cos(f.th) * v * dt, f.y + Math.sin(f.th) * v * dt);
    f.gait += Math.abs(v) * dt * 2.2 + Math.abs(w) * dt * 1.5;

    // taste contact and eating
    const hx = f.x + Math.cos(f.th) * MODEL.headReach, hy = f.y + Math.sin(f.th) * MODEL.headReach;
    let touched: Drop | null = null;
    for (const d of this.drops) if (d.amount > 0.02 && Math.hypot(d.x - hx, d.y - hy) < d.r * Math.sqrt(d.amount) + 0.4) { touched = d; break; }
    const tk = touched ? touched.kind : null;
    if (tk !== this.touching) { this.touching = tk; if (tk) this.emit('tasted', { kind: tk }); }
    if (f.feed > 0.5) {
      for (const d of this.drops) {
        if (d.kind !== 'bitter' && d.amount > 0.02 && Math.hypot(d.x - hx, d.y - hy) < d.r * Math.sqrt(d.amount) + 0.4) {
          d.amount = Math.max(0, d.amount - dt * MODEL.eatRate);
          if (d.kind === 'sugar') {
            const first = this.sugarEat === 0;
            this.sugarEat += dtSim; this.sugarEatTotal += dtSim;
            this.hunger = Math.max(0, this.hunger - dtSim / MODEL.fullAfterMs * 1.0);
            if (first || this.sugarEat >= 1000) { this.sugarEat = first ? 1 : 0; this.emit('ateSugar'); }
            if (this.sugarEatTotal >= MODEL.fullAfterMs && !this.fedFlag) { this.fedFlag = true; this.emit('fed'); }
          }
        }
      }
      const before = this.drops.length;
      this.drops = this.drops.filter(d => d.amount > 0.02);
      if (this.drops.length < before) this.emit('dropGone');
    } else this.sugarEat = 0;

    if (!this.trail.length || Math.hypot(this.trail[this.trail.length - 1].x - f.x, this.trail[this.trail.length - 1].y - f.y) > 0.5) {
      this.trail.push({ x: f.x, y: f.y }); if (this.trail.length > 300) this.trail.shift();
    }
    const label = f.feed > 0.5 ? 'feeding' : f.groom > 0.5 ? 'grooming' : Math.abs(v) > 0.8 ? (v > 0 ? 'walking' : 'backing up') : 'resting';
    this.state = label;
    if (label !== this.lastStateLabel) { this.lastStateLabel = label; this.emit('state', { state: label }); }

    // goal zone
    if (this.goal && !this.goalHit && Math.hypot(this.goal.x - f.x, this.goal.y - f.y) < this.goal.r) { this.goalHit = true; this.emit('reachedGoal'); }

    // T-maze choice: the body went into an arm
    if (this.layout === 'tmaze' && !this.choiceLocked && Math.abs(f.x) > MODEL.tmazeChoiceX) {
      this.choiceLocked = true;
      const side = f.x < 0 ? 'L' : 'R';
      this.emit('choice', { side, odor: this.arms[side] });
    }
    // vinegar too strong (DM5 switch): once per 5 s
    const a = this.antennae();
    let vc = 0;
    for (const o of this.odors) if (o.odor === 'vinegar') vc += this.plume(o, a.hx, a.hy);
    vc += this.ambient.vinegar ?? 0;
    if (vc > MODEL.vinegarStrong) {
      if (!this.strongVinegar && this.simT - this.strongVinegarAt > 5000) { this.strongVinegar = true; this.strongVinegarAt = this.simT; this.emit('vinegarTooStrong', { conc: vc }); }
    } else if (vc < MODEL.vinegarStrong - 0.1) this.strongVinegar = false;
  }

  /**
   * MODEL: navigation glue. Turns the learned valence (+ the innate valence of the lateral horn, not simulated)
   * and the left-right odour gradient into DNa02 drive, and adds exploration (Ornstein-Uhlenbeck walk) and hunger.
   *   steer = K * sum_o (V_o + innate_o) * (cR_o - cL_o) / (cR + cL + eps)     > 0 = turn right
   */
  private navigate(mb: MBInput, dtMs: number) {
    // the real time step: noise, tumbling and the concentration derivative must not depend on the frame rate (or sim speed)
    const dt = clamp(dtMs, 1, 200) / 1000;
    if (this.manual) { const m = this.manual; this.d.walkL = m.walkL; this.d.walkR = m.walkR; this.d.steerL = m.steerL; this.d.steerR = m.steerR; return; }
    const f = this.fly, a = this.antennae();
    this.concAt(a.lx, a.ly, this.mixL); this.concAt(a.rx, a.ry, this.mixR); this.concAt(a.hx, a.hy, this.mixM);
    let cL = 0, cR = 0, cH = 0;
    for (const k in this.mixL) cL += this.mixL[k];
    for (const k in this.mixR) cR += this.mixR[k];
    for (const k in this.mixM) cH += this.mixM[k];
    let num = 0, drive = 0, share = 0;
    for (const k in this.mixM) {
      const o = k as OdorId;
      const cm = this.mixM[k];
      if (cm <= 0 && !((this.mixL[k] ?? 0) > 0 || (this.mixR[k] ?? 0) > 0)) continue;
      const learned = mb.byOdor ? (mb.byOdor[o] ?? 0) : mb.valence;
      const dv = learned + innateValence(o, cm);
      num += dv * ((this.mixR[k] ?? 0) - (this.mixL[k] ?? 0));
      drive += dv * cm; share += cm;
    }
    if (share > 0) drive /= share;
    const rel = num / (cL + cR + 0.02);
    const odorSteer = clamp(MODEL.steerGain * rel, -MODEL.steerMaxHz, MODEL.steerMaxHz);
    let steer = odorSteer;

    // run-and-tumble: smell getting worse than we want -> more turning noise
    const dc = (cH - this.prevConc) / dt; this.prevConc = cH;
    const worse = (drive > 0.05 && dc < -0.02) || (drive < -0.05 && dc > 0.02);
    this.tumble += ((worse ? MODEL.tumbleGain : 1) - this.tumble) * Math.min(1, dt / 0.5);

    this.turnNoise = this.ou(this.turnNoise, MODEL.turnNoiseSigma, MODEL.turnNoiseTau, dt);
    this.walkNoise = this.ou(this.walkNoise, MODEL.walkNoiseSigma, MODEL.walkNoiseTau, dt);
    steer += this.turnNoise * this.tumble;

    // MODEL: obstacle whiskers (touch with antennae and legs, not in the connectome): turn away from walls, follow corridors
    const L = MODEL.whiskerLen, wa = MODEL.whiskerAngle, px = f.x, py = f.y;
    const free = (ang: number) => this.isFree(px + Math.cos(f.th + ang) * L, py + Math.sin(f.th + ang) * L, 0.3);
    const ahead = free(0);
    let wall = 0;
    if (!ahead) {
      const left = free(-1.45), right = free(1.45); // blocked ahead: look straight to the sides (a T-junction has both free)
      if (left && right) wall = Math.abs(odorSteer) > 2 ? Math.sign(odorSteer) : this.avoidSide; // junction: the smell decides, else a coin
      else if (left) wall = -1; else if (right) wall = 1; else wall = this.avoidSide;
    } else {
      const left = free(-wa), right = free(wa);
      if (!left && right) wall = 0.6; else if (!right && left) wall = -0.6;
      // switch the preferred wall side now and then: 2% per 1/30 s, i.e. a rate of about 0.6 per second at any frame rate
      if (left && right && this.rng() < 1 - Math.pow(1 - 0.02, dt * 30)) this.avoidSide = -this.avoidSide;
    }
    steer += wall * MODEL.wallSteerHz;
    steer = clamp(steer, -MODEL.steerMaxHz * 1.5, MODEL.steerMaxHz * 1.5);

    // walking: hungry fly runs faster, stops to eat on sugar
    let walk = (MODEL.walkFedHz + (MODEL.walkHungryHz - MODEL.walkFedHz) * this.hunger) + this.walkNoise;
    if (this.touching === 'sugar') walk *= 1 - MODEL.sugarStop * this.hunger;
    walk = clamp(walk, 0, 110);
    this.d.walkL = walk; this.d.walkR = walk;
    this.d.steerR = Math.max(0, steer); this.d.steerL = Math.max(0, -steer);
  }
}
