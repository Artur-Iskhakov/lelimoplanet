// 🪰 Neuro Lab → Molly Stars. The Neuro Lab page (its own tab, no server connection) sees an experiment succeed and
// posts it on a BroadcastChannel; the game tab forwards it to the server, which pays stars with caps.
// The rules live here so the server, the game client, the Neuro Lab page and the tests share one source.

import { isFlyStage, type FlyPetView, type FlyStage, type FlyWhy } from './flypet';
import { tmValid, type TmKind } from './telemetry';

export const NEURO_KINDS = ['reflex', 'memory', 'tmaze', 'apl', 'opto', 'wormlaser', 'wormcase', 'wormsmell', 'spacemars'] as const;
export type NeuroKind = (typeof NEURO_KINDS)[number];
export const isNeuroKind = (k: unknown): k is NeuroKind => typeof k === 'string' && (NEURO_KINDS as readonly string[]).includes(k);

/** The BroadcastChannel both tabs open (same origin). */
export const NEURO_CHANNEL = 'leo-neuro';

/** localStorage key of the 🪱 Worm Lab medals (this browser only; removed by "Delete my player"). */
export const WORM_KEY = 'worm.medals';
/** the same for the 🚀 Space Map */
export const SPACE_KEY = 'space.medals';

/** Stars for the first time a player ever achieves a kind (always paid, not counted against the daily cap). */
export const NEURO_FIRST_STARS = 3;
/** Stars for doing it again — only after the 🧠 "How a Fly Learns" research (its perk), up to the daily cap. */
export const NEURO_REPEAT_STARS = 1;
/** Most Molly Stars per day from repeated Neuro Lab experiments. */
export const NEURO_DAILY_CAP = 5;
/** Server spam guards: seconds between any two Neuro Lab messages, and between two of the same kind. */
export const NEURO_MIN_GAP_S = 3;
export const NEURO_SAME_KIND_GAP_S = 45;
/** The tech node whose perk lets repeats pay. */
export const NEURO_NODE = 'neuro';

export const NEURO_LABEL: Record<NeuroKind, { en: string; ru: string }> = {
  reflex: { en: '⚡ Reflex seen: the Giant Fiber escape', ru: '⚡ Рефлекс: побег через гигантское волокно' },
  memory: { en: '🍬 A memory written with dopamine', ru: '🍬 Память записана дофамином' },
  tmaze: { en: '🧭 T-maze: the fly mostly chose as trained', ru: '🧭 Т-лабиринт: мушка чаще выбирала, как её учили' },
  apl: { en: '🧪 APL experiment: brake on AND off', ru: '🧪 Опыт APL: тормоз вкл. и выкл.' },
  opto: { en: '💡 Optogenetics changed the fly', ru: '💡 Оптогенетика изменила муху' },
  wormlaser: { en: '🔦 Three laser experiments on the worm model', ru: '🔦 Три опыта с лазером на модели червя' },
  wormsmell: { en: '👃 Worms had a smell lesson, twice', ru: '👃 Два урока запахов для червей' },
  wormcase: { en: '🔎 Two worm mysteries solved', ru: '🔎 Две загадки червя решены' },
  spacemars: { en: '🚀 The rocket met Mars', ru: '🚀 Ракета встретилась с Марсом' },
};

/** What the server keeps per player (persistent). */
export interface NeuroState {
  /** kinds this player has ever achieved (firsts are paid once) */
  kinds: NeuroKind[];
  /** day key and stars paid today for repeats (the daily cap) */
  day: string;
  stars: number;
  /** all achievements counted (any day) */
  n: number;
}

export type NeuroWhy = 'first' | 'repeat' | 'cap' | 'research';
export interface NeuroAward { stars: number; first: boolean; why: NeuroWhy; left: number }

/** Decide the stars for one achievement and update the state (pure: the server and the tests both call it). */
export function neuroAward(S: NeuroState, kind: NeuroKind, hasNode: boolean, day: string): NeuroAward {
  if (S.day !== day) { S.day = day; S.stars = 0; }
  S.n++;
  const left = () => Math.max(0, NEURO_DAILY_CAP - S.stars);
  if (!S.kinds.includes(kind)) { S.kinds.push(kind); return { stars: NEURO_FIRST_STARS, first: true, why: 'first', left: left() }; }
  if (!hasNode) return { stars: 0, first: false, why: 'research', left: left() };
  const stars = Math.min(NEURO_REPEAT_STARS, left());
  S.stars += stars;
  return { stars, first: false, why: stars > 0 ? 'repeat' : 'cap', left: left() };
}

/** Which lab page a kind comes from (🪱 Worm Lab: docs/specs/worm-lab.md, 🚀 Space Map: docs/specs/space-map.md). */
export const labOf = (kind: NeuroKind) => (kind === 'spacemars' ? '🚀 Space Map' : kind.startsWith('worm') ? '🪱 Worm Lab' : '🪰 Neuro Lab');

