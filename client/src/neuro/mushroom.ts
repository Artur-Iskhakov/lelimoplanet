// 🪰 Neuro Lab — L2 learning centre: the mushroom body as a rate model on the REAL FlyWire wiring.
// glomerulus → PN → KC → MBON ← DAN, APL k-winners-take-all sparsening, DA-gated depression at KC→MBON.
// Pure TypeScript: no DOM, typed arrays allocated once, runs in a Web Worker and in Node.
// See docs/NEURO_LAB_SPEC.md §5. Everything except the wiring itself is a MODEL.
//
// Sources: Olsen, Bhandawat & Wilson 2010 (PN divisive normalisation); Lin et al. 2014, Papadopoulou et al. 2011 (APL);
// Handler et al. 2019 (eligibility trace); Hige et al. 2015, Cohn et al. 2015 (DA-gated LTD);
// Aso et al. 2014, Owald & Waddell 2015 (MBON valence balance).

import type { MBData, MBFrame, MBSettings, Reinforce } from './types';

// ------------------------------------------------------------------ tuned constants
/** PN divisive-normalisation strength σ (prototype value; keeps total PN drive roughly intensity-invariant). */
export const PN_SIGMA = 2;
/** PN normalisation divisor: p ← p·(1+σ)/(σ + Σp/PN_NORM_DIV). 20 = typical number of responding PNs of a 4-glomerulus smell. */
export const PN_NORM_DIV = 20;
/** Fraction of all KCs kept active by APL (k-WTA). 5%: measured in real flies (Turner et al. 2008, Lin et al. 2014). */
export const SPARSITY = 0.05;
/**
 * Fraction of all KCs that fire with APL feedback DISRUPTED (APL off). MODEL CHOICE: the exact value is not measured.
 * Lin et al. 2014 (Nat Neurosci 17:559): blocking KC→APL feedback made the KC code LESS sparse and odour codes MORE
 * correlated, and impaired learned discrimination of SIMILAR odours but NOT of dissimilar ones. So APL off is weaker
 * inhibition (a bigger k-winners-take-all), not no inhibition at all: with every driven KC firing (~60% of KCs on the
 * real wiring) even disjoint odours share most of their code, which contradicts the paper. 16% (≈ 3× the APL-on 5%)
 * keeps dissimilar odours (Blue / Orange) apart while similar ones (Blue / Teal) blur together; tuned on the real wiring
 * in tests/neuro/mushroom.test.ts (after reward Blue ×3: APL on V(teal)/V(blue) 0.41, APL off 0.73; Orange 0.08 / 0.25).
 */
export const APL_OFF_SPARSITY = 0.16;
/** KC drive threshold: a KC needs drive x > ε to fire at all (no drive, no spike, even if the k-WTA quota is not full). */
export const KC_EPS = 1e-9;
/** Eligibility-trace time constant, s. Spec value (Handler et al. 2019). */
export const TAU_E = 1.5;
/** Dopamine low-pass time constant, s. Spec value. */
export const TAU_DA = 0.3;
/** Base learning rate η (1/s per unit of trace × dopamine). Tuned so 3 × 1 s pairings give V ≈ 0.9 (squashed): the fly learns in one to a few trials. */
export const ETA = 2.5;
/** tanh scale for the learned valence: V_raw of ~12 (3 strong pairings, measured) maps to 0.76; ~30 (very strong) to 0.99. */
export const VALENCE_SCALE = 12;
/** Output gain of an MBON, same as the prototype (naive MBON rate ≈ 20·fraction of its input synapses active). */
export const MBON_GAIN = 20;
/** Minimum |PPL1|+|PAM| synapses for an MBON to get a valence sign. */
export const MIN_DAN_SYN = 10;
/** Plastic-weight clamp. */
export const M_MIN = 0.05;
export const M_MAX = 1.5;
/** Plasticity skips traces and dopamine below these (speed only). */
const E_FLOOR = 1e-3;
const DA_FLOOR = 1e-3;

