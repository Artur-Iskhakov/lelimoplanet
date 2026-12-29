// 🪱 Worm Lab: a small graded network on the REAL wiring of C. elegans (client/public/worm/worm.json, 279 wired neurons).
// Most worm neurons do not fire spikes like the fly's: their voltage goes up and down smoothly, so this is not the fly engine.
//
// REAL  : who is connected to whom and how many contacts (Varshney et al. 2011, after White et al. 1986); the cell names.
// MODEL : everything that moves. One equation for every cell; the four gains below; the sign of each connection:
//         - GABA cells inhibit;
//         - touch cells: gap junctions excite, chemical synapses inhibit (Chalfie et al. 1985 suggested that these
//           synapses switch off the wrong pathway);
//         - backward team (AVA AVD AVE DA VA) and forward team (AVB PVC DB VB) excite inside the team, inhibit each other.
//         The worm crawls forward by itself because AVB gets a steady push.
// The check against real laser experiments (Chalfie et al. 1985) is tests/worm/chalfie.test.ts.

export interface WormNeuron { n: string; k: string; nt: string[]; p: number[]; l: number[][] }
export interface WormData {
  about: string;
  counts: { neurons: number; wired: number; chem: number; gap: number; nmj: number };
  neurons: WormNeuron[]; chem: number[]; gap: number[]; nmj: number[];
}

/** AVAL → AVA, VB7 → VB, AVM → AVM */
export function classOf(n: string): string {
  const m = /^(AS|DA|DB|DD|VA|VB|VC|VD)\d+$/.exec(n);
  if (m) return m[1];
  return /^[A-Z]{3}[LR]$/.test(n) ? n.slice(0, 3) : n;
}
export const TEAM_BACK = ['AVA', 'AVD', 'AVE', 'DA', 'VA'] as const;
export const TEAM_FWD = ['AVB', 'PVC', 'DB', 'VB'] as const;
export const HEAD_TOUCH = ['ALM', 'AVM'] as const;
export const TAIL_TOUCH = ['PLM', 'PVM'] as const;
const has = (l: readonly string[], c: string) => l.includes(c);
const isTouch = (c: string) => has(HEAD_TOUCH, c) || has(TAIL_TOUCH, c);

/** The free numbers of the model (MODEL). Fitted once so that the healthy worm and most of the Chalfie table come out right. */
export const P = {
  /** ms */ tau: 60,
  /** strength of the chemical synapses / of the gap junctions */ chem: 5.9, gap: 2.8,
  /** how much stronger the two teams push each other down, and the touch cells' chemical synapses */ rival: 0.42, off: 3.5,
  /** how much stronger the touch cells' own gap junctions are (their main way in) */ feel: 48,
  /** contacts outside the touch circuit count this much */ other: 0.02,
  /** a cell with few contacts reacts more to each one (it is smaller): contacts are divided by (size + all contacts of the cell) */ size: 3,
  /** steady push on AVB */ tonic: 1.5,
  /** a touch: size and fade-out (ms) */ touch: 32, touchTau: 900,
  /** the backward team gets tired, so backing up ends by itself: strength, time (ms) */ tire: 2, tireTau: 2500,
};
const CORE = new Set<string>([...TEAM_BACK, ...TEAM_FWD, ...HEAD_TOUCH, ...TAIL_TOUCH]);

/** Sign and extra gain of a chemical synapse (MODEL, see the header). */
export function gainOf(pre: string, post: string, gaba: boolean): number {
  if (gaba) return -1;
  if (isTouch(pre)) return -P.off;
  if (has(TEAM_BACK, pre) && has(TEAM_FWD, post)) return -P.rival;
  if (has(TEAM_FWD, pre) && has(TEAM_BACK, post)) return -P.rival;
  return 1;
}

export type Drive = 'forward' | 'back' | 'still';
/** F - B above this: the body wave runs to the tail (forward); below the negative one: backward; between: the worm stands still. */
export const MOVE = 0.06;

export class WormBrain {
  readonly data: WormData;
  readonly N: number;
  readonly names: string[];
  readonly cls: string[];
  /** activity of each cell, about -1 … 1 (0 = resting) */
  readonly v: Float32Array;
  readonly dead: Uint8Array;
  /** ms of model time */
  time = 0;
  private readonly inp: Float32Array;
  private readonly stim: Float32Array;
  private readonly tonic: Float32Array;
  private readonly tired: Float32Array; private readonly backTeam: number[];
  private readonly pre: Uint16Array; private readonly post: Uint16Array; private readonly w: Float32Array;
  private readonly ga: Uint16Array; private readonly gb: Uint16Array; private readonly gwa: Float32Array; private readonly gwb: Float32Array;
  private readonly fwd: number[]; private readonly back: number[];