/** The line the player sees (game toast + Neuro Lab toast). */
export function neuroText(kind: NeuroKind, a: NeuroAward): string {
  const what = NEURO_LABEL[kind].en, lab = labOf(kind);
  switch (a.why) {
    case 'first': return `${lab} — first time! ${what}. +${a.stars} ⭐ Molly Stars`;
    case 'repeat': return `${lab}: ${what}. +${a.stars} ⭐`;
    case 'cap': return `${lab}: ${what}. You did it! Stars are full for now. Experiments are still fun.`;
    case 'research': return `${lab}: ${what}. Research 🧠 How a Fly Learns in Dr. Molly's Lab to earn ⭐ for repeat experiments.`;
  }
}

// ------------------------------------------------------------- BroadcastChannel messages between the two tabs
const FLY_WHYS: readonly FlyWhy[] = ['order', 'dup', 'early', 'level', 'slow'];
const smallInt = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null);
/** A pet view from another tab (untrusted): known stages only, small integers. */
function parseFlyView(d: unknown): FlyPetView | null {
  if (!d || typeof d !== 'object') return null;
  const v = d as Record<string, unknown>;
  if (!Array.isArray(v.stages) || v.stages.length > 7 || !v.stages.every(isFlyStage)) return null;
  const level = smallInt(v.level, 4), practice = smallInt(v.practice, 1e6), band = smallInt(v.band, 7);
  if (level === null || practice === null || band === null) return null;
  // tint / shell: absent on an older game tab → 0
  const tint = v.tint === undefined ? 0 : smallInt(v.tint, 3), shell = v.shell === undefined ? 0 : smallInt(v.shell, 1);
  if (tint === null || shell === null) return null;
  if (new Set(v.stages).size !== v.stages.length) return null;
  return { stages: [...v.stages] as FlyStage[], released: v.released === true, out: v.out === true, level, practice, band, tint, shell };
}
export type NeuroBus =
  /** Neuro Lab page → game tab: an experiment succeeded */
  | { t: 'neuroAch'; kind: NeuroKind; ts: number }
  /** Neuro Lab page asks "is a game tab there?" */
  | { t: 'neuroPing' }
  /** Neuro Lab page → game tab: telemetry number (the game tab forwards it as `tm`) */
  | { t: 'neuroTm'; k: TmKind; v: number }
  /** game tab answers; ready = logged in and connected; little = a little-astronaut profile (U9): open the little path */
  | { t: 'neuroPong'; ready: boolean; little: boolean; pet?: FlyPetView }
  /** 🪰 Neuro Lab page → game tab: a Fly School stage was finished (ts = random nonce for dedupe) */
  | { t: 'neuroFly'; stage: FlyStage; ts: number }
  /** 🪰 Neuro Lab page → game tab: open the hatch (release the pet) */
  | { t: 'neuroFlyAct'; act: 'release' }
  /** 🪰 game tab → Neuro Lab page: the server's pet state */
  | { t: 'neuroFlyState'; pet: FlyPetView; why?: FlyWhy }
  /** game tab → Neuro Lab page: the server's answer */
  | { t: 'neuroStars'; kind: NeuroKind; stars: number; first: boolean; text: string };

/** Validate a BroadcastChannel message (another tab is still untrusted input). */
export function parseNeuroBus(d: unknown): NeuroBus | null {
  if (!d || typeof d !== 'object') return null;
  const m = d as Record<string, unknown>;
  switch (m.t) {
    case 'neuroAch': return isNeuroKind(m.kind) && typeof m.ts === 'number' && Number.isFinite(m.ts) ? { t: 'neuroAch', kind: m.kind, ts: m.ts } : null;
    case 'neuroTm': return tmValid(m.k, m.v) && (m.k === 'neuro_open' || m.k === 'neuro_goal') ? { t: 'neuroTm', k: m.k, v: m.v as number } : null;
    case 'neuroPing': return { t: 'neuroPing' };
    case 'neuroPong': { const pet = parseFlyView(m.pet); return pet ? { t: 'neuroPong', ready: m.ready === true, little: m.little === true, pet } : { t: 'neuroPong', ready: m.ready === true, little: m.little === true }; }
    case 'neuroFly': return isFlyStage(m.stage) && typeof m.ts === 'number' && Number.isFinite(m.ts) ? { t: 'neuroFly', stage: m.stage, ts: m.ts } : null;
    case 'neuroFlyAct': return m.act === 'release' ? { t: 'neuroFlyAct', act: 'release' } : null;
    case 'neuroFlyState': { const pet = parseFlyView(m.pet); if (!pet) return null; const why = typeof m.why === 'string' && FLY_WHYS.includes(m.why as FlyWhy) ? (m.why as FlyWhy) : undefined; return why ? { t: 'neuroFlyState', pet, why } : { t: 'neuroFlyState', pet }; }
    case 'neuroStars': return isNeuroKind(m.kind) && typeof m.stars === 'number' && typeof m.text === 'string'
      ? { t: 'neuroStars', kind: m.kind, stars: m.stars, first: m.first === true, text: m.text.slice(0, 300) } : null;
  }
  return null;
}