export const DEFAULT_MB_SETTINGS: Readonly<MBSettings> = Object.freeze({
  apl: true,
  learnRate: 1,
  /** 2% per minute of sim time: a trained fly keeps most of its memory through a play session */
  forget: 0.02,
});

/** Optogenetic masks for L2 (local indices: mb.kc / mb.mbon / mb.dan). 1 = silenced. null = nobody silenced. */
export interface MBMasks {
  /** silenced Kenyon cells: they do not fire in the code (the other KCs are NOT recruited in their place) */
  kcOff?: Uint8Array | null;
  /** silenced MBONs: output 0 and contribute 0 to the learned valence (memory read-out blocked) */
  mbonOff?: Uint8Array | null;
  /** silenced dopamine neurons: no dopamine from them, not even from the 🍬 / ⚡ buttons */
  danOff?: Uint8Array | null;
}

export interface MBProbe {
  /** squashed learned valence, tanh(raw / VALENCE_SCALE), −1..1 */
  valence: number;
  /** raw learned valence V = Σ v_m (y_m − y0_m) */
  raw: number;
  kcActive: number;
}

export class MushroomBody {
  readonly data: MBData;
  readonly G: number;
  readonly P: number;
  readonly K: number;
  readonly M: number;
  readonly D: number;
  readonly settings: MBSettings;

  /** MBON valence from the wiring: +1 approach … −1 avoid, 0 unclassified (< MIN_DAN_SYN dopamine synapses) */
  readonly mbonValence: Float32Array;
  /** PN activity after normalisation for the current odour (for visualisation) */
  readonly pnAct: Float32Array;
  /** KC eligibility traces 0..1 (for visualisation) */
  readonly eligibility: Float32Array;
  /** Current simulated time inside L2, s */
  time = 0;
  /** k-WTA fraction with APL off (default APL_OFF_SPARSITY; writable for experiments and tuning, then call set({}) ) */
  aplOffSparsity = APL_OFF_SPARSITY;

  // glomerulus → PN (PN-centric CSR)
  private readonly gpPtr: Uint32Array;
  private readonly gpG: Uint16Array;
  private readonly gpW: Float32Array;
  private readonly pnTotInv: Float32Array;
  // PN → KC (KC-centric CSR)
  private readonly pkPtr: Uint32Array;
  private readonly pkP: Uint16Array;
  private readonly pkW: Float32Array;
  // KC → MBON (KC-centric CSR). `Mw` is aligned with these edges.
  private readonly kmPtr: Uint32Array;
  private readonly kmM: Uint16Array;
  private readonly kmW: Float32Array;
  private readonly mTotInv: Float32Array;
  private readonly nEdges: number;
  /** plastic KC→MBON weights, CSR order of mb.json `km` grouped by KC (1 = naive) */
  private Mw: Float32Array;
  // DAN → MBON (DAN-centric CSR); dopamine of a compartment is normalised per cluster to 0..1
  private readonly dmPtr: Uint32Array;
  private readonly dmM: Uint16Array;
  private readonly dmW: Float32Array;
  private readonly danIsPpl: Uint8Array;
  private readonly invMaxPam: number;
  private readonly invMaxPpl: number;
  /** target dopamine per compartment for the current reinforcement / drive / masks (cached) */
  private readonly daTgt: Float64Array;
  private daKeyPam = Number.NaN;
  private daKeyPpl = Number.NaN;
  private daDirty = true;
  // optogenetics
  private kcOff: Uint8Array | null = null;
  private kcOn: Uint8Array | null = null;
  private mbonOff: Uint8Array | null = null;
  private danOff: Uint8Array | null = null;
  private danDrive: Float32Array | null = null;
  private glomDrive: Float32Array | null = null;
  private pnDrive: Float32Array | null = null;
  private readonly odorEff: Float32Array;

