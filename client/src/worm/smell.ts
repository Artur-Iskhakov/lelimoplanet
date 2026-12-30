// 🪱 Worm Lab, smell school: 20 computer worms choose between two foods, eat the one that makes them ill, and choose again.
// Pure: no DOM, no three.js, tested in tests/worm/smell.test.ts.
//
// REAL  : which cells do what (laser and mutant experiments: Zhang, Lu & Bargmann 2005; Ha et al. 2010) and how many contacts
//         run from the teacher cells (ADF) over the link cells (RIA) to the head-turning cells (SMD) (Varshney et al. 2011).
// MODEL : one number for "likes the smell". It starts above zero, a lesson pulls it down, and the lesson only counts when
//         every step of that route is there. LIKE and SHIFT are our choice: real worms differ less clearly.
// GAME_RULE: 20 worms, the two colours, the order of the steps.
import { classOf, type WormData } from './brain';

export const SMELL_PARTS = ['nose', 'teacher', 'link'] as const;
export type SmellPart = (typeof SMELL_PARTS)[number];
export const SMELL_CELLS: Record<SmellPart, readonly string[]> = { nose: ['AWB', 'AWC'], teacher: ['ADF'], link: ['RIA'] };
export const FIRST = ['AIY', 'AIB', 'AIZ'], TURN = ['SMDDL', 'SMDDR', 'SMDVL', 'SMDVR'];
/** how much a new worm prefers the purple smell, and how far a full lesson pulls that down (MODEL) */
const LIKE = 0.5, SHIFT = 1;

export class SmellBrain {
  private readonly data: WormData; private readonly cls: string[];
  private readonly off = new Set<string>();
  private readonly whole: { nose: number; teach: number; turn: number };
  /** 0 = never had the lesson, 1 = learned it well */
  memory = 0;
  constructor(data: WormData) { this.data = data; this.cls = data.neurons.map(n => classOf(n.n)); this.whole = this.routes(); }
  /** contacts from living cells of one kind to living cells of another */
  contacts(from: readonly string[], to: readonly string[]): number {
    const { chem } = this.data; let s = 0;
    for (let i = 0; i < chem.length; i += 3) { const a = this.cls[chem[i]], b = this.cls[chem[i + 1]]; if (from.includes(a) && to.includes(b) && !this.off.has(a) && !this.off.has(b)) s += chem[i + 2]; }
    return s;
  }
  private routes() { return { nose: this.contacts(SMELL_CELLS.nose, FIRST), teach: this.contacts(SMELL_CELLS.teacher, SMELL_CELLS.link), turn: this.contacts(SMELL_CELLS.link, TURN) }; }
  reset(off: readonly SmellPart[] = []) { this.off.clear(); for (const p of off) for (const c of SMELL_CELLS[p]) this.off.add(c); this.memory = 0; }
  private part() { const r = this.routes(), w = this.whole; return { nose: r.nose / w.nose, route: Math.min(r.teach / w.teach, r.turn / w.turn) }; }
  /** the purple food made the worm ill: the teacher cells mark the smell */
  lesson() { const p = this.part(); this.memory += (1 - this.memory) * Math.min(p.nose, p.route); }
  /** -1 = always to the green food … 0 = no difference … 1 = always to the purple food */
  get likes(): number { const p = this.part(); return p.nose * (LIKE - SHIFT * this.memory * p.route); }
}

// ------------------------------------------------------------------ the crowd on the dish (units: 1 = dish radius)
export const WORMS = 20;
export const DROPS = { purple: { x: -0.56, y: 0 }, green: { x: 0.56, y: 0 } } as const;
export const DROP_R = 0.24;
export type Food = keyof typeof DROPS;
export type Most = Food | 'half';
export const MOSTS = ['purple', 'half', 'green'] as const;
export const mostOf = (purple: number): Most => (purple >= 13 ? 'purple' : purple <= 7 ? 'green' : 'half');
const SPEED = 0.17, TURN_RATE = 3.2;

export interface Mini { x: number; y: number; h: number; phase: number; go: number; tx: number; ty: number; to: Food | 'mid'; there: boolean }
/** places inside a drop, evenly spread */
const seat = (c: { x: number; y: number }, i: number, r = DROP_R * 0.85) => { const a = i * 2.39996, d = r * Math.sqrt((i + 0.5) / WORMS); return { tx: c.x + d * Math.cos(a), ty: c.y + d * Math.sin(a) }; };

