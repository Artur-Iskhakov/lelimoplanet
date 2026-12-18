// 🪰 Fly School (spec: docs/specs/fly-pet.md §3-§5, §8): the pure parts. No DOM, no three.js, no timers.
// Three stages in order (jump → drive → blue), a wire pad that switches command cells on for 1 s of MODEL time,
// a chain ribbon that lights only from model events, the hatch, and the sync with the game tab (which talks to the server).
// GAME_RULE: stage order, "4 of 6", 1 s per tap and Molly's bead help are game rules, not biology.
import { FLY_CORE, type FlyPetView, type FlyStage, type FlyWhy } from '../../../shared/flypet';
import type { NeuroBus } from '../../../shared/neuro';
import type { MotorKey } from './types';
import type { Drives } from './world';

// ------------------------------------------------------------------ medallions and the hatch (FC-01, FC-04, S5)
/** The MVP stages, in order. */
export const SCHOOL_STAGES: readonly FlyStage[] = FLY_CORE;
/** Which little card plays a stage. */
export const STAGE_CARD: Record<'jump' | 'drive' | 'blue', 'jump' | 'drive' | 'teach'> = { jump: 'jump', drive: 'drive', blue: 'teach' };
export const CARD_STAGE: Partial<Record<string, FlyStage>> = { jump: 'jump', drive: 'drive', teach: 'blue' };

export type Medal = 'done' | 'next' | 'todo';
export interface SchoolView { stages: FlyStage[]; released: boolean; level: number }
/** The stage that pulses: the first unfinished one. null = all three are done (then only the hatch may pulse). */
export function nextStage(v: SchoolView): FlyStage | null {
  return SCHOOL_STAGES.find(s => !v.stages.includes(s)) ?? null;
}
/** One state per medallion; at most one is 'next'. */
export function medallions(v: SchoolView): Medal[] {
  const next = nextStage(v);
  return SCHOOL_STAGES.map(s => (v.stages.includes(s) ? 'done' : s === next ? 'next' : 'todo'));
}
/** closed = stages left; ready = all three done, pulses; open = the fly is out. After release nothing pulses (S5). */
export type Hatch = 'closed' | 'ready' | 'open';
export function hatchState(v: SchoolView): Hatch {
  return v.released ? 'open' : nextStage(v) === null ? 'ready' : 'closed';
}
/** How many things pulse on the Fly School screen: always 0 or 1 (FC-01, S5). */
export const pulseCount = (v: SchoolView) => medallions(v).filter(m => m === 'next').length + (hatchState(v) === 'ready' ? 1 : 0);

/** GAME_RULE (flypet-stage-threshold): this many of the 6 T-maze choices fill the Blue medallion. No fail state below it. */
export const BLUE_PASS = 4;
export const bluePassed = (filled: number) => filled >= BLUE_PASS;

// ------------------------------------------------------------------ stage `drive`: the wire pad (FP-16, FC-02)
export const WIRES = ['fwd', 'left', 'right', 'back'] as const;
export type Wire = (typeof WIRES)[number];
/** GAME_RULE (flypet-wire-pad-rule): one tap = this long, in MODEL time. */
export const WIRE_MS = 1000;
/**
 * Drive in Hz while a wire is on. Measured on the real model (FlyWire v783, 2026-12-18): the cells fire at about the
 * drive rate (P9 50 Hz → 54/56 Hz, DNa02 15 Hz → 18 Hz, MDN 30 Hz → 27 Hz) and are silent with no drive.
 * MODEL: with world.ts MOTOR_GAIN one tap is about 9 mm forward, 8 mm back or a 40° turn.
 */
export const WIRE_HZ = { fwd: 40, turn: 12, back: 25 } as const;
/** The cell type behind each button (REAL names; the left/right pair is one type on two sides). */
export const WIRE_CELL: Record<Wire, string> = { fwd: 'P9', left: 'DNa02', right: 'DNa02', back: 'MDN' };
/** The FlyWire cell type switched on by light for ▼ (▲ ◀ ▶ go through the P9 / DNa02 drive channels of the model). */
export const WIRE_BACK_TYPE = 'MDN';

