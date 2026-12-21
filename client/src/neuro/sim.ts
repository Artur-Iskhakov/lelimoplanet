// 🪰 Neuro Lab — the simulation core behind the worker: L1 whole-brain LIF (engine.ts) + L2 learning centre (mushroom.ts).
// No DOM, no worker globals: runs in a Web Worker (brain.worker.ts) and in Node (tests, benchmarks).
//
// L1 sees: taste, Johnston's organ, looming, walking drive (P9), steering drive (DNa02), dopamine (PAM / PPL1) and optogenetics.
// L2 sees: the smell (glomerular vector) and reinforcement. Smell never enters L1 (it would saturate the Kenyon cells, see spec §1).

import { Brain, type Graph } from './engine';
import { type ResolvedCircuit, resolveCircuits } from './circuits';
import { MushroomBody } from './mushroom';
import type { NeuronTable } from './neurons';
import {
  MOTOR_KEYS,
  type MBData,
  type MBFrame,
  type MBSettings,
  type MotorKey,
  type OptoApplied,
  type OptoPolicy,
  type OptoRule,
  type Reinforce,
  type SpikingSense,
} from './types';

export type { OptoApplied, OptoPolicy };

/** Poisson rate of a dopamine neuron at reinforce = 1 (Hz). Strong enough to show clear spikes in the 3D brain. */
export const DAN_HZ = 120;
/** Default optogenetic activation rate (Hz). */
export const OPTO_HZ = 150;
/** L2 is stepped every this many ms of brain time. */
export const MB_STEP_MS = 10;
/** Drive the PPL1 (punishment) cluster in the spiking L1 too? Off: it destabilises L1 (see the constructor). */
export const L1_DRIVE_PPL1 = false;

/** Cell types with more cells than this are never driven into L1 by optogenetics (measured: 0.2–0.5× real time). */
export const OPTO_MAX_L1_CELLS = 300;

/**
 * Where an optogenetic ACTIVATION ('on') of a cell type goes. ('off' = silencing is always allowed and cheap.)
 *  - 'l1'      Poisson drive in the whole-brain spiking model (visible spikes). PAM types ALSO give their own dopamine in L2.
 *  - 'l2'      only in the learning centre: KC types (forced KCs join the KC code), ORN_<glomerulus> (a fictive smell: that
 *              glomerulus is switched on), PPL1 types (their own dopamine; PPL1 is never driven into L1, see L1_DRIVE_PPL1).
 *  - 'blocked' not simulated: too many cells (> OPTO_MAX_L1_CELLS), the brain would drop to 0.2–0.5× real time.
 *  Antennal-lobe projection neurons (class ALPN, e.g. DM1_lPN) are 'l2' too: they are the input of the KC layer.
 * Why: measured in Node 2026-11-21 (150 Hz, 1 s, walking): ORN_DM1 0.17×, DM1_lPN (just 2 cells!) 0.23×, DA1_lPN 0.17×,
 * KCab-p 0.42×, Mi1 0.19× real time (the olfactory loop ignites, ~3,500–4,200 neurons active), while PAM01 34×, LC4 2.7×,
 * LPLC2 1.1×, DNa02 49×. `nCells` = cells the rule would drive (after the side filter); `cellClass` = NeuronTable.classOf().
 */
