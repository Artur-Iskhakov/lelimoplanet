// 🪰 Neuro Lab: the odour library. Pure data + one function, no DOM.
// A smell = a pattern over the 53 glomeruli of the antennal lobe (the real fly has about 50, one per receptor type).
// The glomerulus PROFILES are a MODEL (approximate, from the odour-response literature); the glomerulus NAMES are real.
// The INNATE valence is a MODEL too: it stands for the hard-wired lateral horn, which is not simulated.

export type OdorId = 'vinegar' | 'geosmin' | 'co2' | 'blue' | 'orange' | 'banana' | 'teal';

export interface Odor {
  id: OdorId;
  name: { en: string; ru: string };
  emoji: string;
  /** colour of the plume / UI, '#rrggbb' */
  color: string;
  /** glomerulus name → activation 0..1 at unit concentration */
  profile: Record<string, number>;
  /** MODEL: innate (lateral horn) valence, -1 aversion .. +1 attraction. 0 = neutral, the fly has to LEARN it. */
  innate: number;
  /** a made-up training odour (not a real chemical): the UI must say so */
  madeUp: boolean;
  /** where the profile / valence come from */
  source: string;
}

export const ODORS: readonly Odor[] = [
  {
    id: 'vinegar', name: { en: 'Vinegar', ru: 'Уксус' }, emoji: '🍎', color: '#ff9f43',
    profile: { DM1: 1, VA2: 0.8, DM2: 0.5, DM4: 0.5, VM2: 0.3, DP1m: 0.3 }, innate: 0.3, madeUp: false,
    source: 'Semmelhack & Wang 2009, Nature 459:218 (low-dose vinegar activates six glomeruli, attraction carried by DM1 and VA2; at high dose DM5 switches on and it becomes aversive)',
  },
  {
    id: 'geosmin', name: { en: 'Mould (geosmin)', ru: 'Плесень (геосмин)' }, emoji: '🍄', color: '#6ab04c',
    profile: { DA2: 1 }, innate: -0.8, madeUp: false,
    source: 'Stensmyr et al. 2012 (geosmin activates DA2 and repels flies)',
  },
  {
    id: 'co2', name: { en: 'Carbon dioxide', ru: 'Углекислый газ' }, emoji: '💨', color: '#b2bec3',
    profile: { V: 1 }, innate: -0.6, madeUp: false,
    source: 'Suh et al. 2004 (CO2 activates the V glomerulus, flies avoid it)',
  },
  {
    id: 'blue', name: { en: 'Blue scent', ru: 'Синий запах' }, emoji: '🔵', color: '#3b82f6',
    profile: { DL5: 1, VA5: 0.8, DC2: 0.6, VC3: 0.5 }, innate: 0, madeUp: true,
    source: 'Made-up training odour: four glomeruli picked so that it does not overlap with Orange',
  },
  {
    id: 'orange', name: { en: 'Orange scent', ru: 'Оранжевый запах' }, emoji: '🟠', color: '#f97316',
    profile: { DM6: 1, VA6: 0.8, DL1: 0.6, VC1: 0.5 }, innate: 0, madeUp: true,
    source: 'Made-up training odour: four glomeruli picked so that it does not overlap with Blue',
  },
  {
    id: 'banana', name: { en: 'Banana', ru: 'Банан' }, emoji: '🍌', color: '#facc15',
    profile: { DM2: 0.9, DM3: 0.7, VA2: 0.5, DM1: 0.3 }, innate: 0.2, madeUp: false,
    source: 'Fruity esters, approximate profile (several ester-sensitive glomeruli)',
  },
  {
    id: 'teal', name: { en: 'Teal scent', ru: 'Бирюзовый запах' }, emoji: '🩵', color: '#2dd4bf',
    profile: { DL5: 0.8, VA5: 0.6, DL2d: 1, DA3: 0.5 }, innate: 0, madeUp: true,
    source: 'Made-up training odour SIMILAR to Blue: shares two of its glomeruli (DL5, VA5) and has two of its own (DL2d, DA3). The APL experiment: with APL on the fly tells Teal from Blue, with APL off it mixes them up (Lin et al. 2014, Nat Neurosci 17:559)',
  },
];

export const ODOR_IDS: readonly OdorId[] = ODORS.map(o => o.id);
const BY_ID = new Map<string, Odor>(ODORS.map(o => [o.id, o]));
export const odorById = (id: string): Odor | undefined => BY_ID.get(id);
export const isOdorId = (id: unknown): id is OdorId => typeof id === 'string' && BY_ID.has(id);