  // state
  private readonly x: Float32Array;
  private readonly sel: Float32Array;
  private readonly active: Uint16Array;
  private nActive = 0;
  private readonly lastOdor: Float32Array;
  private haveOdor = false;
  private codeDirty = true;
  private outDirty = true;
  private readonly da: Float64Array;
  private readonly out: Float64Array;
  private readonly out0: Float64Array;
  private readonly actSyn: Float64Array;
  private readonly actSynM: Float64Array;
  private valRaw = 0;
  private forgetAcc = 0;
  // probe scratch (separate from live state so probe() is side-effect free)
  private readonly pActive: Uint16Array;
  private readonly pOut: Float64Array;
  private readonly pOut0: Float64Array;

  constructor(data: MBData, settings: Partial<MBSettings> = {}) {
    this.data = data;
    const G = (this.G = data.glomeruli.length);
    const P = (this.P = data.pn.length);
    const K = (this.K = data.kc.length);
    const M = (this.M = data.mbon.length);
    const D = (this.D = data.dan.length);
    this.settings = { ...DEFAULT_MB_SETTINGS, ...settings };

    // glomerulus → PN, grouped by PN
    const gp = data.gp;
    const gpPtr = new Uint32Array(P + 1);
    for (let i = 0; i < gp.length; i += 3) gpPtr[gp[i + 1] + 1]++;
    for (let p = 0; p < P; p++) gpPtr[p + 1] += gpPtr[p];
    const nGp = gp.length / 3;
    this.gpPtr = gpPtr;
    this.gpG = new Uint16Array(nGp);
    this.gpW = new Float32Array(nGp);
    const fill = new Uint32Array(P);
    const pnTot = new Float64Array(P);
    for (let i = 0; i < gp.length; i += 3) {
      const p = gp[i + 1];
      const e = gpPtr[p] + fill[p]++;
      this.gpG[e] = gp[i];
      this.gpW[e] = gp[i + 2];
      pnTot[p] += gp[i + 2];
    }
    this.pnTotInv = new Float32Array(P);
    for (let p = 0; p < P; p++) this.pnTotInv[p] = pnTot[p] > 0 ? 1 / pnTot[p] : 0;

    // PN → KC grouped by KC
    const pk = data.pk;
    const pkPtr = new Uint32Array(K + 1);
    for (let i = 0; i < pk.length; i += 3) pkPtr[pk[i + 1] + 1]++;
    for (let k = 0; k < K; k++) pkPtr[k + 1] += pkPtr[k];
    this.pkPtr = pkPtr;
    this.pkP = new Uint16Array(pk.length / 3);
    this.pkW = new Float32Array(pk.length / 3);
    const fk = new Uint32Array(K);
    for (let i = 0; i < pk.length; i += 3) {
      const k = pk[i + 1];
      const e = pkPtr[k] + fk[k]++;
      this.pkP[e] = pk[i];
      this.pkW[e] = pk[i + 2];
    }

    // KC → MBON grouped by KC
    const km = data.km;
    const nE = (this.nEdges = km.length / 3);
    const kmPtr = new Uint32Array(K + 1);
    for (let i = 0; i < km.length; i += 3) kmPtr[km[i] + 1]++;
    for (let k = 0; k < K; k++) kmPtr[k + 1] += kmPtr[k];
    this.kmPtr = kmPtr;
    this.kmM = new Uint16Array(nE);
    this.kmW = new Float32Array(nE);
    const fm = new Uint32Array(K);
    const mTot = new Float64Array(M);
    for (let i = 0; i < km.length; i += 3) {
      const k = km[i];
      const e = kmPtr[k] + fm[k]++;
      this.kmM[e] = km[i + 1];
      this.kmW[e] = km[i + 2];
      mTot[km[i + 1]] += km[i + 2];
    }
    this.mTotInv = new Float32Array(M);
    for (let m = 0; m < M; m++) this.mTotInv[m] = mTot[m] > 0 ? 1 / mTot[m] : 0;
    this.Mw = new Float32Array(nE).fill(1);

    // DAN → MBON: valence + per-cluster normalised dopamine input (grouped by DAN, so single DAN types can be driven)
    const dm = data.dm;
    const pamIn = new Float64Array(M);
    const pplIn = new Float64Array(M);
    this.danIsPpl = new Uint8Array(D);
    for (let d = 0; d < D; d++) this.danIsPpl[d] = data.danCluster[d] ? 1 : 0;
    const dmPtr = new Uint32Array(D + 1);
    for (let i = 0; i < dm.length; i += 3) {
      (this.danIsPpl[dm[i]] ? pplIn : pamIn)[dm[i + 1]] += dm[i + 2];
      dmPtr[dm[i] + 1]++;
    }
    for (let d = 0; d < D; d++) dmPtr[d + 1] += dmPtr[d];
    this.dmPtr = dmPtr;
    this.dmM = new Uint16Array(dm.length / 3);
    this.dmW = new Float32Array(dm.length / 3);
    const fd = new Uint32Array(D);
    for (let i = 0; i < dm.length; i += 3) {
      const e = dmPtr[dm[i]] + fd[dm[i]]++;
      this.dmM[e] = dm[i + 1];
      this.dmW[e] = dm[i + 2];
    }
    this.mbonValence = new Float32Array(M);
    let maxPam = 0;
    let maxPpl = 0;
    for (let m = 0; m < M; m++) {
      const tot = pamIn[m] + pplIn[m];
      this.mbonValence[m] = tot < MIN_DAN_SYN ? 0 : (pplIn[m] - pamIn[m]) / tot;
      if (pamIn[m] > maxPam) maxPam = pamIn[m];
      if (pplIn[m] > maxPpl) maxPpl = pplIn[m];
    }
    this.invMaxPam = maxPam > 0 ? 1 / maxPam : 0;
    this.invMaxPpl = maxPpl > 0 ? 1 / maxPpl : 0;
    this.daTgt = new Float64Array(M);
    this.odorEff = new Float32Array(G);

    this.pnActInternal = new Float32Array(P);
    this.pnAct = this.pnActInternal;
    this.eligibility = new Float32Array(K);
    this.x = new Float32Array(K);
    this.sel = new Float32Array(K);
    this.active = new Uint16Array(K);
    this.pActive = new Uint16Array(K);
    this.lastOdor = new Float32Array(G);
    this.da = new Float64Array(M);
    this.out = new Float64Array(M);
    this.out0 = new Float64Array(M);
    this.actSyn = new Float64Array(M);
    this.actSynM = new Float64Array(M);
    this.pOut = new Float64Array(M);
    this.pOut0 = new Float64Array(M);
  }
  private readonly pnActInternal: Float32Array;

