// 🪰 Fly School (spec: docs/specs/fly-pet.md §3-§5, §8, §15): the pure parts. No DOM, no three.js, no timers.
// Three stages in order (jump → drive → blue), a wire pad that switches command cells on for 1 s of MODEL time,
// a chain ribbon that lights only from model events, the hatch, and the sync with the game tab (which talks to the server).
// After the hatch four more stages open together, in any order (sugar, danger, groom, brake): §15.3.
// GAME_RULE: stage order, "4 of 6", 1 s per tap, the 15 mm bead rule and Molly's help are game rules, not biology.
import { FLY_CORE, FLY_EXTRA, FLY_STAGES, flyLevel, isFlyStage, type FlyPetView, type FlyStage, type FlyWhy } from '../../../shared/flypet';
import { SPACE_KEY, WORM_KEY, type NeuroBus } from '../../../shared/neuro';
import type { FlyLineId } from './flySchoolText';
import type { Choice } from './little';
import type { MotorKey } from './types';
import type { Drives } from './world';

// ------------------------------------------------------------------ medallions and the hatch (FC-01, FC-04, FS-01, S5, S14)
/** All seven stages: the three core ones in order, then the four that open after the hatch. */
export const SCHOOL_STAGES: readonly FlyStage[] = FLY_STAGES;
/** Which little card plays a stage. */
export type SchoolCard = 'jump' | 'drive' | 'teach' | 'sugar' | 'danger' | 'groom' | 'brake';
export const STAGE_CARD: Record<FlyStage, SchoolCard> = { jump: 'jump', drive: 'drive', blue: 'teach', sugar: 'sugar', danger: 'danger', groom: 'groom', brake: 'brake' };
export const CARD_STAGE: Partial<Record<string, FlyStage>> = { jump: 'jump', drive: 'drive', teach: 'blue', sugar: 'sugar', danger: 'danger', groom: 'groom', brake: 'brake' };
export type ExtraStage = 'sugar' | 'danger' | 'groom' | 'brake';
export const isExtraStage = (s: unknown): s is ExtraStage => typeof s === 'string' && (FLY_EXTRA as readonly string[]).includes(s);

/**
 * done = filled; next = the one soft glow (stages 1-3 before the hatch); todo = outline, its turn comes;
 * locked = stages 4-7 before the hatch: grey, cannot be started; open = stages 4-7 after the hatch: an outline the
 * child may tap, in any order. Nothing pulses after the hatch (S5, S14).
 */
export type Medal = 'done' | 'next' | 'todo' | 'locked' | 'open';
export interface SchoolView { stages: FlyStage[]; released: boolean; level: number }
/** The stage that pulses: the first unfinished core one. null = all three are done (then only the hatch may pulse). */
export function nextStage(v: SchoolView): FlyStage | null {
  return FLY_CORE.find(s => !v.stages.includes(s)) ?? null;
}
/** One state per medallion (7); at most one is 'next'. */
export function medallions(v: SchoolView): Medal[] {
  const next = nextStage(v);
  return SCHOOL_STAGES.map(s => (v.stages.includes(s) ? 'done' : isExtraStage(s) ? (v.released ? 'open' : 'locked') : s === next ? 'next' : 'todo'));
}
/** FS-01: stages 4-7 cannot be started before the hatch is open; stages 1-3 can always be played. */
export const canStart = (v: SchoolView, stage: FlyStage): boolean => !isExtraStage(stage) || v.released;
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
export type RibbonIcon = 'eye' | 'optic' | 'gf' | 'jumpBody' | 'light' | 'wire' | 'legs' | 'antenna' | 'mb' | 'treat' | 'walkTo'
  | 'walk' | 'mouth' | 'tongue' | 'yuck' | 'walkAway' | 'puff' | 'groomCells' | 'wipe' | 'kc';
