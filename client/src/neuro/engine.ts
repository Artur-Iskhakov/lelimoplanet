// FLY67 — leaky integrate-and-fire engine for the whole Drosophila brain.
// Copyright (c) 2026 Ruben Gexhaw. MIT License. https://github.com/znatgost/fly67 (FLY67 © 2026 Ruben Gexhaw, MIT)
// Ported to TypeScript for Leo Planet Neuro Lab.
//
// Re-implementation of the Shiu et al. (Nature 2024) model, no dependencies.
// Runs in browsers (Web Worker) and Node.js.
//
// Speed trick: the sub-threshold dynamics are linear, so a neuron that provably cannot reach
// threshold before its next input is not integrated at all ("cold"). Its state is advanced
// analytically (exact exponential solution) only when a spike arrives. Only "hot" neurons —
// close to threshold, refractory or externally driven — are stepped every 0.1 ms.
// The result is identical to stepping all 138k neurons (validation/validate.mjs).

export interface BrainParams {
  /** ms, integration step (same as Brian2 default in the paper) */
  dt: number;
  /** mV resting potential */
  v0: number;
  /** mV reset potential */
  vReset: number;
  /** mV threshold */
  vTh: number;
  /** ms membrane time constant */
  tMbr: number;
  /** ms synaptic time constant */
  tau: number;
  /** ms refractory period */
  tRfc: number;
  /** ms synaptic delay */
  tDly: number;
  /** mV per synapse */
  wSyn: number;
  /** Poisson kick = wSyn * fPoi (enough for an immediate spike) */
  fPoi: number;
  /** false = step every touched neuron every dt (reference mode, ~10x slower) */
  lazy: boolean;
}

export const DEFAULT_PARAMS: Readonly<BrainParams> = Object.freeze({
  dt: 0.1,
  v0: -52,
  vReset: -52,
  vTh: -45,
  tMbr: 20,
  tau: 5,
  tRfc: 2.2,
  tDly: 1.8,
  wSyn: 0.275,
  fPoi: 250,
  lazy: true,
});

/** Connectome in CSR form: presynaptic row → postsynaptic columns, signed synapse counts. */
export interface Graph {
  N: number;
  E: number;
  rowptr: Uint32Array;
  col: Uint32Array;
  w: Int16Array;
}

// ---------------------------------------------------------------- decoding
function readVarints(u8: Uint8Array, pos: number, count: number, out: Uint32Array): number {
  let p = pos;
  for (let i = 0; i < count; i++) {
    let b = u8[p++];
    let v = b & 0x7f;
    if (b & 0x80) {
      b = u8[p++];
      v |= (b & 0x7f) << 7;
      if (b & 0x80) {
        b = u8[p++];
        v |= (b & 0x7f) << 14;
        if (b & 0x80) {
          b = u8[p++];
          v |= (b & 0x7f) << 21;
          if (b & 0x80) {
            b = u8[p++];
            v += (b & 0x7f) * 268435456;
          }
        }
      }
    }
    out[i] = v;
  }
  return p;
}

/** Decode `connectome.bin` (already gunzipped) into CSR arrays. */
export function decodeConnectome(buffer: ArrayBuffer | Uint8Array): Graph {
  const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const magic = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
  if (magic !== 'F67C') throw new Error('not a FLY67 connectome file');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const N = dv.getUint32(8, true);
  const E = dv.getUint32(12, true);
  let p = 28;
  const lens = new Uint32Array(N);
  p = readVarints(u8, p, N, lens);
  const rowptr = new Uint32Array(N + 1);
  for (let i = 0; i < N; i++) rowptr[i + 1] = rowptr[i] + lens[i];
  const col = new Uint32Array(E);
  p = readVarints(u8, p, E, col);
  for (let i = 0; i < N; i++) {
    // undo delta coding
    let acc = 0;
    for (let e = rowptr[i]; e < rowptr[i + 1]; e++) {
      acc += col[e];
      col[e] = acc;
    }
  }
  const zz = new Uint32Array(E);
  readVarints(u8, p, E, zz);
  const w = new Int16Array(E);
  for (let e = 0; e < E; e++) {
    const z = zz[e];
    w[e] = (z >>> 1) ^ -(z & 1);
  }
  return { N, E, rowptr, col, w };
}