  // ------------------------------------------------------------------ public API
  /** Change settings (partial). Switching APL re-computes the KC code at the next step. */
  set(s: Partial<MBSettings>): void {
    this.codeDirty = true; // cheap; also picks up a changed aplOffSparsity
    if (s.apl !== undefined) this.settings.apl = s.apl;
    if (s.learnRate !== undefined) this.settings.learnRate = Math.max(0, s.learnRate);
    if (s.forget !== undefined) this.settings.forget = Math.max(0, s.forget);
  }

  /** Forget everything: all KC→MBON weights back to 1, traces and dopamine to 0. */
  resetMemory(): void {
    this.Mw.fill(1);
    this.eligibility.fill(0);
    this.da.fill(0);
    this.forgetAcc = 0;
    this.outDirty = true;
  }

  /** Copy of the plastic weights (length = number of KC→MBON edges, in the model's internal edge order). For localStorage. */
  snapshotWeights(): Float32Array {
    return this.Mw.slice();
  }

  loadWeights(w: Float32Array | ArrayLike<number>): void {
    if (w.length !== this.nEdges) throw new Error(`weights length ${w.length} != ${this.nEdges}`);
    for (let e = 0; e < this.nEdges; e++) {
      const v = w[e];
      this.Mw[e] = Math.min(M_MAX, Math.max(M_MIN, v));
    }
    this.outDirty = true;
  }