/** one badge per step: 🔬 real cells or parts, 🧮 the model body (or a number that is only our model's) */
export interface RibbonStep { icon: RibbonIcon; badge: 'real' | 'model' }
export const RIBBON: Record<FlyStage, readonly RibbonStep[]> = {
  jump: [{ icon: 'eye', badge: 'real' }, { icon: 'optic', badge: 'real' }, { icon: 'gf', badge: 'real' }, { icon: 'jumpBody', badge: 'model' }],
  drive: [{ icon: 'light', badge: 'real' }, { icon: 'wire', badge: 'real' }, { icon: 'legs', badge: 'model' }],
  blue: [{ icon: 'antenna', badge: 'real' }, { icon: 'mb', badge: 'real' }, { icon: 'treat', badge: 'real' }, { icon: 'walkTo', badge: 'model' }],
  // §15.3 + §15.8: smell → walk and turn (our model) → the mouth touches sugar → MN9, the proboscis comes out
  sugar: [{ icon: 'antenna', badge: 'real' }, { icon: 'walk', badge: 'model' }, { icon: 'mouth', badge: 'real' }, { icon: 'tongue', badge: 'real' }],
  // step 3 (the "danger" signal) is 🧮 only: in our model it lives in the learning layer (A3)
  danger: [{ icon: 'antenna', badge: 'real' }, { icon: 'mb', badge: 'real' }, { icon: 'yuck', badge: 'model' }, { icon: 'walkAway', badge: 'model' }],
  groom: [{ icon: 'puff', badge: 'real' }, { icon: 'groomCells', badge: 'real' }, { icon: 'wipe', badge: 'model' }],
  // the dot count is our model's number: 🧮 only (C4)
  brake: [{ icon: 'kc', badge: 'model' }],
};
export const ribbonFor = (stage: FlyStage | null): readonly RibbonStep[] => (stage ? RIBBON[stage] : []);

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
  /** the body walked into the OTHER arm in this frame (T-maze choice event; stage danger) */
  choseOther: boolean;
  /** drive of the mouth sugar-taste cells, Hz (world.sense: the mouth is on sugar) */
  sugarHz: number;
  /** the "danger" teaching signal in the learning layer, 0..1 (reinforce.ppl1) */
  ppl1: number;
  /** air on the antennae: drive of Johnston's organ, Hz (world.sense) */
  joHz: number;
  /** the body's front legs are on the antennae, 0..1 */
  groomBody: number;
}
export const NO_FRAME: RibbonFrame = { loomHz: 0, loomCellHz: 0, motor: {}, flying: false, speed: 0, omega: 0, wireHz: 0, smell: 0, kc: 0, da: 0, choseCs: false, choseOther: false, sugarHz: 0, ppl1: 0, joHz: 0, groomBody: 0 };
/** MODEL thresholds for "this step is happening". mn9Hz / groomHz = where the body starts to follow those cells (world.ts). */
export const RIB = { loomHz: 20, loomCellHz: 8, gfHz: 20, wireCellHz: 6, speed: 0.8, omega: 0.15, smell: 0.05, kc: 5, da: 0.3, mn9Hz: 8, groomHz: 3, groomBody: 0.5 } as const;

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
    case 'sugar': return [f.smell > RIB.smell, !f.flying && (Math.abs(f.speed) > RIB.speed || Math.abs(f.omega) > RIB.omega), f.sugarHz > 0, (f.motor.mn9 ?? 0) > RIB.mn9Hz];
    case 'danger': return [f.smell > RIB.smell, f.smell > RIB.smell && f.kc >= RIB.kc, f.ppl1 > RIB.da, f.choseOther];
    case 'groom': return [f.joHz > 0, (f.motor.groom ?? 0) > RIB.groomHz, f.groomBody > RIB.groomBody];
    case 'brake': return [f.smell > RIB.smell && f.kc >= RIB.kc];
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