// ---------------------------------------------------------------- rng
function xorshift128(seed: number): () => number {
  let a = seed >>> 0 || 1;
  let b = 0x9e3779b9;
  let c = 0x243f6a88;
  let d = 0xb7e15162;
  const next = (): number => {
    const t = a ^ (a << 11);
    a = b;
    b = c;
    c = d;
    d = (d ^ (d >>> 19) ^ (t ^ (t >>> 8))) >>> 0;
    return d / 4294967296;
  };
  for (let i = 0; i < 16; i++) next();
  return next;
}

// ---------------------------------------------------------------- engine
const TABLE = 8192; // lazy-decay lookup length (819 ms; beyond that the state is ~0)

interface RingSlot {
  n: number;
  idx: Int32Array;
}

export class Brain {
  readonly g_: Graph;
  readonly N: number;
  readonly p: BrainParams;
  private readonly decayV: number;
  private readonly decayG: number;
  private readonly gToV: number;
  private readonly A: Float64Array;
  private readonly B: Float64Array;
  private readonly C: Float64Array;
  private readonly cMax: number;
  private readonly theta: number;
  private readonly lazy: boolean;
  private readonly rfcSteps: number;
  private readonly D: number;
  private readonly kick: number;
  private readonly rand: () => number;

  /** v - v0 (mV) */
  readonly u: Float32Array;
  /** synaptic drive (mV) */
  readonly g: Float32Array;
  /** step at which (u, g) of a cold neuron is valid */
  private readonly upd: Int32Array;
  readonly lastSpike: Int32Array;
  private readonly rfc: Uint8Array;
  readonly silenced: Uint8Array;
  /** Hz */
  readonly stimRate: Float32Array;
  stimList: number[] = [];

  /** hot list */
  private readonly active: Int32Array;
  nActive = 0;
  private readonly inActive: Uint8Array;

  private readonly ring: RingSlot[] = [];
  private fired: Int32Array;
  nFired = 0;

  readonly spikeCount: Uint32Array;
  step_ = 0;
  /** optional (Int32Array view, count, step) => void */
  onSpikes: ((idx: Int32Array, count: number, step: number) => void) | null = null;

  constructor(graph: Graph, params: Partial<BrainParams> = {}, seed = 1) {
    this.g_ = graph;
    this.N = graph.N;
    this.p = { ...DEFAULT_PARAMS, ...params };
    const { dt, tMbr, tau, tRfc, tDly, vTh, v0 } = this.p;
    this.decayV = Math.exp(-dt / tMbr);
    this.decayG = Math.exp(-dt / tau);
    this.gToV = (tau / (tau - tMbr)) * (this.decayG - this.decayV);
    // k-step exact propagators: u(k) = u*A[k] + g*C[k], g(k) = g*B[k]
    this.A = new Float64Array(TABLE);
    this.B = new Float64Array(TABLE);
    this.C = new Float64Array(TABLE);
    for (let k = 0; k < TABLE; k++) {
      this.A[k] = Math.exp((-k * dt) / tMbr);
      this.B[k] = Math.exp((-k * dt) / tau);
      this.C[k] = (tau / (tau - tMbr)) * (this.B[k] - this.A[k]);
    }
    // max over t of C(t): the largest voltage a unit of synaptic current can still produce
    let cmax = 0;
    for (let k = 0; k < TABLE; k++) cmax = Math.max(cmax, this.C[k]);
    this.cMax = cmax * 1.0001;
    this.theta = vTh - v0; // mV above rest
    this.lazy = this.p.lazy;
    this.rfcSteps = Math.round(tRfc / dt);
    this.D = Math.round(tDly / dt);
    this.kick = this.p.wSyn * this.p.fPoi;
    this.rand = xorshift128(seed);

    const N = this.N;
    this.u = new Float32Array(N);
    this.g = new Float32Array(N);
    this.upd = new Int32Array(N);
    this.lastSpike = new Int32Array(N).fill(-1e9);
    this.rfc = new Uint8Array(N).fill(this.rfcSteps);
    this.silenced = new Uint8Array(N);
    this.stimRate = new Float32Array(N);

    this.active = new Int32Array(N);
    this.inActive = new Uint8Array(N);

    for (let k = 0; k < this.D; k++) this.ring.push({ n: 0, idx: new Int32Array(1024) });
    this.fired = new Int32Array(1024);

    this.spikeCount = new Uint32Array(N);
  }