  // ------------------------------------------------------------------ optogenetics (L2 side; see sim.ts)
  /**
   * Per-DAN dopamine drive 0..1 (length D, local DAN index), e.g. optogenetic activation of one PAM type.
   * Each DAN's own activity is max(cluster reinforcement, drive), so activating PAM12 teaches only PAM12's compartments.
   */
  setDanDrive(drive: Float32Array | null): void {
    if (drive && drive.length !== this.D) throw new Error(`danDrive length ${drive.length} != ${this.D}`);
    this.danDrive = drive?.some((v) => v > 0) ? Float32Array.from(drive) : null;
    this.daDirty = true;
  }
  /** Fictive odour: extra glomerulus activation 0..1 (length G), e.g. optogenetic activation of ORN_DM1. Max-combined with the real smell. */
  setGlomDrive(drive: Float32Array | null): void {
    if (drive && drive.length !== this.G) throw new Error(`glomDrive length ${drive.length} != ${this.G}`);
    this.glomDrive = drive?.some((v) => v > 0) ? Float32Array.from(drive) : null;
    this.haveOdor = false;
  }
  /** Projection neurons forced on (length P, 0..1 like a glomerulus-driven PN), e.g. optogenetic activation of DM1_lPN. */
  setPnDrive(drive: Float32Array | null): void {
    if (drive && drive.length !== this.P) throw new Error(`pnDrive length ${drive.length} != ${this.P}`);
    this.pnDrive = drive?.some((v) => v > 0) ? Float32Array.from(drive) : null;
    this.codeDirty = true;
  }
  /** Kenyon cells forced to fire (length K, 1 = on), e.g. optogenetic activation of KCab: they join the KC code. */
  setKcForced(on: Uint8Array | null): void {
    if (on && on.length !== this.K) throw new Error(`kcForced length ${on.length} != ${this.K}`);
    this.kcOn = on?.some((v) => v) ? Uint8Array.from(on) : null;
    this.codeDirty = true;
  }
  /** Silence KCs / MBONs / DANs (fields left undefined keep their current mask). */
  setMasks(m: MBMasks): void {
    const chk = (a: Uint8Array | null | undefined, n: number, what: string): Uint8Array | null => {
      if (!a) return null;
      if (a.length !== n) throw new Error(`${what} mask length ${a.length} != ${n}`);
      return a.some((v) => v) ? Uint8Array.from(a) : null;
    };
    if (m.kcOff !== undefined) this.kcOff = chk(m.kcOff, this.K, 'kc');
    if (m.mbonOff !== undefined) this.mbonOff = chk(m.mbonOff, this.M, 'mbon');
    if (m.danOff !== undefined) this.danOff = chk(m.danOff, this.D, 'dan');
    this.codeDirty = true;
    this.daDirty = true;
  }
  /** Remove every optogenetic manipulation from L2. */
  clearOpto(): void {
    this.setDanDrive(null);
    this.setGlomDrive(null);
    this.setPnDrive(null);
    this.setKcForced(null);
    this.setMasks({ kcOff: null, mbonOff: null, danOff: null });
  }

