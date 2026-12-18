// 🪰 Fly School → pet fly (spec: docs/specs/fly-pet.md). Rules shared by the server, the game tab, the lab page and tests.
// The names `fly` (rocket flight) and `pet` (Pet Drone) are taken, so everything here is `flypet` / `flyPet`.
// GAME_RULE: stages, levels, bands and gaps are game rules, not biology (the biology is in the lab texts + science/claims.json).

export const FLY_STAGES = ['jump', 'drive', 'blue', 'sugar', 'danger', 'groom', 'brake'] as const;
export type FlyStage = (typeof FLY_STAGES)[number];
/** Needed in this order before the fly can be released. */
export const FLY_CORE: readonly FlyStage[] = ['jump', 'drive', 'blue'];
export const FLY_MVP_MAX_LEVEL = 2;
export const FLY_ACTS = ['stage', 'release', 'out', 'home', 'trick', 'band'] as const;
export type FlyAct = (typeof FLY_ACTS)[number];
export type FlyWhy = 'order' | 'dup' | 'early' | 'level' | 'slow';
export type FlyUp = 'stage' | 'release' | 'level';

export const FLY_MIN_GAP_S = 1; // between two flypet messages of one player
export const FLY_TRICK_GAP_S = 3; // between two tricks
export const FLY_BANDS = 8; // 0 = no band; 1-3 unlock at level 2; 4-7 later
export const FLY_TS_KEEP = 20; // last nonces kept for dedupe (two game tabs); never shown, never in metrics
export const FLY_PRACTICE_MAX = 999; // practice counter cap: keeps the saved number sane (level is capped at FLY_MVP_MAX_LEVEL anyway)

/** What the server keeps per player (persistent, inside the profile). `ts` holds random nonces from the lab page, not times. */
export interface FlyPetState { stages: FlyStage[]; released: boolean; out: boolean; practice: number; band: number; ts: number[] }
/** What clients see. `level` is derived, never stored. */
export interface FlyPetView { stages: FlyStage[]; released: boolean; out: boolean; level: number; practice: number; band: number }
/** Per-session guard (not saved): when the last flypet message and the last trick were accepted (ms). */
export interface FlyGuard { at: number; trickAt: number }
export interface FlyMsg { act: FlyAct; stage?: FlyStage; ts?: number; band?: number }
export interface FlyResult { ok: boolean; why?: FlyWhy; up?: FlyUp }

export const isFlyStage = (s: unknown): s is FlyStage => typeof s === 'string' && (FLY_STAGES as readonly string[]).includes(s);
export const newFlyPet = (): FlyPetState => ({ stages: [], released: false, out: false, practice: 0, band: 0, ts: [] });
export const newFlyGuard = (): FlyGuard => ({ at: -Infinity, trickAt: -Infinity });

/** 0 = not released, 1 = released, 2 = released + at least one practice lesson (MVP cap). */
export function flyLevel(S: FlyPetState): number {
  if (!S.released) return 0;
  return Math.min(FLY_MVP_MAX_LEVEL, S.practice >= 1 ? 2 : 1);
}

export function flyView(S: FlyPetState | undefined): FlyPetView {
  const s = S ?? newFlyPet();
  return { stages: [...s.stages], released: s.released, out: s.out, level: flyLevel(s), practice: s.practice, band: s.band };
}

/** The number other players see in PlayerSnap[16]: 0 = no pet out. */
export const packPet = (v: FlyPetView): number => (v.released && v.out ? v.level + 8 * v.band : 0);
export const unpackPet = (n: number | undefined): { level: number; band: number } | null =>
  n && n > 0 ? { level: n % 8, band: Math.floor(n / 8) } : null;

/** Band colours a level unlocks (index = band). */
export const bandAllowed = (band: number, level: number): boolean => band === 0 || (Number.isInteger(band) && band >= 1 && band <= 3 && level >= 2);

/**
 * Apply one act. Mutates S and G only when the act is accepted (`ok: true`), except that any non-"slow" message
 * restarts the message gap. `now` is ms (injected for tests), `gapScale` shrinks the gaps in tests.
 */
export function flyPetApply(S: FlyPetState, G: FlyGuard, m: FlyMsg, now: number, gapScale = 1): FlyResult {
  if (now - G.at < FLY_MIN_GAP_S * 1000 * gapScale) return { ok: false, why: 'slow' };
  G.at = now;
  const level = flyLevel(S);
  switch (m.act) {
    case 'stage': {
      if (!m.stage) return { ok: false, why: 'order' };
      if (m.ts !== undefined && S.ts.includes(m.ts)) return { ok: false, why: 'dup' };
      let up: FlyUp | undefined;
      if (!S.released) {
        if (S.stages.includes(m.stage)) return { ok: false, why: 'dup' };
        if (FLY_CORE[S.stages.length] !== m.stage) return { ok: false, why: 'order' };
        S.stages.push(m.stage);
        up = 'stage';
      } else {
        if (!S.stages.includes(m.stage)) return { ok: false, why: 'order' }; // stages 4-7: after the MVP
        if (S.practice < FLY_PRACTICE_MAX) S.practice++;
        if (level < 2 && flyLevel(S) === 2) up = 'level';
      }
      if (m.ts !== undefined) { S.ts.push(m.ts); if (S.ts.length > FLY_TS_KEEP) S.ts.splice(0, S.ts.length - FLY_TS_KEEP); }
      return up ? { ok: true, up } : { ok: true };
    }
    case 'release':
      if (S.released) return { ok: false, why: 'dup' };
      if (FLY_CORE.some(s => !S.stages.includes(s))) return { ok: false, why: 'early' };
      S.released = true; S.out = true;
      return { ok: true, up: 'release' };
    case 'out': case 'home':
      if (!S.released) return { ok: false, why: 'early' };
      S.out = m.act === 'out';
      return { ok: true };
    case 'trick':
      if (level < 2) return { ok: false, why: 'level' };
      if (now - G.trickAt < FLY_TRICK_GAP_S * 1000 * gapScale) return { ok: false, why: 'slow' };
      G.trickAt = now;
      return { ok: true };
    case 'band':
      if (m.band === undefined || !bandAllowed(m.band, level)) return { ok: false, why: 'level' };
      S.band = m.band;
      return { ok: true };
  }
  return { ok: false, why: 'order' };
}