/** The four wires. With no taps every drive is 0: the fly rests. ▲ drives P9 left AND right together. */
export class WirePad {
  taps = 0;
  private left: Record<Wire, number> = { fwd: 0, left: 0, right: 0, back: 0 };
  /** what world.ts reads (World.manual): one object, updated in place */
  readonly out: Drives = { walkL: 0, walkR: 0, steerL: 0, steerR: 0 };
  tap(w: Wire) { this.left[w] = WIRE_MS; this.taps++; this.write(); }
  /** advance by model time */
  step(dtMs: number) {
    if (!(dtMs > 0)) return;
    for (const w of WIRES) this.left[w] = Math.max(0, this.left[w] - dtMs);
    this.write();
  }
  on(w: Wire) { return this.left[w] > 0; }
  /** MDN drive in Hz (sent as an optogenetics rule: the model has no MDN channel) */
  backHz() { return this.on('back') ? WIRE_HZ.back : 0; }
  get any() { return WIRES.some(w => this.on(w)); }
  reset() { for (const w of WIRES) this.left[w] = 0; this.taps = 0; this.write(); }
  private write() {
    const o = this.out, f = this.on('fwd') ? WIRE_HZ.fwd : 0;
    o.walkL = f; o.walkR = f;
    o.steerL = this.on('left') ? WIRE_HZ.turn : 0; o.steerR = this.on('right') ? WIRE_HZ.turn : 0;
  }
}

/** GAME_RULE: Molly helps after this much model time or this many taps: the bead hops next to the fly. */
export const BEAD_HELP = { ms: 90_000, taps: 20 } as const;
export const beadNeedsHelp = (elapsedMs: number, taps: number) => elapsedMs >= BEAD_HELP.ms || taps >= BEAD_HELP.taps;
/** Where the bead starts, mm from the fly: ahead and to one side, so one turn is needed. n = how many times the stage was started. */
export function beadSpot(fly: { x: number; y: number; th: number }, n: number): { x: number; y: number } {
  const a = fly.th + (n % 2 === 0 ? 0.9 : -0.9), d = 12;
  return { x: fly.x + Math.cos(a) * d, y: fly.y + Math.sin(a) * d };
}

// ------------------------------------------------------------------ the chain ribbon (FC-03, S2)
export type RibbonIcon = 'eye' | 'optic' | 'gf' | 'jumpBody' | 'light' | 'wire' | 'legs' | 'antenna' | 'mb' | 'treat' | 'walkTo';
/** one badge per step: 🔬 real cells or parts, 🧮 the model body */
export interface RibbonStep { icon: RibbonIcon; badge: 'real' | 'model' }
export const RIBBON: Record<'jump' | 'drive' | 'blue', readonly RibbonStep[]> = {
  jump: [{ icon: 'eye', badge: 'real' }, { icon: 'optic', badge: 'real' }, { icon: 'gf', badge: 'real' }, { icon: 'jumpBody', badge: 'model' }],
  drive: [{ icon: 'light', badge: 'real' }, { icon: 'wire', badge: 'real' }, { icon: 'legs', badge: 'model' }],
  blue: [{ icon: 'antenna', badge: 'real' }, { icon: 'mb', badge: 'real' }, { icon: 'treat', badge: 'real' }, { icon: 'walkTo', badge: 'model' }],
};
export const ribbonFor = (stage: FlyStage | null): readonly RibbonStep[] => (stage === 'jump' || stage === 'drive' || stage === 'blue' ? RIBBON[stage] : []);

/** What the model did in one brain frame. Everything here is model input or output; nothing is a clock. */
export interface RibbonFrame {
  /** looming drive at the eyes, Hz (world.sense) */
  loomHz: number;
  /** mean firing of the loom detector cells LC4 + LPLC2 in this frame, Hz per cell */
  loomCellHz: number;
  /** motor readout of the brain, Hz */
  motor: Partial<Record<MotorKey, number>>;
  /** the body is in the air after an escape */
  flying: boolean;
  /** body speed mm/s (signed) and turn rate rad/s */
  speed: number; omega: number;
  /** light on a wire right now: the drive sent to the command cells, Hz */
  wireHz: number;
  /** concentration of the trained smell at the antennae, 0..1 */
  smell: number;
  /** active Kenyon cells */
  kc: number;
  /** highest dopamine level in the mushroom body, 0..1 */
  da: number;
  /** the body walked into the arm with the trained smell in this frame (T-maze choice event) */
  choseCs: boolean;
}
export const NO_FRAME: RibbonFrame = { loomHz: 0, loomCellHz: 0, motor: {}, flying: false, speed: 0, omega: 0, wireHz: 0, smell: 0, kc: 0, da: 0, choseCs: false };
/** MODEL thresholds for "this step is happening". */
export const RIB = { loomHz: 20, loomCellHz: 8, gfHz: 20, wireCellHz: 6, speed: 0.8, omega: 0.15, smell: 0.05, kc: 5, da: 0.3 } as const;

