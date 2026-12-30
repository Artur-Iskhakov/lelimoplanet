// 🪱 Worm Lab: the rules of the six activities (GAME_RULE). Pure: no DOM, no three.js, tested in tests/worm/game.test.ts.
//   touch     : touch the front and the back once, see two different answers
//   laser     : switch one cell group off, say what the touch will do, then touch. 3 different tries. No fail state.
//   detective : a mystery worm has one group missing; touch it, look at the clues, pick the group. 2 worms.
//   map       : meet 5 of the 302 nerve cells
//   smell     : 20 worms, two foods, one lesson (smell.ts). Done after a second run with one part switched off
//   duel      : fly or worm? four questions (duel.ts)
// The answer always comes from what the model worm really did, never from a table.
import type { WormBrain, Reaction } from './brain';
import { verdict, MOVE } from './brain';
import { Duel } from './duel';
import { SmellLesson } from './smell';
import { WORM_KEY } from '../../../shared/neuro';

export type End = 'head' | 'tail';
export type What = Reaction['what'];
export const MODES = ['touch', 'laser', 'detective', 'map', 'smell', 'duel'] as const;
export type Mode = (typeof MODES)[number];

export const GROUPS = ['front', 'rear', 'backward', 'forward'] as const;
export type Group = (typeof GROUPS)[number];
export const GROUP_CELLS: Record<Group, readonly string[]> = { front: ['ALM', 'AVM'], rear: ['PLM'], backward: ['AVA', 'AVD'], forward: ['AVB', 'PVC'] };
/** the end whose answer changes when the group is off: the prediction asks about that one first */
export const GROUP_ASKS: Record<Group, End> = { front: 'head', rear: 'tail', backward: 'head', forward: 'tail' };

/** three answers to choose from; "stops" and "nothing" are both "it does not run away" */
export const GUESSES = ['back', 'faster', 'stay'] as const;
export type Guess = (typeof GUESSES)[number];
export const guessOf = (w: What): Guess => (w === 'back' ? 'back' : w === 'faster' ? 'faster' : 'stay');

export const LASER_TRIES = 3, MYSTERIES = 2, MEET = 5;
/** ms the worm is watched after a touch, and the longest wait until the next touch */
export const WATCH_MS = 1500, REST_MS = 4500;

/** Watches the live worm after a touch and says what it did. */
export class TouchWatch {
  end: End | null = null;
  private t = 0; private before = 0; private min = 0; private max = 0; private told = false;
  private readonly brain: WormBrain;
  constructor(brain: WormBrain) { this.brain = brain; }
  get busy() { return this.end !== null; }
  start(end: End): boolean {
    if (this.busy) return false;
    this.end = end; this.t = 0; this.told = false;
    this.before = this.min = this.max = this.brain.net;
    this.brain.touch(end);
    return true;
  }
  /** after every brain step; returns the answer once, 1.5 s after the touch */
  tick(ms: number): { end: End; what: What; crawls: boolean } | null {
    if (!this.end) return null;
    const n = this.brain.net;
    this.t += ms; this.min = Math.min(this.min, n); this.max = Math.max(this.max, n);
    const end = this.end;
    if (this.t >= WATCH_MS + 100 && this.told && (this.t >= REST_MS || Math.abs(n - this.before) < 0.03)) this.end = null;
    if (this.told || this.t < WATCH_MS) return null;
    this.told = true;
    return { end, what: verdict(this.before, this.min, this.max), crawls: this.before > MOVE };
  }
  cancel() { this.end = null; }
}

export interface LaserState { group: Group | null; ask: End; guess: Guess | null; saw: What | null; tried: Group[]; hits: boolean[] }
export interface CaseState { group: Group | null; clues: { head: What | null; tail: What | null; crawls: boolean | null }; solved: number; wrong: Group[]; done: boolean }

const noClues = () => ({ head: null, tail: null, crawls: null });

export class WormGame {
  mode: Mode = 'touch';
  readonly medals = new Set<Mode>();
  touched: Record<End, What | null> = { head: null, tail: null };
  laser: LaserState = { group: null, ask: 'head', guess: null, saw: null, tried: [], hits: [] };
  mystery: CaseState = { group: null, clues: noClues(), solved: 0, wrong: [], done: false };
  met = new Set<string>();
  readonly smell: SmellLesson; readonly duel = new Duel();
  private last: Group | null = null;
  private readonly brain: WormBrain; private readonly rnd: () => number;
  constructor(brain: WormBrain, medals: readonly Mode[] = [], rnd: () => number = Math.random) {
    this.brain = brain; this.rnd = rnd; this.smell = new SmellLesson(brain.data, rnd);
    for (const m of medals) this.medals.add(m);
  }
  /** the next activity to do (it glows); null = all done */
  get next(): Mode | null { return MODES.find(m => !this.medals.has(m)) ?? null; }