  /** Advance the learning centre by dtMs of brain time with the current smell and dopamine. */
  step(dtMs: number, odorIn: Float32Array, reinforce: Reinforce): void {
    const dt = dtMs / 1000;
    this.time += dt;

    // 1. odour (+ fictive odour from ORN optogenetics) → PN → KC code (only when the smell, APL or a mask changed)
    let odor = odorIn;
    const gd = this.glomDrive;
    if (gd) {
      const eff = this.odorEff;
      for (let g = 0; g < this.G; g++) {
        const a = odorIn[g] ?? 0;
        eff[g] = Math.max(a, gd[g]);
      }
      odor = eff;
    }
    if (!this.haveOdor || this.changed(odor)) {
      this.lastOdor.set(odor.length === this.G ? odor : odor.subarray(0, this.G));
      this.haveOdor = true;
      this.codeDirty = true;
    }
    if (this.codeDirty) {
      this.nActive = this.computeCode(this.lastOdor, this.settings.apl, this.active, this.pnActInternal, true);
      this.codeDirty = false;
      this.outDirty = true;
    }

    // 2. eligibility trace: e ← e·exp(−dt/τe) + y·(1 − exp(−dt/τe))
    const dE = Math.exp(-dt / TAU_E);
    const e = this.eligibility;
    const K = this.K;
    for (let k = 0; k < K; k++) e[k] *= dE;
    const act = this.active;
    const gain = 1 - dE;
    for (let i = 0; i < this.nActive; i++) e[act[i]] += gain;

    // 3. dopamine per compartment, low-passed
    const pam = Math.min(1, Math.max(0, reinforce.pam));
    const ppl = Math.min(1, Math.max(0, reinforce.ppl1));
    if (this.daDirty || pam !== this.daKeyPam || ppl !== this.daKeyPpl) this.computeDaTarget(pam, ppl);
    const aDa = 1 - Math.exp(-dt / TAU_DA);
    const da = this.da;
    const daTgt = this.daTgt;
    let maxDa = 0;
    for (let m = 0; m < this.M; m++) {
      const tgt = daTgt[m];
      const v = da[m] + (tgt - da[m]) * aDa;
      da[m] = v;
      if (v > maxDa) maxDa = v;
    }

    // 4. plasticity: DA-gated depression  M ← M − η·lr·e·da·dt·M
    const rate = ETA * this.settings.learnRate * dt;
    if (rate > 0 && maxDa > DA_FLOOR) {
      const { kmPtr, kmM, Mw } = this;
      for (let k = 0; k < K; k++) {
        const ek = e[k];
        if (ek < E_FLOOR) continue;
        const r = rate * ek;
        for (let j = kmPtr[k], end = kmPtr[k + 1]; j < end; j++) {
          const d = da[kmM[j]];
          if (d < DA_FLOOR) continue;
          let f = 1 - r * d;
          if (f < 0) f = 0;
          let v = Mw[j] * f;
          if (v < M_MIN) v = M_MIN;
          Mw[j] = v;
        }
      }
      this.outDirty = true;
    }

    // 5. forgetting: M ← M + forget·(1−M)·dt/60, applied in batches of ≥ 0.5 s (exact exponential form)
    if (this.settings.forget > 0) {
      this.forgetAcc += dt;
      if (this.forgetAcc >= 0.5) {
        const f = 1 - Math.exp((-this.settings.forget * this.forgetAcc) / 60);
        const Mw = this.Mw;
        for (let j = 0; j < this.nEdges; j++) {
          const v = Mw[j];
          if (v < 1) Mw[j] = v + (1 - v) * f;
        }
        this.forgetAcc = 0;
        this.outDirty = true;
      }
    }

    // 6. MBON output and learned valence
    if (this.outDirty) {
      this.mbonOutput(this.active, this.nActive, this.out, this.out0, this.actSyn, this.actSynM);
      this.valRaw = this.valenceOf(this.out, this.out0, this.nActive);
      this.outDirty = false;
    }
  }

  /** Snapshot for the main thread. Allocates fresh typed arrays (they are transferred, not shared). */
  frame(): MBFrame {
    const M = this.M;
    const mbon = new Float32Array(M);
    const da = new Float32Array(M);
    const wMean = new Float32Array(M);
    const wActive = new Float32Array(M);
    const sum = new Float64Array(M);
    for (let k = 0; k < this.K; k++) {
      for (let j = this.kmPtr[k], end = this.kmPtr[k + 1]; j < end; j++) sum[this.kmM[j]] += this.kmW[j] * this.Mw[j];
    }
    for (let m = 0; m < M; m++) {
      mbon[m] = this.out[m];
      da[m] = this.da[m];
      wMean[m] = sum[m] * this.mTotInv[m] || 1;
      wActive[m] = this.actSyn[m] > 0 ? this.actSynM[m] / this.actSyn[m] : 1;
    }
    return {
      kcActive: this.active.slice(0, this.nActive),
      mbon,
      da,
      wMean,
      valence: Math.tanh(this.valRaw / VALENCE_SCALE),
      sparseness: this.nActive / this.K,
      valenceRaw: this.valRaw,
      wActive,
    };
  }