// ------------------------------------------------------------------ stages 4-7 (spec §15.3, §15.8)
/** GAME_RULE: the sugar bead lands at least this far from the fly, mm; a closer tap is pushed out. */
export const SUGAR_MIN_MM = 15;
/** Where the bead of stage `sugar` lands for a floor tap: the tap itself, or pushed out to 15 mm from the fly; always inside the arena. */
export function sugarSpot(fly: { x: number; y: number; th: number }, tap: { x: number; y: number }, arenaR = 24): { x: number; y: number } {
  const dx = tap.x - fly.x, dy = tap.y - fly.y, d = Math.hypot(dx, dy), max = arenaR - 2;
  let x = tap.x, y = tap.y;
  if (d < SUGAR_MIN_MM) {
    const a = d > 1e-6 ? Math.atan2(dy, dx) : fly.th;
    x = fly.x + Math.cos(a) * SUGAR_MIN_MM; y = fly.y + Math.sin(a) * SUGAR_MIN_MM;
  }
  const r = Math.hypot(x, y);
  if (r > max) { x *= max / r; y *= max / r; }
  if (Math.hypot(x - fly.x, y - fly.y) < SUGAR_MIN_MM - 1e-9) {
    // the wall is in the way: 15 mm from the fly towards the middle of the arena is always inside
    const fr = Math.hypot(fly.x, fly.y), ux = fr > 1e-6 ? -fly.x / fr : 1, uy = fr > 1e-6 ? -fly.y / fr : 0;
    x = fly.x + ux * SUGAR_MIN_MM; y = fly.y + uy * SUGAR_MIN_MM;
  }
  return { x, y };
}
/** GAME_RULE: Molly helps after this much model time or this many tries that ran out. */
export const EXTRA_HELP = { ms: 90_000, misses: 2 } as const;

/**
 * Stage `sugar` (FS-02, B1): the floor tap drops the bead; the medallion fills ONLY when the model fly eats it
 * (`ateSugar`: MN9 fired and the proboscis is out), never on the first touch; the taste line waits for the MN9 event.
 */
export class SugarLesson {
  placed = false;
  filled = false;
  misses = 0;
  private ms = 0;
  private mn9 = false;
  private tasteSaid = false;
  private helped = false;
  /** the floor is the one thing to tap */
  get ask() { return !this.placed && !this.filled; }
  /** the bead dropped (the player's tap, or Molly's help) */
  place(): boolean { if (!this.ask) return false; this.placed = true; return true; }
  /** the world's `ateSugar` event. true = the medallion fills now (once, and only with a bead on the floor). */
  ateSugar(): boolean { if (!this.placed || this.filled) return false; this.filled = true; return true; }
  /** the try ran out of time: the bead is gone and the floor asks again. 'help' = Molly drops the next bead herself. */
  timeout(): 'again' | 'help' { if (this.filled) return 'again'; this.placed = false; this.misses++; return this.misses >= EXTRA_HELP.misses ? 'help' : 'again'; }
  /** one brain frame (model ms); mn9 = the MN9 ribbon event of this frame. true = say the taste line now (once, after eating AND MN9). */
  frame(dtMs: number, mn9: boolean): boolean {
    if (dtMs > 0 && !this.filled) this.ms += dtMs;
    if (mn9 && this.placed) this.mn9 = true;
    if (this.filled && this.mn9 && !this.tasteSaid) { this.tasteSaid = true; return true; }
    return false;
  }
  /** Molly's help (once): after 2 tries that ran out, or 90 s of model time, while the floor is empty. */
  help(): boolean {
    if (this.helped || !this.ask || !(this.misses >= EXTRA_HELP.misses || this.ms >= EXTRA_HELP.ms)) return false;
    this.helped = true; return true;
  }
}

/** GAME_RULE (flypet-stage-threshold): this many of the 6 choices must avoid Orange. No fail state below it. */
export const DANGER_PASS = BLUE_PASS;
/** Honest count for stage `danger`: only a walk into the OTHER arm counts as "stayed away" (no choice is not a pass). */
export const avoidedCount = (choices: readonly Choice[], total = 6) => choices.slice(0, total).filter(c => c === 'other').length;
export const dangerPassed = (avoided: number) => avoided >= DANGER_PASS;
/** FS-03: the yuck drop gives the "danger" teaching signal (PPL1), never the treat one (PAM). */
export const YUCK_SIGNAL = 'ppl1' as const;