export class Crowd {
  readonly worms: Mini[]; private readonly rnd: () => number; private t = 0;
  /** what the worms do now */
  doing: 'rest' | 'choose' | 'eat' = 'rest';
  /** 0 … 1: how ill they feel (they crawl slower and turn pale) */
  ill = 0;
  constructor(rnd: () => number = Math.random) {
    this.rnd = rnd;
    this.worms = Array.from({ length: WORMS }, (_, i) => ({ x: 0, y: 0, h: 0, phase: rnd() * 6.3, go: 0, ...seat({ x: 0, y: 0 }, i), to: 'mid' as const, there: true }));
    this.scatter();
  }
  /** all worms in the middle of a new dish */
  scatter() { this.doing = 'rest'; this.ill = 0; this.worms.forEach((w, i) => { Object.assign(w, seat({ x: 0, y: 0 }, i), { to: 'mid', there: true, go: 0, h: this.rnd() * 6.3 }); w.x = w.tx; w.y = w.ty; }); }
  /** `likes` from the model → how many of the 20 go to the purple food (one more or less by luck) */
  choose(likes: number): number {
    const luck = Math.floor(this.rnd() * 3) - 1, n = Math.max(0, Math.min(WORMS, Math.round(WORMS * (0.5 + likes / 2)) + luck));
    const order = this.worms.map((_, i) => i).sort((a, b) => this.worms[a].x - this.worms[b].x); // the left ones go left: no tangle in the middle
    order.forEach((i, k) => { const to: Food = k < n ? 'purple' : 'green'; Object.assign(this.worms[i], seat(DROPS[to], k < n ? k : k - n), { to, there: false }); });
    this.doing = 'choose'; this.t = 0;
    return n;
  }
  /** everybody to the middle, where the purple food is now */
  eat() { this.worms.forEach((w, i) => { Object.assign(w, seat({ x: 0, y: 0 }, i, DROP_R), { to: 'mid', there: false }); }); this.doing = 'eat'; this.t = 0; }
  /** worms that have arrived at a food */
  at(f: Food | 'mid') { return this.worms.filter(w => w.there && w.to === f).length; }
  /** true once, when the choice or the meal is over */
  step(dt: number): boolean {
    this.t += dt;
    const eating = this.doing === 'eat', full = eating && this.worms.every(w => w.there);
    if (eating) this.ill = Math.max(0, Math.min(1, this.ill + (full ? dt / 1.6 : 0))); else this.ill = Math.max(0, this.ill - dt / 1.5);
    for (const w of this.worms) {
      const dx = w.tx - w.x, dy = w.ty - w.y, d = Math.hypot(dx, dy);
      if (d < 0.025) w.there = true;
      const want = w.there ? 0.12 : 1 - 0.55 * this.ill;
      w.go += (want - w.go) * Math.min(1, dt * 4);
      w.phase += dt * (1.5 + 7 * w.go);
      if (w.there) continue;
      let a = Math.atan2(dy, dx) - w.h; a = Math.atan2(Math.sin(a), Math.cos(a));
      const near = Math.min(1, d / 0.12); // close to its seat: slower, so it does not circle around it
      w.h += Math.sign(a) * Math.min(Math.abs(a), TURN_RATE * dt) + Math.sin(w.phase * 0.5) * 0.25 * dt * near;
      const v = SPEED * w.go * dt * Math.max(0.15, Math.cos(a)) * (0.35 + 0.65 * near);
      w.x += Math.cos(w.h) * v; w.y += Math.sin(w.h) * v;
    }
    if (this.doing === 'rest') return false;
    if (this.t > 9) for (const w of this.worms) w.there = true; // nobody waits for the last worm
    if (this.worms.every(w => w.there) && (!eating || this.ill >= 1)) { this.doing = 'rest'; return true; }
    return false;
  }
}

// ------------------------------------------------------------------ the steps
/** watch them choose → give the lesson → say what happens → watch. Then the same with new worms and one part switched off. */
export type SmellStep = 'try' | 'trying' | 'teach' | 'eating' | 'guess' | 'testing' | 'seen' | 'off';
export class SmellLesson {
  step: SmellStep = 'try';
  /** worms at the purple food (of 20) before and after the lesson */
  before: number | null = null; after: number | null = null;
  guess: Most | null = null; off: SmellPart | null = null;
  /** parts already tried, finished runs */
  tried: SmellPart[] = []; runs = 0;
  readonly brain: SmellBrain; readonly crowd: Crowd;
  constructor(data: WormData, rnd: () => number = Math.random) { this.brain = new SmellBrain(data); this.crowd = new Crowd(rnd); }
  start() { this.step = 'try'; this.before = this.after = this.guess = this.off = null; this.tried = []; this.runs = 0; this.brain.reset(); this.crowd.scatter(); }
  letChoose(): boolean { if (this.step !== 'try') return false; this.before = this.crowd.choose(this.brain.likes); this.step = 'trying'; return true; }
  teach(): boolean { if (this.step !== 'teach') return false; this.crowd.eat(); this.step = 'eating'; return true; }
  say(g: Most): boolean { if (this.step !== 'guess') return false; this.guess = g; this.after = this.crowd.choose(this.brain.likes); this.step = 'testing'; return true; }
  /** new worms, all cells on; now one part may be switched off */
  again() { if (this.step !== 'seen') return; this.step = 'off'; this.off = this.guess = this.before = this.after = null; if (this.tried.length >= SMELL_PARTS.length) this.tried = []; this.brain.reset(); this.crowd.scatter(); }
  canCut(p: SmellPart) { return this.step === 'off' && !this.tried.includes(p); }
  cut(p: SmellPart): boolean { if (!this.canCut(p)) return false; this.off = p; this.tried.push(p); this.brain.reset([p]); this.step = 'try'; return true; }
  /** returns the step that was just reached, or null */
  tick(dt: number): SmellStep | null {
    if (!this.crowd.step(dt)) return null;
    if (this.step === 'trying') this.step = 'teach';
    else if (this.step === 'eating') { this.brain.lesson(); this.step = 'guess'; }
    else if (this.step === 'testing') { this.step = 'seen'; this.runs++; }
    else return null;
    return this.step;
  }
  get hit() { return this.after !== null && this.guess === mostOf(this.after); }
}