  /**
   * Learned valence of a test odour without touching traces, dopamine or weights.
   * Silencing masks apply (they are the state of the fly's circuit); forced activity (KC / ORN optogenetics) does not
   * (it is a stimulus, like a smell).
   */
  probe(odor: Float32Array): MBProbe {
    const n = this.computeCode(odor, this.settings.apl, this.pActive, null, false);
    this.mbonOutput(this.pActive, n, this.pOut, this.pOut0, null, null);
    const raw = this.valenceOf(this.pOut, this.pOut0, n);
    return { valence: Math.tanh(raw / VALENCE_SCALE), raw, kcActive: n };
  }

  /** The KC code (local KC indices) a given odour would produce right now. Side-effect free. */
  kcCode(odor: Float32Array): Uint16Array {
    const n = this.computeCode(odor, this.settings.apl, this.pActive, null, false);
    return this.pActive.slice(0, n);
  }

  // ------------------------------------------------------------------ internals
  private changed(odor: Float32Array): boolean {
    const a = this.lastOdor;
    const n = this.G;
    for (let g = 0; g < n; g++) if (a[g] !== odor[g]) return true;
    return false;
  }

  /** target dopamine per compartment: Σ_d D_dm·r_d / max over the cluster, r_d = max(cluster reinforce, drive_d), 0 if silenced */
  private computeDaTarget(pam: number, ppl: number): void {
    const { D, dmPtr, dmM, dmW, danIsPpl, danDrive, danOff } = this;
    const tgt = this.daTgt;
    tgt.fill(0);
    for (let d = 0; d < D; d++) {
      if (danOff?.[d]) continue;
      let r = danIsPpl[d] ? ppl : pam;
      if (danDrive && danDrive[d] > r) r = danDrive[d];
      if (!(r > 0)) continue;
      const f = r * (danIsPpl[d] ? this.invMaxPpl : this.invMaxPam);
      for (let e = dmPtr[d], end = dmPtr[d + 1]; e < end; e++) tgt[dmM[e]] += dmW[e] * f;
    }
    for (let m = 0; m < this.M; m++) if (tgt[m] > 1) tgt[m] = 1;
    this.daKeyPam = pam;
    this.daKeyPpl = ppl;
    this.daDirty = false;
  }

  /**
   * odour → PN (divisive normalisation) → KC drive → active set. Returns the number of active KCs; writes their indices to `outIdx`.
   * APL on: k-WTA with SPARSITY; APL off: k-WTA with the weaker aplOffSparsity (Lin et al. 2014). Silenced KCs are removed
   * after the competition (nobody replaces them); with `live`, forced KCs (optogenetics) join the code.
   */
  private computeCode(odor: Float32Array, apl: boolean, outIdx: Uint16Array, pnOut: Float32Array | null, live: boolean): number {
    const { P, K, gpPtr, gpG, gpW, pnTotInv, pkPtr, pkP, pkW, x, sel } = this;
    const off = this.kcOff;
    const on = live ? this.kcOn : null;
    const pd = live ? this.pnDrive : null;
    const p = pnOut ?? this.pnScratch();
    let s = 0;
    for (let j = 0; j < P; j++) {
      let acc = 0;
      for (let e = gpPtr[j], end = gpPtr[j + 1]; e < end; e++) {
        const a = odor[gpG[e]];
        if (a > 0) acc += a * gpW[e];
      }
      let v = acc * pnTotInv[j];
      if (pd && pd[j] > v) v = pd[j]; // optogenetically driven PN (before normalisation, like a smell)
      p[j] = v;
      s += v;
    }
    if (s <= 0) {
      if (!on) return 0;
      let n = 0;
      for (let k = 0; k < K; k++) if (on[k] && !off?.[k]) outIdx[n++] = k;
      return n;
    }
    const norm = (1 + PN_SIGMA) / (PN_SIGMA + s / PN_NORM_DIV);
    for (let j = 0; j < P; j++) p[j] *= norm;

    let nz = 0;
    for (let k = 0; k < K; k++) {
      let acc = 0;
      for (let e = pkPtr[k], end = pkPtr[k + 1]; e < end; e++) acc += p[pkP[e]] * pkW[e];
      x[k] = acc;
      if (acc > 0) sel[nz++] = acc;
    }
    const kWin = Math.floor(K * (apl ? SPARSITY : this.aplOffSparsity));
    // (k+1)-th largest drive; winners are strictly above it. Fewer driven KCs than the quota: all driven KCs fire.
    let th = nz > kWin ? kthLargest(sel, nz, kWin) : 0;
    if (th < KC_EPS) th = KC_EPS;
    let n = 0;
    if (!on && !off) {
      for (let k = 0; k < K; k++) if (x[k] > th) outIdx[n++] = k;
    } else {
      for (let k = 0; k < K; k++) if ((x[k] > th || on?.[k]) && !off?.[k]) outIdx[n++] = k;
    }
    return n;
  }

