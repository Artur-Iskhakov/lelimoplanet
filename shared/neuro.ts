// 🪰 Neuro Lab → Molly Stars. The Neuro Lab page (its own tab, no server connection) sees an experiment succeed and
// posts it on a BroadcastChannel; the game tab forwards it to the server, which pays stars with caps.
// The rules live here so the server, the game client, the Neuro Lab page and the tests share one source.

import { tmValid, type TmKind } from './telemetry';

export const NEURO_KINDS = ['reflex', 'memory', 'tmaze', 'apl', 'opto'] as const;
export type NeuroKind = (typeof NEURO_KINDS)[number];
export const isNeuroKind = (k: unknown): k is NeuroKind => typeof k === 'string' && (NEURO_KINDS as readonly string[]).includes(k);

/** The BroadcastChannel both tabs open (same origin). */
export const NEURO_CHANNEL = 'leo-neuro';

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
  reflex: { en: '⚡ Reflex seen: the Giant Fiber escape', ru: '⚡ Рефлекс: побег через Giant Fiber' },
  memory: { en: '🍬 A memory written with dopamine', ru: '🍬 Память записана дофамином' },
  tmaze: { en: '🧭 T-maze: the fly learned (PI ≥ 0.5)', ru: '🧭 Т-лабиринт: муха научилась (PI ≥ 0,5)' },
  apl: { en: '🧪 APL experiment: brake on AND off', ru: '🧪 Опыт APL: тормоз вкл. и выкл.' },
  opto: { en: '💡 Optogenetics changed the fly', ru: '💡 Оптогенетика изменила муху' },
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

/** The line the player sees (game toast + Neuro Lab toast). */
export function neuroText(kind: NeuroKind, a: NeuroAward): string {
  const what = NEURO_LABEL[kind].en;
  switch (a.why) {
    case 'first': return `🪰 Neuro Lab — first time! ${what}. +${a.stars} ⭐ Molly Stars`;
    case 'repeat': return `🪰 Neuro Lab: ${what}. +${a.stars} ⭐ (${a.left} more today)`;
    case 'cap': return `🪰 Neuro Lab: ${what}. Today's ${NEURO_DAILY_CAP} ⭐ from experiments are collected — more tomorrow!`;
    case 'research': return `🪰 Neuro Lab: ${what}. Research 🧠 How a Fly Learns in Dr. Molly's Lab to earn ⭐ for repeat experiments.`;
  }
}

// ------------------------------------------------------------- BroadcastChannel messages between the two tabs
export type NeuroBus =
  /** Neuro Lab page → game tab: an experiment succeeded */
  | { t: 'neuroAch'; kind: NeuroKind; ts: number }
  /** Neuro Lab page asks "is a game tab there?" */
  | { t: 'neuroPing' }
  /** Neuro Lab page → game tab: telemetry number (the game tab forwards it as `tm`) */
  | { t: 'neuroTm'; k: TmKind; v: number }
  /** game tab answers; ready = logged in and connected; little = a little-astronaut profile (U9): open the little path */
  | { t: 'neuroPong'; ready: boolean; little: boolean }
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
    case 'neuroPong': return { t: 'neuroPong', ready: m.ready === true, little: m.little === true };
    case 'neuroStars': return isNeuroKind(m.kind) && typeof m.stars === 'number' && typeof m.text === 'string'
      ? { t: 'neuroStars', kind: m.kind, stars: m.stars, first: m.first === true, text: m.text.slice(0, 300) } : null;
  }
  return null;
}