  /** a new healthy worm for an activity; everything stays open, in any order */
  enter(mode: Mode) {
    this.mode = mode;
    this.brain.reset(); this.brain.step(1500);
    if (mode === 'touch') this.touched = { head: null, tail: null };
    if (mode === 'laser') this.laser = { group: null, ask: 'head', guess: null, saw: null, tried: [], hits: [] };
    if (mode === 'smell') this.smell.start();
    if (mode === 'duel') this.duel.start();
    if (mode === 'detective') { this.mystery = { group: null, clues: noClues(), solved: 0, wrong: [], done: false }; this.newCase(); }
  }

  // ---- laser
  /** may the child touch the worm now? (laser: only the asked end, after a guess) */
  canTouch(end: End): boolean {
    if (this.mode === 'laser') return this.laser.guess !== null && this.laser.saw === null && end === this.laser.ask;
    if (this.mode === 'detective') return !this.mystery.done;
    return this.mode === 'touch';
  }
  canZap(g: Group): boolean { return this.mode === 'laser' && this.laser.group === null && !this.laser.tried.includes(g); }
  zap(g: Group): boolean {
    if (!this.canZap(g)) return false;
    this.brain.kill(GROUP_CELLS[g]);
    Object.assign(this.laser, { group: g, ask: GROUP_ASKS[g], guess: null, saw: null });
    return true;
  }
  guess(x: Guess): boolean {
    if (this.mode !== 'laser' || !this.laser.group || this.laser.guess) return false;
    this.laser.guess = x; return true;
  }
  /** a fresh healthy worm for the next laser try (or a new row of tries) */
  fresh() {
    if (this.mode !== 'laser') return;
    this.brain.reset(); this.brain.step(1500);
    const L = this.laser;
    if (L.hits.length >= LASER_TRIES) { L.tried = []; L.hits = []; }
    L.group = null; L.guess = null; L.saw = null;
  }

  // ---- detective
  newCase() {
    const M = this.mystery;
    if (M.solved >= MYSTERIES) M.solved = 0;
    const pool = GROUPS.filter(g => g !== this.last);
    M.group = pool[Math.min(pool.length - 1, Math.floor(this.rnd() * pool.length))]; this.last = M.group;
    M.clues = noClues(); M.wrong = []; M.done = false;
    this.brain.reset(); this.brain.kill(GROUP_CELLS[M.group]); this.brain.step(1500);
  }
  /** both ends were touched: now the child can name the missing group */
  get canAccuse() { const c = this.mystery.clues; return this.mode === 'detective' && !this.mystery.done && c.head !== null && c.tail !== null; }
  accuse(g: Group): boolean | null {
    const M = this.mystery;
    if (!this.canAccuse || M.wrong.includes(g)) return null;
    if (g !== M.group) { M.wrong.push(g); return false; }
    M.done = true; M.solved++;
    return true;
  }

  /** the worm answered a touch. Returns true when a medal was just won. */
  saw(end: End, what: What, crawls: boolean): boolean {
    if (this.mode === 'touch') {
      this.touched[end] = what;
      return this.touched.head === 'back' && this.touched.tail === 'faster' && this.win('touch');
    }
    if (this.mode === 'laser') {
      const L = this.laser;
      if (!L.group || !L.guess || L.saw || end !== L.ask) return false;
      L.saw = what; L.tried.push(L.group); L.hits.push(guessOf(what) === L.guess);
      return L.hits.length >= LASER_TRIES && this.win('laser');
    }
    if (this.mode === 'detective') { this.mystery.clues[end] = what; this.mystery.clues.crawls = crawls; }
    return false;
  }
  /** call after a correct accuse() */
  caseClosed(): boolean { return this.mystery.solved >= MYSTERIES && this.win('detective'); }
  meet(name: string): boolean { this.met.add(name); return this.met.size >= MEET && this.win('map'); }
  /** call when a smell run is over: a plain run and one with a part switched off make the medal */
  smelled(): boolean { return this.smell.runs >= 2 && this.win('smell'); }
  dueled(): boolean { return this.duel.done && this.win('duel'); }
  /** true every time an activity is finished; the medal itself is kept once */
  private win(m: Mode): boolean { const first = !this.medals.has(m); this.medals.add(m); return first; }
}

// ---------------------------------------------------------------- medals are kept in this browser only
export function loadMedals(): Mode[] {
  try { const a = JSON.parse(localStorage.getItem(WORM_KEY) ?? '[]') as unknown; return Array.isArray(a) ? MODES.filter(m => a.includes(m)) : []; } catch { return []; }
}
export function saveMedals(m: Iterable<Mode>) { try { localStorage.setItem(WORM_KEY, JSON.stringify([...m])); } catch { /* private mode */ } }