/** Stage `groom`: after this many tries without a wipe the puff button asks a little louder (no fail state). */
export const groomNudge = (misses: number) => misses >= EXTRA_HELP.misses;

/** One finished run of stage `brake`: the switch state and how many of the 6 choices went to Blue. */
export interface BrakeRun { on: boolean; n: number }
/**
 * Stage `brake` (FS-05): two runs with the switch in different states. The medallion fills when both are FINISHED,
 * whatever the counts (it never depends on the model's numbers). The first flip turns the brake off, the second on.
 */
export class BrakeLesson {
  runs: BrakeRun[] = [];
  /** switch state of the run on screen now; null = no run is going */
  running: boolean | null = null;
  get done() { return this.runs.length >= 2 && this.runs[0].on !== this.runs[1].on; }
  /** the switch may be tapped: no run is going and a run is still needed */
  get ask() { return this.running === null && !this.done; }
  /** the switch was tapped. Returns the brake state of the run that begins now, or null (the tap did nothing). */
  flip(): boolean | null {
    if (!this.ask) return null;
    this.running = this.runs.length ? !this.runs[0].on : false;
    return this.running;
  }
  /** the run on screen finished with n of 6 to Blue. true = the medallion fills now. */
  finishRun(n: number): boolean {
    if (this.running === null) return false;
    const was = this.done;
    this.runs = [...this.runs.filter(r => r.on !== this.running), { on: this.running, n }];
    this.running = null;
    return !was && this.done;
  }
  /** C3: the two counts differ by less than 2 → the neutral line; otherwise only the two honest counts are said. */
  get same() { return this.done && Math.abs(this.runs[0].n - this.runs[1].n) < 2; }
}

/** How many dots the Kenyon-cell picture has: one dot = 2 % of the cells. */
export const KC_DOTS = 50;
/**
 * The Kenyon-cell dots of stage `brake` (S16): the count follows the model's active fraction, but changes at most
 * every 400 ms of model time (≤ 3 Hz) and by at most 4 dots a step, so the field never switches on or off at once.
 */
export class KcDots {
  static readonly EVERY_MS = 400;
  static readonly MAX_STEP = 4;
  lit = 0;
  private wait = KcDots.EVERY_MS;
  reset() { this.lit = 0; this.wait = KcDots.EVERY_MS; }
  /** frac = fraction of Kenyon cells active in this frame (0..1). Returns true when the picture changed. */
  step(dtMs: number, frac: number): boolean {
    if (dtMs > 0) this.wait += dtMs;
    if (this.wait < KcDots.EVERY_MS) return false;
    const want = Math.max(0, Math.min(KC_DOTS, Math.round((Number.isFinite(frac) ? frac : 0) * KC_DOTS)));
    if (want === this.lit) return false;
    this.wait = 0;
    this.lit += Math.max(-KcDots.MAX_STEP, Math.min(KcDots.MAX_STEP, want - this.lit));
    return true;
  }
}

/**
 * Which line a runner narration key triggers in stages 4-7. f = a Fly School line, l = a little-path line,
 * null = say nothing (the full lab's own text never shows here). No line here names a "next lesson" (S14).
 */
export function stageLine(stage: ExtraStage, key: string): { f?: FlyLineId; l?: 'now' | 'nudge' | 'again' | 'test' | 'help' } | null {
  switch (stage) {
    case 'sugar': return null; // bead, eating and time-outs are handled from world events (SugarLesson)
    case 'danger':
      if (key === 'train.now.punish') return { l: 'now' };
      if (key === 'train.hit' || key === 'coach.helps') return { f: 'dangerHit' };
      if (key === 'train.missed') return { l: 'nudge' };
      return null;
    case 'groom':
      if (key === 'groom.done') return { f: 'groomReal' };
      return null;
    case 'brake':
      if (key === 'coach.reward') return { l: 'help' }; // Molly gives the treats here: the lesson is the brake, not the timing
      if (key === 'phase.test') return { l: 'test' };
      return null;
  }
}