/** Which command cells fire most right now (from the motor readout), or null. ▲ wins over the small turn P9 itself causes. */
export function firingWire(motor: Partial<Record<MotorKey, number>>): Wire | null {
  const walk = ((motor.walkL ?? 0) + (motor.walkR ?? 0)) / 2, back = motor.back ?? 0, l = motor.turnL ?? 0, r = motor.turnR ?? 0;
  if (back > RIB.wireCellHz && back >= walk) return 'back';
  if (walk > RIB.wireCellHz) return 'fwd';
  if (Math.max(l, r) > RIB.wireCellHz) return l > r ? 'left' : 'right';
  return null;
}
/** Which steps the model is doing in this frame. No model event → all false. */
export function ribbonEvents(stage: FlyStage | null, f: RibbonFrame): boolean[] {
  switch (stage) {
    case 'jump': return [f.loomHz > RIB.loomHz, f.loomCellHz > RIB.loomCellHz, (f.motor.gf ?? 0) > RIB.gfHz, f.flying];
    case 'drive': return [f.wireHz > 0, firingWire(f.motor) !== null, Math.abs(f.speed) > RIB.speed || Math.abs(f.omega) > RIB.omega];
    case 'blue': return [f.smell > RIB.smell, f.smell > RIB.smell && f.kc >= RIB.kc, f.da > RIB.da, f.choseCs];
    default: return [];
  }
}
/**
 * Keeps a step lit for a moment of model time after its event so a child can see it (a soft glow, S2). A step that
 * went dark stays dark for `gap` before it may light again, so no step lights more than 3 times a second.
 */
export class Ribbon {
  static readonly HOLD_MS = 900;
  static readonly GAP_MS = 400;
  private hold: number[] = [];
  private dark: number[] = [];
  lit: boolean[] = [];
  /** drive stage: the wire whose cells fire (for the picture), from the motor readout only */
  wire: Wire | null = null;
  private wireHold = 0;
  reset(n = 0) { this.hold = Array(n).fill(0); this.dark = Array(n).fill(Ribbon.GAP_MS); this.lit = Array(n).fill(false); this.wire = null; this.wireHold = 0; }
  /** returns true when a light changed */
  step(dtMs: number, stage: FlyStage | null, f: RibbonFrame): boolean {
    const ev = ribbonEvents(stage, f);
    if (ev.length !== this.lit.length) this.reset(ev.length);
    let changed = false;
    for (let i = 0; i < ev.length; i++) {
      const was = this.lit[i];
      if (was) { this.hold[i] = ev[i] ? Ribbon.HOLD_MS : this.hold[i] - dtMs; if (this.hold[i] <= 0) { this.lit[i] = false; this.dark[i] = 0; } }
      else { this.dark[i] += dtMs; if (ev[i] && this.dark[i] >= Ribbon.GAP_MS) { this.lit[i] = true; this.hold[i] = Ribbon.HOLD_MS; } }
      if (was !== this.lit[i]) changed = true;
    }
    const w = stage === 'drive' ? firingWire(f.motor) : null;
    if (w) { if (w !== this.wire) changed = true; this.wire = w; this.wireHold = Ribbon.HOLD_MS; }
    else if (this.wire) { this.wireHold -= dtMs; if (this.wireHold <= 0) { this.wire = null; changed = true; } }
    return changed;
  }
}