/** MODEL: half-saturation of the receptor response. a = r / (r + K). With r = 1 → 0.67, r = 0.1 → 0.17, r = 4 → 0.89. */
export const ODOR_HALF_SAT = 0.5;

/** MODEL: vinegar above this concentration recruits DM5 and turns less attractive (Semmelhack & Wang 2009). */
export const VINEGAR_HIGH = 0.7;
/** MODEL: innate valence at the maximum vinegar concentration (c = 1); it falls linearly from +0.3 at VINEGAR_HIGH. */
export const VINEGAR_MAX_INNATE = -0.2;

/**
 * MODEL: innate (lateral-horn) valence of an odour at concentration c. Only vinegar depends on c:
 * +0.3 up to 0.7, then falling linearly to -0.2 at c = 1 (the DM5 switch, Semmelhack & Wang 2009).
 */
export function innateValence(id: string, c = 0): number {
  const o = BY_ID.get(id);
  if (!o) return 0;
  if (id !== 'vinegar') return o.innate;
  const t = Math.min(1, Math.max(0, (c - VINEGAR_HIGH) / (1 - VINEGAR_HIGH)));
  return o.innate + (VINEGAR_MAX_INNATE - o.innate) * t;
}

/**
 * Encodes odour mixtures into glomerular vectors for one fixed glomerulus order, without allocating:
 * the glomerulus index of every odour profile is looked up once (world.sense() calls this 3× per frame).
 */
export class OdorEncoder {
  readonly glomeruli: readonly string[];
  private readonly prof = new Map<string, { g: Int32Array; w: Float32Array }>();
  private readonly dm5: number;
  private readonly raw: Float32Array;
  constructor(glomeruli: readonly string[]) {
    this.glomeruli = glomeruli;
    const idx = new Map<string, number>();
    glomeruli.forEach((g, i) => idx.set(g, i));
    for (const o of ODORS) {
      const g: number[] = [];
      const w: number[] = [];
      for (const name in o.profile) {
        const i = idx.get(name);
        if (i !== undefined) { g.push(i); w.push(o.profile[name]); }
      }
      this.prof.set(o.id, { g: Int32Array.from(g), w: Float32Array.from(w) });
    }
    this.dm5 = idx.get('DM5') ?? -1;
    this.raw = new Float32Array(glomeruli.length);
  }
  /** Write the glomerular activation of `mix` into `out` (length = glomeruli.length) and return it. */
  encode(mix: Partial<Record<string, number>>, out: Float32Array = new Float32Array(this.glomeruli.length)): Float32Array {
    const raw = this.raw;
    raw.fill(0);
    for (const id in mix) {
      const c = mix[id];
      if (!c || !(c > 0) || !Number.isFinite(c)) continue;
      const p = this.prof.get(id);
      if (!p) continue;
      for (let j = 0; j < p.g.length; j++) raw[p.g[j]] += c * p.w[j];
      // MODEL: DM5 is recruited in proportion to the excess above 0.7 (full at c = 1)
      if (id === 'vinegar' && c > VINEGAR_HIGH && this.dm5 >= 0) raw[this.dm5] += (c - VINEGAR_HIGH) / (1 - VINEGAR_HIGH);
    }
    for (let i = 0; i < raw.length; i++) out[i] = raw[i] / (raw[i] + ODOR_HALF_SAT);
    return out;
  }
}
const ENCODERS = new WeakMap<readonly string[], OdorEncoder>();
/** Cached encoder for a glomerulus list (cached per array object). */
export function odorEncoder(glomeruli: readonly string[]): OdorEncoder {
  let e = ENCODERS.get(glomeruli);
  if (!e) ENCODERS.set(glomeruli, (e = new OdorEncoder(glomeruli)));
  return e;
}

/**
 * Glomerular activation (0..1) for a mixture of odours.
 * Concentrations add inside a glomerulus (r_g = Σ c_o · profile_o[g]) and the result saturates, a = r / (r + 0.5),
 * so two weak smells add up and a strong one cannot go above 1. Allocates the result (use OdorEncoder in hot loops).
 * @param glomeruli names of the glomeruli in order (MBData.glomeruli)
 * @param mix odour id → concentration (≥ 0, 1 = right at a source)
 */
export function odorVector(glomeruli: readonly string[], mix: Partial<Record<string, number>>): Float32Array {
  return odorEncoder(glomeruli).encode(mix);
}