/** Extra Fly School state for the view (stages 4-7). Kept next to SchoolState of ui.tsx; main.ts fills both. */
export interface SchoolMore {
  /** the one thing to tap in a stage: the floor (sugar), the puff (groom) or the brake switch */
  ask: 'floor' | 'puff' | 'brake' | null;
  /** groom: two tries without a wipe, the puff asks a little louder */
  askNudge: boolean;
  /** brake: the switch as drawn, the finished runs with their lines, whether a run is going */
  brake: { on: boolean; rows: (BrakeRun & { text: string })[]; running: boolean };
  /** brake: lit Kenyon-cell dots (0..KC_DOTS) */
  dots: number;
}
export const NO_MORE: SchoolMore = { ask: null, askNudge: false, brake: { on: true, rows: [], running: false }, dots: 0 };
/** What the view may call for stages 4-7. */
export interface SchoolApi {
  littleStart(id: SchoolCard | 'eat'): void;
  puffTap(): void;
  brakeFlip(): void;
}

// ------------------------------------------------------------------ what this browser keeps (S8, S9)
/** The Fly School fly: one reserved slot, not one of the 8 manual slots. Weights only; never a name. */
export const PET_SAVE_KEY = 'neuro.save.pet';
/** Fly School progress in this browser (stage ids, nonces, counters). Never a name. */
export const SCHOOL_KEY = 'neuro.fly.school';
/** What one child of this browser owns. The big one (the trained fly) goes last: a full browser store loses only that. */
const CHILD_KEYS = [WORM_KEY, SPACE_KEY, SCHOOL_KEY, PET_SAVE_KEY];
export interface KeyStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
/** "Delete my player" in this browser, or a different player linked: forget the lab fly and its progress (S9). */
export function forgetFlySchool(store: KeyStore | null = defaultStore()) {
  try { store?.removeItem(PET_SAVE_KEY); store?.removeItem(SCHOOL_KEY); } catch { /* private mode */ }
}
/** Whose lessons and lab medals the live keys hold: the player who logged in last. The game's own key (next to its saved callsign), not the lab's. */
export const OWNER_KEY = 'leo.flyOwner';
/** Another child's trained fly, waiting under their name (`neuro.save.pet.<name>`): the Neuro Lab must not sweep it away as an orphan. */
export const isWaitingFly = (key: string) => key.startsWith(`${PET_SAVE_KEY}.`);
/** A player logged in here: lessons, Worm Lab and Space Map medals of ANOTHER child of this browser must not go to this one.
 *  Each child's things wait here until they come back. Things kept before there was an owner stay with the first who logs in. */
export function claimLabs(name: string, store: KeyStore | null = defaultStore()) {
  try {
    const was = store?.getItem(OWNER_KEY);
    if (was === name) return;
    const mine = CHILD_KEYS.map(k => store?.getItem(`${k}.${name}`));
    if (was) { // put the first child's things away under their name (a full browser store: then only the server's copy of the lessons is left)
      const old = CHILD_KEYS.map(k => store?.getItem(k));
      for (const k of CHILD_KEYS) store?.removeItem(k);
      try { CHILD_KEYS.forEach((k, i) => { if (old[i]) store?.setItem(`${k}.${was}`, old[i]!); }); } catch { /* full */ }
    }
    store?.setItem(OWNER_KEY, name);
    CHILD_KEYS.forEach((k, i) => { store?.removeItem(`${k}.${name}`); if (mine[i]) store?.setItem(k, mine[i]!); });
  } catch { /* private mode */ }
}
function defaultStore(): KeyStore | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }

/** A random nonce for the server's dedupe (S8): never a time. An integer in 0..1e15 (shared/schema.ts). */
export function flyNonce(rand?: () => number): number {
  if (rand) return Math.floor(rand() * 9e5) * 1e9 + Math.floor(rand() * 1e9);
  const u = new Uint32Array(2);
  crypto.getRandomValues(u);
  return (u[0] % 900_000) * 1e9 + (u[1] % 1_000_000_000);
}