// ------------------------------------------------------------------ what this browser keeps (S8, S9)
/** The Fly School fly: one reserved slot, not one of the 8 manual slots. Weights only; never a name. */
export const PET_SAVE_KEY = 'neuro.save.pet';
/** Fly School progress in this browser (stage ids, nonces, counters). Never a name. */
export const SCHOOL_KEY = 'neuro.fly.school';
export interface KeyStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
/** "Delete my player" in this browser, or a different player linked: forget the lab fly and its progress (S9). */
export function forgetFlySchool(store: KeyStore | null = defaultStore()) {
  try { store?.removeItem(PET_SAVE_KEY); store?.removeItem(SCHOOL_KEY); } catch { /* private mode */ }
}
function defaultStore(): KeyStore | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }

/** A random nonce for the server's dedupe (S8): never a time. An integer in 0..1e15 (shared/schema.ts). */
export function flyNonce(rand?: () => number): number {
  if (rand) return Math.floor(rand() * 9e5) * 1e9 + Math.floor(rand() * 1e9);
  const u = new Uint32Array(2);
  crypto.getRandomValues(u);
  return (u[0] % 900_000) * 1e9 + (u[1] % 1_000_000_000);
}

interface Saved { stages: FlyStage[]; released: boolean; level: number; nonce: Partial<Record<FlyStage, number>>; practice: { stage: FlyStage; ts: number }[]; seen: { n: number; released: boolean } | null }
const isCore = (s: unknown): s is FlyStage => typeof s === 'string' && (SCHOOL_STAGES as readonly string[]).includes(s);

export interface SchoolOptions {
  store?: KeyStore | null;
  /** send to the game tab (BroadcastChannel) */
  post(m: NeuroBus): void;
  /** ms clock */
  clock(): number;
  /** 0..1, for nonces (tests pass a seeded one); default = crypto */
  rand?: () => number;
  onChange(): void;
  /** the game tab now belongs to a different (or a deleted) player: the caller forgets the lab fly's memory too */
  onForeign?(): void;
}
/** What finish() did: a medallion filled, a practice lesson after release, or just play (nothing to count). */
export type Finish = 'stage' | 'practice' | 'play';

/**
 * Fly School progress in this browser and its sync with the game tab. Without a game tab everything is kept here
 * (FC-01) and sent when one links: one message at a time (the server wants ≥ 1 s between them), in the order the
 * server accepts (stages in order → release → practice lessons).
 */
export class FlySchool {
  static readonly SEND_GAP_MS = 1300;
  static readonly MAX_WAIT_MS = 60_000;
  private d: Saved = { stages: [], released: false, level: 0, nonce: {}, practice: [], seen: null };
  private srv: FlyPetView | null = null;
  private linked = false;
  private lastSend = -Infinity;
  private unanswered = 0;
  private behind = 0;
  private flight: { ts: number; base: number } | null = null;
  constructor(private o: SchoolOptions) {
    if (o.store === undefined) o.store = defaultStore();
    this.load();
  }
  get view(): SchoolView { return { stages: [...this.d.stages], released: this.d.released, level: this.d.level }; }
  get pending() { return this.d.practice.length + (this.srv ? this.d.stages.filter(s => !this.srv!.stages.includes(s)).length + (this.d.released && !this.srv.released ? 1 : 0) : 0); }