  /** ms */
  get time(): number {
    return this.step_ * this.p.dt;
  }

  /** Membrane potential in mV (advances a cold neuron lazily; read-only helper). */
  voltage(i: number): number {
    if (this.inActive[i]) return this.p.v0 + this.u[i];
    const k = Math.min(this.step_ - 1 - this.upd[i], TABLE - 1);
    return this.p.v0 + (k <= 0 ? this.u[i] : this.u[i] * this.A[k] + this.g[i] * this.C[k]);
  }

  // ---- manipulation -----------------------------------------------------
  /** Poisson drive (optogenetic-style activation). rate in Hz, 0 removes. */
  setStim(indices: Iterable<number>, rateHz: number): void {
    const m = new Map<number, number>(this.stimList.map((i) => [i, this.stimRate[i]]));
    for (const i of indices) {
      if (rateHz > 0) m.set(i, rateHz);
      else m.delete(i);
    }
    this.setDrive(m);
  }

  /** Replace the whole drive at once: Map(index -> Hz). O(changed neurons). */
  setDrive(map: Map<number, number>): void {
    for (const i of this.stimList) {
      this.stimRate[i] = 0;
      this.rfc[i] = this.rfcSteps;
    }
    const list: number[] = [];
    for (const [i, hz] of map) {
      if (!(hz > 0)) continue;
      this.stimRate[i] = hz;
      this.rfc[i] = 0; // as in the paper: no refractoriness for driven neurons
      list.push(i);
      this._heat(i, this.step_ - 1);
    }
    this.stimList = list;
  }

  clearStim(): void {
    this.setDrive(new Map());
  }

  /** Silencing = all outgoing synapses of these neurons set to 0 (as in the paper). */
  setSilenced(indices: Iterable<number>, on = true): void {
    for (const i of indices) this.silenced[i] = on ? 1 : 0;
  }

  clearSilenced(): void {
    this.silenced.fill(0);
  }

  resetState(): void {
    this.u.fill(0);
    this.g.fill(0);
    this.upd.fill(0);
    this.lastSpike.fill(-1e9);
    this.inActive.fill(0);
    this.nActive = 0;
    for (const r of this.ring) r.n = 0;
    this.spikeCount.fill(0);
    this.step_ = 0;
    for (const i of this.stimList) this._heat(i, -1);
  }

  resetCounts(): void {
    this.spikeCount.fill(0);
  }

  /** Bring a cold neuron's state up to step n and put it on the hot list. */
  private _heat(i: number, n: number): void {
    if (this.inActive[i]) return;
    const k = n - this.upd[i];
    if (k > 0) {
      if (k >= TABLE) {
        this.u[i] = 0;
        this.g[i] = 0;
      } else {
        const u = this.u[i];
        const g = this.g[i];
        this.u[i] = u * this.A[k] + g * this.C[k];
        this.g[i] = g * this.B[k];
      }
    }
    this.inActive[i] = 1;
    this.active[this.nActive++] = i;
  }