/** Olfactory input to the mushroom body by FlyWire class (ORN = 'olfactory', PN = 'ALPN') or by the uPN type name pattern. */
export function isOlfactoryInput(type: string, cellClass = ''): boolean {
  return cellClass === 'ALPN' || cellClass === 'olfactory' || /_[a-z0-9]*PN$/.test(type) || /^M_.*PN/.test(type);
}
export function optoPolicy(type: string, nCells: number, cellClass = ''): OptoPolicy {
  if (type.startsWith('KC') || type.startsWith('ORN_') || isOlfactoryInput(type, cellClass)) return 'l2';
  if (type.startsWith('PPL1') && !L1_DRIVE_PPL1) return 'l2';
  if (nCells > OPTO_MAX_L1_CELLS) return 'blocked';
  return 'l1';
}
/** Short reason for the UI (i18n key + English text) for an optoPolicy result, or null when nothing needs explaining. */
export function optoPolicyReason(type: string, nCells: number, cellClass = ''): { key: string; en: string } | null {
  const p = optoPolicy(type, nCells, cellClass);
  if (type.startsWith('KC')) return { key: 'opto.why.kc', en: 'Kenyon cells are simulated in the learning centre: forcing them on adds them to the smell code.' };
  if (type.startsWith('ORN_') || cellClass === 'olfactory') return { key: 'opto.why.orn', en: 'In our model, smell cells act only in the learning centre: switching them on is a pretend smell for that glomerulus.' };
  if (isOlfactoryInput(type, cellClass)) return { key: 'opto.why.pn', en: 'In our model, smell projection neurons act only in the learning centre. In the whole-brain spiking model they set off a runaway loop.' };
  if (p === 'l2' && type.startsWith('PPL1')) return { key: 'opto.why.ppl1', en: 'PPL1 works in the learning centre (punishment dopamine); in the spiking brain it would set off a runaway loop.' };
  if (p === 'blocked') return { key: 'opto.why.big', en: `Too many cells (${nCells} > ${OPTO_MAX_L1_CELLS}): the brain would run too slowly.` };
  return null;
}


/** Overload guard defaults: with opto rules set, speed below 0.6× the requested one for 2 s of wall time → overload. */
export const OVERLOAD_RATIO = 0.6;
export const OVERLOAD_MS = 2000;

/**
 * Watches the measured brain speed while optogenetic rules are set (used by brain.worker.ts, testable in Node).
 * update() returns the 'overload' payload once per slow episode; it re-arms when the speed recovers, the rules are
 * cleared, the sim is paused or reset() is called (new rules / new speed).
 */
export class OverloadGuard {
  private slowSince: number | null = null;
  private slowSinceSim = 0;
  private sent = false;
  constructor(readonly ratio = OVERLOAD_RATIO, readonly ms = OVERLOAD_MS) {}
  reset(): void {
    this.slowSince = null;
    this.sent = false;
  }
  /** now = wall ms; measured / requested = brain-ms per wall-ms; simTime = brain ms; active = opto rules set and running */
  update(now: number, measured: number, requested: number, simTime: number, active: boolean): { speed: number; since: number } | null {
    if (!active || measured >= this.ratio * requested) {
      this.reset();
      return null;
    }
    if (this.slowSince === null) {
      this.slowSince = now;
      this.slowSinceSim = simTime;
      return null;
    }
    if (this.sent || now - this.slowSince < this.ms) return null;
    this.sent = true;
    return { speed: measured, since: this.slowSinceSim };
  }
}

export const ZERO_SENSE: SpikingSense = {
  sugar: 0, bitter: 0, water: 0, joL: 0, joR: 0, loomL: 0, loomR: 0, walkL: 0, walkR: 0, steerL: 0, steerR: 0,
};

type Group = 'sugar' | 'bitter' | 'water' | 'joL' | 'joR' | 'loomL' | 'loomR' | 'walkL' | 'walkR' | 'steerL' | 'steerR' | 'pam' | 'ppl1';
const GROUPS: Group[] = ['sugar', 'bitter', 'water', 'joL', 'joR', 'loomL', 'loomR', 'walkL', 'walkR', 'steerL', 'steerR', 'pam', 'ppl1'];

export interface SimFrame {
  simTime: number;
  spikes: Uint32Array;
  /** mean firing rate per neuron of each motor group over the frame window, Hz (silenced neurons excluded, as in FLY67) */
  motor: Record<MotorKey, number>;
  mb: MBFrame;
  active: number;
  dropped: number;
}

export class NeuroSim {
  readonly brain: Brain;
  readonly mb: MushroomBody;
  readonly neurons: NeuronTable;
  readonly circuits: ReturnType<typeof resolveCircuits>;