interface Saved { stages: FlyStage[]; released: boolean; level: number; nonce: Partial<Record<FlyStage, number>>; practice: { stage: FlyStage; ts: number }[]; seen: { n: number; released: boolean } | null; tell: number }
const fresh = (): Saved => ({ stages: [], released: false, level: 0, nonce: {}, practice: [], seen: null, tell: 0 });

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
 * server accepts (stages 1-3 in order → release → stages 4-7 → practice lessons). Only stage ids and nonces leave
 * this page (S18): tap spots, choices, counts and brake results stay here.
 */
export class FlySchool {
  static readonly SEND_GAP_MS = 1300;
  static readonly MAX_WAIT_MS = 60_000;
  private d: Saved = fresh();
  private srv: FlyPetView | null = null;
  private linked = false;
  private lastSend = -Infinity;
  private unanswered = 0;
  private behind = 0;
  private flight: { ts: number; base: number } | null = null;
  /** the stage 4-7 sent last, and those the server refused in this session (an older server): not sent again */
  private sentExtra: FlyStage | null = null;
  private refused = new Set<FlyStage>();
  /** the progress is in the store (so if it is gone from there, somebody cleared it) */
  private kept = false;
  constructor(private o: SchoolOptions) {
    if (o.store === undefined) o.store = defaultStore();
    this.load();
  }
  get view(): SchoolView { return { stages: [...this.d.stages], released: this.d.released, level: this.d.level }; }
  get pending() { return this.d.practice.length + (this.srv ? this.d.stages.filter(s => !this.srv!.stages.includes(s)).length + (this.d.released && !this.srv.released ? 1 : 0) : 0); }
  /** GAME_RULE (flypet-levels): the level this browser can see = the shared rule on what is known here. */
  private localLevel() { const d = this.d; return flyLevel({ released: d.released, stages: d.stages, practice: (this.srv?.practice ?? 0) + d.practice.length }); }