  constructor(data: WormData) {
    this.data = data;
    const n = data.neurons;
    this.N = n.length;
    this.names = n.map(x => x.n); this.cls = this.names.map(classOf);
    this.v = new Float32Array(this.N); this.dead = new Uint8Array(this.N);
    this.inp = new Float32Array(this.N); this.stim = new Float32Array(this.N);
    this.tonic = Float32Array.from(this.cls, c => (c === 'AVB' ? P.tonic : 0));
    const nc = data.chem.length / 3, ng = data.gap.length / 3;
    const core = (a: number, b: number) => (CORE.has(this.cls[a]) && CORE.has(this.cls[b]) ? 1 : P.other);
    const all = new Float32Array(this.N).fill(P.size);
    for (let i = 0; i < nc; i++) all[data.chem[3 * i + 1]] += data.chem[3 * i + 2] * core(data.chem[3 * i], data.chem[3 * i + 1]);
    for (let i = 0; i < ng; i++) for (const j of [0, 1]) all[data.gap[3 * i + j]] += data.gap[3 * i + 2] * core(data.gap[3 * i], data.gap[3 * i + 1]);
    this.pre = new Uint16Array(nc); this.post = new Uint16Array(nc); this.w = new Float32Array(nc);
    for (let i = 0; i < nc; i++) {
      const a = this.pre[i] = data.chem[3 * i], b = this.post[i] = data.chem[3 * i + 1];
      this.w[i] = (P.chem * data.chem[3 * i + 2] * core(a, b) * gainOf(this.cls[a], this.cls[b], n[a].nt.includes('GABA'))) / all[b];
    }
    this.ga = new Uint16Array(ng); this.gb = new Uint16Array(ng); this.gwa = new Float32Array(ng); this.gwb = new Float32Array(ng);
    for (let i = 0; i < ng; i++) {
      const a = this.ga[i] = data.gap[3 * i], b = this.gb[i] = data.gap[3 * i + 1], g = P.gap * data.gap[3 * i + 2] * core(a, b) * (isTouch(this.cls[a]) || isTouch(this.cls[b]) ? P.feel : 1);
      this.gwa[i] = g / all[a]; this.gwb[i] = g / all[b];
    }
    const team = (l: readonly string[]) => this.cls.flatMap((c, i) => (l.includes(c) ? [i] : []));
    this.tired = new Float32Array(this.N); this.backTeam = team(TEAM_BACK);
    this.fwd = team(['DB', 'VB']); this.back = team(['DA', 'VA']);
  }

  /** cells of the given classes ('ALM') or single names ('ALML') */
  idx(which: readonly string[]): number[] {
    return this.names.flatMap((n, i) => (which.includes(n) || which.includes(this.cls[i]) ? [i] : []));
  }
  kill(which: readonly string[]) { for (const i of this.idx(which)) { this.dead[i] = 1; this.v[i] = 0; this.stim[i] = 0; } }
  /** a new, healthy worm */
  reset() { this.dead.fill(0); this.v.fill(0); this.stim.fill(0); this.tired.fill(0); this.time = 0; }
  touch(where: 'head' | 'tail', size = 1) {
    for (const i of this.idx(where === 'head' ? HEAD_TOUCH : TAIL_TOUCH)) if (!this.dead[i]) this.stim[i] = P.touch * size;
  }

  /** advance the model by `ms` */
  step(ms: number) {
    const { v, inp, stim, dead, N } = this;
    for (let left = ms; left > 1e-6;) {
      const dt = Math.min(5, left); left -= dt; this.time += dt;
      for (let i = 0; i < N; i++) inp[i] = this.tonic[i] + stim[i];
      for (let i = 0; i < this.w.length; i++) { const x = v[this.pre[i]]; if (x > 0) inp[this.post[i]] += this.w[i] * x; }
      const kt = dt / P.tireTau;
      for (const i of this.backTeam) { this.tired[i] += kt * (Math.max(0, v[i]) - this.tired[i]); inp[i] -= P.tire * this.tired[i]; }
      // gap junctions: current runs from the more active cell to the less active one; a removed cell has none
      const k = dt / P.tau;
      for (let i = 0; i < this.ga.length; i++) {
        const a = this.ga[i], b = this.gb[i];
        if (dead[a] || dead[b]) continue;
        const c = v[a] - v[b];
        inp[b] += this.gwb[i] * c; inp[a] -= this.gwa[i] * c;
      }
      const fade = Math.exp(-dt / P.touchTau);
      for (let i = 0; i < N; i++) {
        stim[i] *= fade;
        v[i] = dead[i] ? 0 : v[i] + k * (Math.tanh(inp[i]) - v[i]);
      }
    }
  }
  private mean(l: number[]) { let s = 0; for (const i of l) s += Math.max(0, this.v[i]); return s / l.length; }
  /** forward / backward motor drive, 0 … 1 (DB + VB cells, DA + VA cells) */
  get F() { return this.mean(this.fwd); }
  get B() { return this.mean(this.back); }
  /** > 0 forward, < 0 backward */
  get net() { return this.F - this.B; }
  get drive(): Drive { const n = this.net; return n > MOVE ? 'forward' : n < -MOVE ? 'back' : 'still'; }
}

export interface Reaction { before: number; min: number; max: number; what: 'back' | 'stop' | 'faster' | 'none' }
/** Touch a resting worm once and say what the body does in the next 1.5 s. The lab, the detective game and the tests share this. */
export function react(b: WormBrain, where: 'head' | 'tail', size = 1): Reaction {
  b.step(1500);
  const before = b.net; let min = before, max = before;
  b.touch(where, size);
  for (let t = 0; t < 1500; t += 25) { b.step(25); min = Math.min(min, b.net); max = Math.max(max, b.net); }
  b.step(4500);
  return { before, min, max, what: verdict(before, min, max) };
}
export function verdict(before: number, min: number, max: number): Reaction['what'] {
  if (min < -MOVE) return 'back';
  if (max > before + 0.08) return 'faster';
  if (before > MOVE && min < MOVE) return 'stop';
  return 'none';
}