  private readonly groupIdx: Record<Group, number[]>;
  private readonly groupHz = new Float64Array(GROUPS.length);
  private optoOn: { idx: number[]; hz: number }[] = [];
  private optoOff: number[][] = [];
  private nOptoRules = 0;
  private driveDirty = true;
  /** mushroom-body role of every neuron: 0 none, 1 KC, 2 MBON, 3 DAN, 4 PN; and its local index in mb.kc / mb.mbon / mb.dan / mb.pn */
  private readonly mbKind: Int8Array;
  private readonly mbLocal: Int32Array;
  private readonly glomIndex: Map<string, number>;

  private odor: Float32Array;
  private reinforce: Reinforce = { pam: 0, ppl1: 0 };

  private readonly motorOf: Int8Array;
  private readonly motorCounts = new Float64Array(MOTOR_KEYS.length);
  private spikeBuf = new Uint32Array(1 << 16);
  private nSpk = 0;
  private dropped = 0;
  private nextMb = MB_STEP_MS;
  private lastFrameSim = 0;

  constructor(graph: Graph, neurons: NeuronTable, mbData: MBData, seed = (Math.random() * 2 ** 31) | 0) {
    this.neurons = neurons;
    this.brain = new Brain(graph, {}, seed);
    this.mb = new MushroomBody(mbData);
    this.circuits = resolveCircuits(neurons);
    const { sensors, motors, dopamine } = this.circuits;
    const idx = (c: ResolvedCircuit) => c.idx;
    this.groupIdx = {
      sugar: idx(sensors.sugar), bitter: idx(sensors.bitter), water: idx(sensors.water),
      joL: idx(sensors.joL), joR: idx(sensors.joR), loomL: idx(sensors.loomL), loomR: idx(sensors.loomR),
      walkL: idx(motors.walkL), walkR: idx(motors.walkR), // walking command = DNp09 (P9), left / right
      steerL: idx(motors.turnL), steerR: idx(motors.turnR), // steering command = DNa02, left / right
      pam: idx(dopamine.DAN_PAM),
      // Punishment is NOT driven into L1. Measured 2026-11-21 (FLY67 engine, 5 seeds, 120 Hz, 1 s): driving the PPL1
      // cluster — even only PPL101/102/104/108, with or without walking — often ignites the model's unstable
      // olfactory loop (~550 PNs and ~3,400 KCs fire, 0.2–0.5× real time). PAM at 120 Hz is stable (0 KCs, ~3–4×).
      // L2 (the learning) still uses ALL 16 PPL1 cells via the real DAN→MBON synapses; the page shows PPL1 from mb.da.
      ppl1: L1_DRIVE_PPL1 ? idx(dopamine.DAN_PPL1) : [],
    };
    this.odor = new Float32Array(this.mb.G);
    this.mbKind = new Int8Array(graph.N);
    this.mbLocal = new Int32Array(graph.N).fill(-1);
    const mark = (list: number[], kind: number) => list.forEach((g, i) => { this.mbKind[g] = kind; this.mbLocal[g] = i; });
    mark(mbData.kc, 1);
    mark(mbData.mbon, 2);
    mark(mbData.dan, 3);
    mark(mbData.pn, 4);
    this.glomIndex = new Map(mbData.glomeruli.map((g, i) => [g, i]));

    this.motorOf = new Int8Array(graph.N).fill(-1);
    MOTOR_KEYS.forEach((k, j) => {
      for (const i of motors[k].idx) this.motorOf[i] = j;
    });
    this.brain.onSpikes = (idxs, n) => this.onSpikes(idxs, n);
  }

  get time(): number {
    return this.brain.time;
  }