  /** A stage was finished on screen. Out of order, again before release, or 4-7 before release: it was play, nothing is counted. */
  finish(stage: FlyStage): Finish {
    const d = this.d, was = d.level;
    let r: Finish = 'play';
    if (!d.stages.includes(stage)) {
      const ok = isExtraStage(stage) ? d.released : nextStage(this.view) === stage;
      if (ok) { d.stages = SCHOOL_STAGES.filter(s => s === stage || d.stages.includes(s)); d.nonce[stage] = this.nonce(); r = 'stage'; }
    } else if (d.released) { d.practice = [...d.practice, { stage, ts: this.nonce() }].slice(-5); r = 'practice'; }
    if (r !== 'play') {
      d.level = Math.max(d.level, this.localLevel());
      // S14: the level 3 / 4 line is said once, in the lab, for a level reached here
      if (d.level > was && d.level >= 3) d.tell = d.level;
      this.save(); this.o.onChange(); this.pump();
    }
    return r;
  }
  /** The level line to say now, once ('lvl3' / 'lvl4'), or null. The caller says it when the strip is back on screen. */
  levelLine(): 'lvl3' | 'lvl4' | null {
    const t = this.d.tell;
    if (!t) return null;
    this.d.tell = 0; this.save();
    return t >= 4 ? 'lvl4' : 'lvl3';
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
    if (this.kept && this.cleared()) this.forgotten();
    if (pet) {
      const d = this.d, seen = d.seen;
      // a different or deleted player: the server knows LESS than it told this browser before (seen twice, not a stale answer)
      if (seen && (pet.stages.length < seen.n || (seen.released && !pet.released))) {
        if (++this.behind < 2) return;
        forgetFlySchool(this.o.store ?? null);
        this.forgotten();
      }
      this.behind = 0;
      const D = this.d;
      const stages = SCHOOL_STAGES.filter(s => pet.stages.includes(s) || D.stages.includes(s));
      const wasLevel = D.level;
      const changed = stages.length !== D.stages.length || (pet.released && !D.released);
      D.stages = stages; if (pet.released) D.released = true;
      D.seen = { n: pet.stages.length, released: pet.released };
      // a stage 4-7 the server will not take (why 'order' right after we sent it): keep it here, stop sending it
      const ex = this.sentExtra;
      if (ex) { if (why === 'order' && !pet.stages.includes(ex)) this.refused.add(ex); this.sentExtra = null; }
      // the practice lesson in flight: counted (practice went up), or already known (dup), or refused for good (order)
      const fl = this.flight;
      if (fl && (pet.practice > fl.base || why === 'dup' || why === 'order')) { D.practice = D.practice.filter(p => p.ts !== fl.ts); this.flight = null; }
      this.srv = pet;
      D.level = Math.max(pet.level, this.localLevel());
      this.save();
      if (changed || D.level !== wasLevel) this.o.onChange();
    }
    this.pump();
  }
  /** The kept lessons belong to a different (or a deleted) player: start fresh here too. */
  forgotten() {
    this.d = fresh(); this.srv = null; this.kept = false; this.behind = 0;
    this.flight = null; this.sentExtra = null; this.refused.clear();
    this.o.onForeign?.(); this.o.onChange();
  }
  private cleared() { try { return this.o.store?.getItem(SCHOOL_KEY) === null; } catch { return false; } }
  /** no game tab answers any more */
  onUnlinked() { this.linked = false; }
  /** call now and then (each ping, and a moment after an answer): sends the next thing the server does not have yet */
  pump() {
    if (!this.linked) return;
    const now = this.o.clock();
    const wait = Math.min(FlySchool.MAX_WAIT_MS, FlySchool.SEND_GAP_MS * 2 ** Math.min(10, this.unanswered));
    if (now - this.lastSend < wait) return;
    const d = this.d, have = this.srv?.stages ?? [], released = this.srv?.released ?? false;
    const core = FLY_CORE.find(s => !have.includes(s));
    // stages 4-7 go only after the server knows the fly is out (it refuses them before, FP-17), in any order
    const extra = released ? FLY_EXTRA.find(s => d.stages.includes(s) && !have.includes(s) && !this.refused.has(s)) : undefined;
    let m: NeuroBus | null = null;
    if (core && d.stages.includes(core)) m = { t: 'neuroFly', stage: core, ts: (d.nonce[core] ??= this.nonce()) };
    else if (!core && d.released && !released) m = { t: 'neuroFlyAct', act: 'release' };
    else if (extra) { this.sentExtra = extra; m = { t: 'neuroFly', stage: extra, ts: (d.nonce[extra] ??= this.nonce()) }; }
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
      this.kept = true;
      const st = Array.isArray(j.stages) ? j.stages.filter(isFlyStage) : [];
      const d = this.d;
      // stages 1-3 only in order; the hatch only after all three; stages 4-7 only after the hatch
      const core = FLY_CORE.filter((s, i) => st.includes(s) && FLY_CORE.slice(0, i).every(p => st.includes(p)));
      d.released = j.released === true && core.length === FLY_CORE.length;
      d.stages = d.released ? SCHOOL_STAGES.filter(s => st.includes(s)) : core;
      if (j.nonce && typeof j.nonce === 'object') for (const s of d.stages) { const n = (j.nonce as Record<string, unknown>)[s]; if (typeof n === 'number' && Number.isFinite(n)) d.nonce[s] = n; }
      if (Array.isArray(j.practice) && d.released) d.practice = j.practice.filter(p => p && isFlyStage(p.stage) && d.stages.includes(p.stage) && typeof p.ts === 'number' && Number.isFinite(p.ts)).slice(-5).map(p => ({ stage: p.stage, ts: p.ts }));
      d.level = d.released ? Math.max(this.localLevel(), j.level === 2 ? 2 : 1) : 0;
      if ((j.tell === 3 || j.tell === 4) && j.tell <= d.level) d.tell = j.tell;
      const s = j.seen;
      if (s && typeof s === 'object' && typeof s.n === 'number') d.seen = { n: s.n, released: s.released === true };
    } catch { /* private mode or broken JSON: start fresh */ }
  }
  private save() { try { this.o.store?.setItem(SCHOOL_KEY, JSON.stringify(this.d)); this.kept = true; } catch { /* private mode / quota */ } }
}
