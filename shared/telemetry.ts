// 📊 Slice telemetry (VS-16, spec docs/specs/vertical-slice.md §8). Numbers only: no names, no free text, no goal text.
// Client → server message `{t:'tm', k, v}`; `v` is always a small integer index into a fixed list below.
// `inst_open` is written by the server itself and can NOT be sent by a client.
import { LABS } from './learning/labs';

/** Kinds a client may send. */
export const TM_KINDS = ['lab_open', 'neuro_open', 'neuro_goal'] as const;
export type TmKind = (typeof TM_KINDS)[number];

/** neuro_goal: which goal card (same order as the cards in the Neuro Lab) and how it was chosen (never the text). */
export const TM_GOAL_KINDS = ['findFood', 'conditionOdor', 'avoidOdor', 'escape', 'groom', 'free'] as const;
export const TM_GOAL_SOURCES = ['card', 'parser', 'helper'] as const;
/** neuro_open: which path of the Neuro Lab */
export const TM_NEURO_MODES = ['little', 'full'] as const;
/** inst_open: seconds from this session's login → bucket index (0 <60, 1 60–119, 2 120–299, 3 300–599, 4 ≥600) */
export const INST_BUCKETS = [60, 120, 300, 600] as const;

/** Number of allowed values per kind (v is 0 … n-1). */
export const TM_COUNT: Record<TmKind, number> = {
  lab_open: LABS.length,
  neuro_open: TM_NEURO_MODES.length,
  neuro_goal: TM_GOAL_KINDS.length * TM_GOAL_SOURCES.length,
};
export const tmValid = (k: unknown, v: unknown): k is TmKind =>
  typeof k === 'string' && (TM_KINDS as readonly string[]).includes(k) && typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < TM_COUNT[k as TmKind];

export const labTm = (labId: string) => LABS.findIndex(l => l.id === labId);
export const goalTm = (kind: string, source: (typeof TM_GOAL_SOURCES)[number]) => {
  const i = (TM_GOAL_KINDS as readonly string[]).indexOf(kind);
  return i < 0 ? -1 : i * TM_GOAL_SOURCES.length + TM_GOAL_SOURCES.indexOf(source);
};
export const instBucket = (seconds: number) => INST_BUCKETS.filter(b => seconds >= b).length;

/** Limits: at most 1 per second and 100 per session; extra messages are dropped silently. */
export const TM_MIN_GAP_MS = 1000;
export const TM_MAX_PER_SESSION = 100;

/** 🐚 Tide Shore counters. Written by the server itself (like `inst_open`); a client can NOT send them.
 *  shore_enter: first step on the island in a session; shore_seen: an animal seen for the first time (value = its index in SHORE_ANIMALS);
 *  shore_shell: a shell found; shore_all_pools: the 8th pool. Counters only: no text, no positions. */
export const TM_SHORE = ['shore_enter', 'shore_seen', 'shore_shell', 'shore_all_pools'] as const;
export type TmShore = (typeof TM_SHORE)[number];

/** 🌗 Glowside counters, written by the server itself: one per flip in, one per flip home, one per pearl, flower opened or creature met (value = its number). Rows are stored under the nickname, like every metric, and deleted with the player. No text, no coordinates; a pearl's number does tell its place. */
export const TM_GLOW = ['glow_enter', 'glow_home', 'glow_pearl', 'glow_flower', 'glow_creature'] as const;