  // ------------------------------------------------------------------ inputs
  setSense(s: SpikingSense, odor: Float32Array, reinforce: Reinforce): void {
    const hz = this.groupHz;
    const next = [s.sugar, s.bitter, s.water, s.joL, s.joR, s.loomL, s.loomR, s.walkL, s.walkR, s.steerL, s.steerR, reinforce.pam * DAN_HZ, reinforce.ppl1 * DAN_HZ];
    for (let g = 0; g < next.length; g++) {
      const v = Math.max(0, next[g]);
      if (v !== hz[g]) {
        hz[g] = v;
        this.driveDirty = true;
      }
    }
    this.odor = odor;
    this.reinforce = reinforce;
  }

  /**
   * Optogenetics. Each rule is applied per cell type (see optoPolicy):
   *  'on'  → L1 Poisson drive, or the L2 equivalent (KC forced into the code, ORN = fictive smell, PN = that projection
   *          neuron on (KC input), DAN = its own dopamine
   *          in its own compartments, scaled hz / OPTO_HZ), or nothing (blocked, too many cells). PAM types get both L1 and L2.
   *  'off' → silenced in L1, and in L2 for KC (no firing in the code), MBON (output 0, no valence) and DAN types
   *          (no dopamine, not even from the 🍬 / ⚡ buttons).
   * Returns what was applied (also for the UI).
   */
  setOpto(rules: OptoRule[]): OptoApplied[] {
    const on: { idx: number[]; hz: number }[] = [];
    const off: number[][] = [];
    const mb = this.mb;
    const kcOn = new Uint8Array(mb.K);
    const kcOff = new Uint8Array(mb.K);
    const mbonOff = new Uint8Array(mb.M);
    const danOff = new Uint8Array(mb.D);
    const danDrive = new Float32Array(mb.D);
    const glomDrive = new Float32Array(mb.G);
    const pnDrive = new Float32Array(mb.P);
    const applied: OptoApplied[] = [];
    for (const r of rules) {
      for (const type of r.types) {
        const idx = this.neurons.select({ types: [type], side: r.side });
        if (!idx.length) continue;
        if (r.mode === 'off') {
          off.push(idx);
          for (const g of idx) {
            const k = this.mbKind[g];
            const l = this.mbLocal[g];
            if (k === 1) kcOff[l] = 1;
            else if (k === 2) mbonOff[l] = 1;
            else if (k === 3) danOff[l] = 1;
          }
          applied.push({ id: r.id, type, mode: 'off', policy: 'off', nCells: idx.length });
          continue;
        }
        const hz = r.hz ?? OPTO_HZ;
        const level = Math.min(1, Math.max(0, hz / OPTO_HZ));
        const policy = optoPolicy(type, idx.length, this.neurons.classOf(idx[0]));
        applied.push({ id: r.id, type, mode: 'on', policy, nCells: idx.length });
        if (policy === 'blocked') continue;
        if (policy === 'l1') on.push({ idx, hz });
        if (type.startsWith('ORN_')) {
          const g = this.glomIndex.get(type.slice(4));
          if (g !== undefined) glomDrive[g] = Math.max(glomDrive[g], level);
          continue;
        }
        for (const gi of idx) {
          const k = this.mbKind[gi];
          const l = this.mbLocal[gi];
          if (k === 1 && level > 0) kcOn[l] = 1;
          else if (k === 3) danDrive[l] = Math.max(danDrive[l], level); // PAM* (with L1) and PPL1* (L2 only)
          else if (k === 4 && policy === 'l2') pnDrive[l] = Math.max(pnDrive[l], level);
        }
      }
    }
    this.optoOn = on;
    this.optoOff = off;
    this.nOptoRules = rules.length;
    mb.setKcForced(kcOn);
    mb.setMasks({ kcOff, mbonOff, danOff });
    mb.setDanDrive(danDrive);
    mb.setGlomDrive(glomDrive);
    mb.setPnDrive(pnDrive);
    this.driveDirty = true;
    return applied;
  }

  /** Number of optogenetic rules set (on or off). */
  get optoCount(): number {
    return this.nOptoRules;
  }

  setMB(settings: Partial<MBSettings>): void {
    this.mb.set(settings);
  }

