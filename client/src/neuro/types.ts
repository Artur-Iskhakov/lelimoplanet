// 🪰 Neuro Lab — shared types between the page (main thread) and the brain worker.
// The contract every Neuro Lab module codes against. See docs/NEURO_LAB_SPEC.md.

/** Sensory channels of the whole-brain spiking model (layer 1, Shiu et al. 2024 / FLY67). Values in Hz (Poisson drive). */
export interface SpikingSense {
  sugar: number; bitter: number; water: number;
  /** Johnston's organ (antenna touched / air puff), left and right */
  joL: number; joR: number;
  /** looming detectors LC4 + LPLC2 (a shadow growing), left and right eye */
  loomL: number; loomR: number;
  /** P9 / DNp09 walking drive, left and right (the "keep walking" command) */
  walkL: number; walkR: number;
  /** DNa02 steering drive from the navigation layer, left and right */
  steerL: number; steerR: number;
}

export type MotorKey = 'mn9' | 'gf' | 'groom' | 'walkL' | 'walkR' | 'turnL' | 'turnR' | 'back';
export const MOTOR_KEYS: MotorKey[] = ['mn9', 'gf', 'groom', 'walkL', 'walkR', 'turnL', 'turnR', 'back'];

/** Reinforcement = dopamine neuron drive, 0..1 (1 = strong). PAM = reward cluster, PPL1 = punishment cluster. */
export interface Reinforce { pam: number; ppl1: number }

/** Optogenetics: activate (hz > 0) or silence a set of neurons by cell type. */
export interface OptoRule { id: string; types: string[]; side?: 'left' | 'right'; mode: 'on' | 'off'; hz?: number }
/** (added by SIM) where an optogenetic activation goes: whole-brain spiking L1, learning centre L2 only, or not simulated. See sim.ts optoPolicy(). */
export type OptoPolicy = 'l1' | 'l2' | 'blocked';
/** (added by SIM) what the worker did with one cell type of an opto rule ('off' = silenced) */
export interface OptoApplied { id: string; type: string; mode: 'on' | 'off'; policy: OptoPolicy | 'off'; nCells: number }

export interface MBSettings {
  /** APL giant inhibitory neuron on (sparse KC code ~5%) or off (dense, odours blur) */
  apl: boolean;
  /** learning rate multiplier, 0 = no learning, 1 = default (a few pairings), 3 = very fast */
  learnRate: number;
  /** forgetting: fraction of the way back to naive per minute of sim time (0 = never forget) */
  forget: number;
}

// ------------------------------------------------------------- main → worker
export type ToWorker =
  | { t: 'init'; base: string }
  /** sensory state for the next slice of brain time. odor = glomerular activation 0..1 (length = glomeruli.length), mean of both antennae */
  | { t: 'sense'; s: SpikingSense; odor: Float32Array; reinforce: Reinforce }
  | { t: 'opto'; rules: OptoRule[] }
  | { t: 'mb'; settings: Partial<MBSettings> }
  /** forget everything learned (all KC→MBON weights back to 1) */
  | { t: 'resetMemory' }
  | { t: 'control'; running?: boolean; speed?: number }
  /** valence of a test odour without touching the fly (for the "memory test" card and the learning curve) */
  | { t: 'probe'; id: number; odor: Float32Array }
  /** ask for a copy of the learned KC→MBON weights (answered with 'weights') — to save a trained fly */
  | { t: 'snapshot'; id: number }
  /** load learned weights saved earlier (length must match, else an 'error' frame-less message is ignored) */
  | { t: 'loadWeights'; w: Float32Array };

// ------------------------------------------------------------- worker → main
export interface MBFrame {
  /** active Kenyon cells right now (LOCAL KC indices into mb.kc) */
  kcActive: Uint16Array;
  /** MBON output, 0..~1.5, per MBON (local index into mb.mbon) */
  mbon: Float32Array;
  /** dopamine level per MBON compartment, 0..1 */
  da: Float32Array;
  /** mean plastic weight of KC→MBON synapses per MBON (1 = naive, <1 = depressed by learning) */
  wMean: Float32Array;
  /** learned valence of the current smell: >0 approach, <0 avoid (≈0 for a naive fly) */
  valence: number;
  /** fraction of KCs active (sparseness), 0..1 */
  sparseness: number;
  /** (optional, added by SIM, backwards compatible) raw learned valence before tanh squashing */
  valenceRaw?: number;
  /** (optional, added by SIM) per MBON: mean plastic weight over the synapses of the KCs that are active NOW (1 = naive, fades with learning) */
  wActive?: Float32Array;
}

export type FromWorker =
  | { t: 'progress'; phase: 'download' | 'decode'; loaded?: number; total?: number }
  | { t: 'ready'; N: number; E: number; decodeMs: number }
  | { t: 'error'; message: string }
  /** ~30 Hz. spikes = GLOBAL neuron indices that fired since the last frame (may repeat). */
  | { t: 'frame'; simTime: number; dtSim: number; speed: number; spikes: Uint32Array; motor: Record<MotorKey, number>; mb: MBFrame; dropped: number; active: number }
  | { t: 'probe'; id: number; valence: number; kcActive: number }
  | { t: 'weights'; id: number; w: Float32Array }
  /** (added by SIM) answer to every 'opto' message: per rule and cell type, where it went (blocked ones did nothing) */
  | { t: 'optoApplied'; applied: OptoApplied[] }
  /**
   * (added by SIM) opto rules are set and the brain has run slower than 0.6× the requested speed for 2 s.
   * speed = measured brain-ms per wall-ms; since = brain time (ms) when the slowdown began. Sent once per episode
   * (again only after the speed recovered or the opto rules changed). The page should revert the rules and explain.
   */
  | { t: 'overload'; speed: number; since: number };

/** Static data of the mushroom body (client/public/neuro/mb.json, built by tools/neuro/build_mb.mjs). */
export interface MBData {
  format: string; source: string;
  glomeruli: string[];
  pn: number[]; kc: number[]; mbon: number[]; dan: number[]; apl: number[];
  kcType: { names: string[]; idx: number[] }; mbonType: { names: string[]; idx: number[] }; danType: { names: string[]; idx: number[] };
  /** 0 = PAM (reward), 1 = PPL1 (punishment), per DAN */
  danCluster: number[];
  side: { pn: number[]; kc: number[]; mbon: number[]; dan: number[] };
  /** flat triplets (from, to, synapses): glomerulus→PN, PN→KC, KC→MBON, DAN→MBON (local indices) */
  gp: number[]; pk: number[]; km: number[]; dm: number[];
  kcToApl: number[]; aplToKc: number[];
}