  // ---- main loop ---------------------------------------------------------
  step(): number {
    const n = this.step_;
    const u = this.u;
    const g = this.g;
    const ls = this.lastSpike;
    const rfc = this.rfc;
    const upd = this.upd;
    const dV = this.decayV;
    const dG = this.decayG;
    const gv = this.gToV;
    const theta = this.theta;
    const cMax = this.cMax;
    const lazy = this.lazy;
    const active = this.active;
    const inActive = this.inActive;
    const stimRate = this.stimRate;
    let fired = this.fired;
    let nf = 0;

    // 1+2. integrate hot neurons and test threshold; demote the ones that cannot fire anymore
    let k = 0;
    while (k < this.nActive) {
      const i = active[k];
      if (n - ls[i] >= rfc[i]) {
        const ui = u[i];
        const gi = g[i];
        const un = ui * dV + gi * gv;
        const gn = gi * dG;
        u[i] = un;
        g[i] = gn;
        if (un > theta) {
          if (nf === fired.length) {
            const f2 = new Int32Array(nf * 2);
            f2.set(fired);
            fired = this.fired = f2;
          }
          fired[nf++] = i;
        } else if (lazy && Math.max(un, 0) + Math.max(gn * cMax, 0) < theta && stimRate[i] === 0) {
          inActive[i] = 0;
          upd[i] = n; // provably sub-threshold: go cold
          active[k] = active[--this.nActive];
          continue;
        }
      }
      k++;
    }

    // 3a. deliver spikes emitted D steps ago
    const slot = this.ring[n % this.D];
    if (slot.n) {
      const { rowptr, col, w } = this.g_;
      const ws = this.p.wSyn;
      const sil = this.silenced;
      const idx = slot.idx;
      const A = this.A;
      const B = this.B;
      const C = this.C;
      for (let s = 0; s < slot.n; s++) {
        const pre = idx[s];
        if (sil[pre]) continue;
        for (let e = rowptr[pre], end = rowptr[pre + 1]; e < end; e++) {
          const post = col[e];
          if (inActive[post]) {
            // Brian2 semantics: `g` is "unless refractory", so input arriving during the
            // refractory period is discarded (conditional write on not_refractory)
            if (n - ls[post] >= rfc[post]) g[post] += w[e] * ws;
            continue;
          }
          // cold: advance exactly to step n, add input, maybe promote
          let uu = u[post];
          let gg = g[post];
          const dk = n - upd[post];
          if (dk > 0) {
            if (dk >= TABLE) {
              uu = 0;
              gg = 0;
            } else {
              uu = uu * A[dk] + gg * C[dk];
              gg *= B[dk];
            }
          }
          gg += w[e] * ws;
          u[post] = uu;
          g[post] = gg;
          upd[post] = n;
          if (!lazy || Math.max(uu, 0) + Math.max(gg * cMax, 0) >= theta) {
            inActive[post] = 1;
            active[this.nActive++] = post;
          }
        }
      }
    }
    // 3b. Poisson drive (driven neurons are always hot)
    const sl = this.stimList;
    const pDt = this.p.dt / 1000;
    const rnd = this.rand;
    const kick = this.kick;
    for (let s = 0; s < sl.length; s++) {
      const i = sl[s];
      if (rnd() < stimRate[i] * pDt) {
        if (!inActive[i]) this._heat(i, n);
        u[i] += kick;
      }
    }

    // 4. reset + schedule
    if (slot.idx.length < nf) slot.idx = new Int32Array(Math.max(nf, slot.idx.length * 2));
    const out = slot.idx;
    const cnt = this.spikeCount;
    const uR = this.p.vReset - this.p.v0;
    for (let s = 0; s < nf; s++) {
      const i = fired[s];
      u[i] = uR;
      g[i] = 0;
      ls[i] = n;
      cnt[i]++;
      out[s] = i;
    }
    slot.n = nf;
    this.nFired = nf;
    if (this.onSpikes && nf) this.onSpikes(out, nf, n);
    this.step_ = n + 1;
    return nf;
  }

  /** Advance by `ms` milliseconds; returns number of spikes. */
  run(ms: number): number {
    const steps = Math.round(ms / this.p.dt);
    let total = 0;
    for (let s = 0; s < steps; s++) total += this.step();
    return total;
  }
}