  /** A stage was finished on screen. Out of order, or again before release: it was play, nothing is counted. */
  finish(stage: FlyStage): Finish {
    const d = this.d;
    let r: Finish = 'play';
    if (!d.stages.includes(stage)) {
      if (SCHOOL_STAGES[d.stages.length] === stage) { d.stages.push(stage); d.nonce[stage] = this.nonce(); r = 'stage'; }
    } else if (d.released) { d.practice = [...d.practice, { stage, ts: this.nonce() }].slice(-5); r = 'practice'; }
    if (r !== 'play') { this.save(); this.o.onChange(); this.pump(); }
    return r;
  }
  /** The hatch was tapped. true = the fly flies out now. */
  release(): boolean {
    if (hatchState(this.view) !== 'ready') return false;
    this.d.released = true; if (this.d.level < 1) this.d.level = 1;
    this.save(); this.o.onChange(); this.pump();
    return true;
  }
  /** The game tab answered a ping (pet may be missing on an old game tab) or passed on the server's reply. */
  onServer(pet: FlyPetView | undefined, why?: FlyWhy) {
    this.linked = true; this.unanswered = 0;
    if (pet) {
      const d = this.d, seen = d.seen;
      // a different or deleted player: the server knows LESS than it told this browser before (seen twice, not a stale answer)
      if (seen && (pet.stages.length < seen.n || (seen.released && !pet.released))) {
        if (++this.behind < 2) return;
        this.d = { stages: [], released: false, level: 0, nonce: {}, practice: [], seen: null };
        forgetFlySchool(this.o.store ?? null);
        this.flight = null; this.o.onForeign?.();
      }
      this.behind = 0;
      const D = this.d;
      const stages = SCHOOL_STAGES.filter(s => pet.stages.includes(s) || D.stages.includes(s));
      const changed = stages.length !== D.stages.length || (pet.released && !D.released) || Math.max(pet.level, D.released ? 1 : 0) !== D.level;
      D.stages = stages; if (pet.released) D.released = true;
      D.level = Math.max(pet.level, D.released ? 1 : 0);
      D.seen = { n: pet.stages.length, released: pet.released };
      // the practice lesson in flight: counted (practice went up), or already known (dup), or refused for good (order)
      const fl = this.flight;
      if (fl && (pet.practice > fl.base || why === 'dup' || why === 'order')) { D.practice = D.practice.filter(p => p.ts !== fl.ts); this.flight = null; }
      this.srv = pet;
      this.save();
      if (changed) this.o.onChange();
    }
    this.pump();
  }
  /** no game tab answers any more */
  onUnlinked() { this.linked = false; }
  /** call now and then (each ping, and a moment after an answer): sends the next thing the server does not have yet */
  pump() {
    if (!this.linked) return;
    const now = this.o.clock();
    const wait = Math.min(FlySchool.MAX_WAIT_MS, FlySchool.SEND_GAP_MS * 2 ** Math.min(10, this.unanswered));
    if (now - this.lastSend < wait) return;
    const d = this.d, have = this.srv?.stages ?? [], released = this.srv?.released ?? false;
    const stage = SCHOOL_STAGES.find(s => !have.includes(s));
    let m: NeuroBus | null = null;
    if (stage && d.stages.includes(stage)) m = { t: 'neuroFly', stage, ts: (d.nonce[stage] ??= this.nonce()) };
    else if (!stage && d.released && !released) m = { t: 'neuroFlyAct', act: 'release' };
    else if (released && d.practice.length) {
      const p = d.practice[0];
      this.flight = { ts: p.ts, base: this.srv?.practice ?? 0 };
      m = { t: 'neuroFly', stage: p.stage, ts: p.ts };
    }
    if (!m) return;
    this.lastSend = now; this.unanswered++;
    this.o.post(m);
  }
  private nonce() { return flyNonce(this.o.rand); }
  private load() {
    try {
      const j = JSON.parse(this.o.store?.getItem(SCHOOL_KEY) ?? 'null') as Partial<Saved> | null;
      if (!j || typeof j !== 'object') return;
      const st = Array.isArray(j.stages) ? j.stages.filter(isCore) : [];
      const d = this.d;
      d.stages = SCHOOL_STAGES.filter((s, i) => st.includes(s) && SCHOOL_STAGES.slice(0, i).every(p => st.includes(p)));
      d.released = j.released === true && d.stages.length === SCHOOL_STAGES.length;
      d.level = d.released ? (j.level === 2 ? 2 : 1) : 0;
      if (j.nonce && typeof j.nonce === 'object') for (const s of d.stages) { const n = (j.nonce as Record<string, unknown>)[s]; if (typeof n === 'number' && Number.isFinite(n)) d.nonce[s] = n; }
      if (Array.isArray(j.practice)) d.practice = j.practice.filter(p => p && isCore(p.stage) && typeof p.ts === 'number' && Number.isFinite(p.ts)).slice(-5).map(p => ({ stage: p.stage, ts: p.ts }));
      const s = j.seen;
      if (s && typeof s === 'object' && typeof s.n === 'number') d.seen = { n: s.n, released: s.released === true };
    } catch { /* private mode or broken JSON: start fresh */ }
  }
  private save() { try { this.o.store?.setItem(SCHOOL_KEY, JSON.stringify(this.d)); } catch { /* private mode / quota */ } }
}