  private pnScratchBuf: Float32Array | null = null;
  private pnScratch(): Float32Array {
    return this.pnScratchBuf ?? (this.pnScratchBuf = new Float32Array(this.P));
  }

  /** MBON output with the plastic weights (out) and with naive weights (out0), for the given KC set. */
  private mbonOutput(
    act: Uint16Array,
    n: number,
    out: Float64Array,
    out0: Float64Array,
    actSyn: Float64Array | null,
    actSynM: Float64Array | null,
  ): void {
    out.fill(0);
    out0.fill(0);
    if (actSyn && actSynM) {
      actSyn.fill(0);
      actSynM.fill(0);
    }
    const { kmPtr, kmM, kmW, Mw } = this;
    for (let i = 0; i < n; i++) {
      const k = act[i];
      for (let j = kmPtr[k], end = kmPtr[k + 1]; j < end; j++) {
        const m = kmM[j];
        const w = kmW[j];
        out[m] += w * Mw[j];
        out0[m] += w;
        if (actSyn && actSynM) {
          actSyn[m] += w;
          actSynM[m] += w * Mw[j];
        }
      }
    }
    const mOff = this.mbonOff;
    for (let m = 0; m < this.M; m++) {
      const f = mOff?.[m] ? 0 : MBON_GAIN * this.mTotInv[m]; // a silenced MBON outputs nothing and carries no valence
      out[m] *= f;
      out0[m] *= f;
    }
  }

  /**
   * V = Σ v_m (y_m − y0_m), read out with a gain that is normalised to the sparse (APL-on) KC count: when more KCs
   * fire than the APL quota (APL off, KC optogenetics) the read-out is scaled by nRef / nActive. MODEL (MBON gain
   * control / saturation): without it a dense code only makes every number bigger and tanh squashes all smells to ≈ 1,
   * which hides the real effect of APL — more OVERLAP between odour codes (Lin et al. 2014). With APL on nothing changes.
   */
  private valenceOf(out: Float64Array, out0: Float64Array, nActive: number): number {
    let v = 0;
    const val = this.mbonValence;
    for (let m = 0; m < this.M; m++) v += val[m] * (out[m] - out0[m]);
    const nRef = Math.floor(this.K * SPARSITY);
    return nActive > nRef ? (v * nRef) / nActive : v;
  }
}

/** (k+1)-th largest value (0-based k) of a[0..n), destroying the order of a. Quickselect, O(n) average. */
function kthLargest(a: Float32Array, n: number, k: number): number {
  const t = n - 1 - k; // index in ascending order
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    let pivot = a[mid];
    const l = a[lo];
    const h = a[hi];
    // median of three
    if ((l <= pivot && pivot <= h) || (h <= pivot && pivot <= l)) {
      // pivot already the median
    } else if ((pivot <= l && l <= h) || (h <= l && l <= pivot)) pivot = l;
    else pivot = h;
    let i = lo;
    let j = hi;
    while (i <= j) {
      while (a[i] < pivot) i++;
      while (a[j] > pivot) j--;
      if (i <= j) {
        const tmp = a[i];
        a[i] = a[j];
        a[j] = tmp;
        i++;
        j--;
      }
    }
    if (t <= j) hi = j;
    else if (t >= i) lo = i;
    else return a[t];
  }
  return a[t];
}