  resetMemory(): void {
    this.mb.resetMemory();
  }

  probe(odor: Float32Array): { valence: number; kcActive: number } {
    const p = this.mb.probe(odor);
    return { valence: p.valence, kcActive: p.kcActive };
  }

  private applyDrive(): void {
    const map = new Map<number, number>();
    const put = (idx: number[], hz: number) => {
      if (!(hz > 0)) return;
      for (const i of idx) if ((map.get(i) ?? 0) < hz) map.set(i, hz);
    };
    for (let g = 0; g < GROUPS.length; g++) put(this.groupIdx[GROUPS[g]], this.groupHz[g]);
    for (const o of this.optoOn) put(o.idx, o.hz);
    this.brain.setDrive(map);
    this.brain.clearSilenced();
    for (const idx of this.optoOff) this.brain.setSilenced(idx, true);
    this.driveDirty = false;
  }

  // ------------------------------------------------------------------ run
  /**
   * Step L1 (0.1 ms) until brain time reaches `simTarget` (ms) or the wall clock passes `deadline` (performance.now()).
   * L2 is stepped every MB_STEP_MS of brain time. Returns the number of L1 steps taken.
   */
  run(simTarget: number, deadline: number): number {
    if (this.driveDirty) this.applyDrive();
    const brain = this.brain;
    let steps = 0;
    while (brain.time < simTarget && (steps & 31 || performance.now() < deadline)) {
      brain.step();
      steps++;
      if (brain.time >= this.nextMb) {
        this.mb.step(MB_STEP_MS, this.odor, this.reinforce);
        this.nextMb += MB_STEP_MS;
      }
    }
    return steps;
  }

  /** Deterministic stepping (tests, benchmarks): advance exactly `ms` of brain time with no wall-clock budget. */
  advance(ms: number): void {
    this.run(this.brain.time + ms - 1e-9, Number.POSITIVE_INFINITY);
  }

  private onSpikes(idx: Int32Array, n: number): void {
    const motorOf = this.motorOf;
    const sil = this.brain.silenced;
    for (let s = 0; s < n; s++) {
      const i = idx[s];
      const mo = motorOf[i];
      if (mo >= 0 && !sil[i]) this.motorCounts[mo]++;
      if (this.nSpk < this.spikeBuf.length) this.spikeBuf[this.nSpk++] = i;
      else if (this.spikeBuf.length < 1 << 21) {
        const b = new Uint32Array(this.spikeBuf.length * 2);
        b.set(this.spikeBuf);
        this.spikeBuf = b;
        this.spikeBuf[this.nSpk++] = i;
      } else this.dropped++;
    }
  }

  /** Collect everything since the last call. The returned typed arrays are fresh (safe to transfer). */
  takeFrame(): SimFrame & { dtSim: number } {
    const dtSim = this.brain.time - this.lastFrameSim;
    const sec = Math.max(dtSim, 1e-6) / 1000;
    const motor = {} as Record<MotorKey, number>;
    MOTOR_KEYS.forEach((k, j) => {
      motor[k] = this.motorCounts[j] / Math.max(1, this.circuits.motors[k].idx.length) / sec;
    });
    const f = {
      simTime: this.brain.time,
      dtSim,
      spikes: this.spikeBuf.slice(0, this.nSpk),
      motor,
      mb: this.mb.frame(),
      active: this.brain.nActive,
      dropped: this.dropped,
    };
    this.nSpk = 0;
    this.dropped = 0;
    this.motorCounts.fill(0);
    this.lastFrameSim = this.brain.time;
    return f;
  }

  /** Back to t = 0 with silent neurons; L2 memory is kept (use resetMemory() for that). */
  resetState(): void {
    this.brain.resetState();
    this.nextMb = MB_STEP_MS;
    this.lastFrameSim = 0;
    this.nSpk = 0;
    this.motorCounts.fill(0);
    this.driveDirty = true;
  }
}
