// 🪰 Fly School → pet fly (spec: docs/specs/fly-pet.md). Rules shared by the server, the game tab, the lab page and tests.
// The names `fly` (rocket flight) and `pet` (Pet Drone) are taken, so everything here is `flypet` / `flyPet`.
// GAME_RULE: stages, levels, bands and gaps are game rules, not biology (the biology is in the lab texts + science/claims.json).

export const FLY_STAGES = ['jump', 'drive', 'blue', 'sugar', 'danger', 'groom', 'brake'] as const;
export type FlyStage = (typeof FLY_STAGES)[number];
/** Needed in this order before the fly can be released. */
export const FLY_CORE: readonly FlyStage[] = ['jump', 'drive', 'blue'];
/** Stages 4-7: open together after release, any order (spec §15.2.1). */
export const FLY_EXTRA: readonly FlyStage[] = ['sugar', 'danger', 'groom', 'brake'];
/** Levels 0-4 (spec §15.2.2). */
export const FLY_MAX_LEVEL = 4;
export const FLY_ACTS = ['stage', 'release', 'out', 'home', 'trick', 'dance', 'band', 'tint', 'shell'] as const;
export type FlyAct = (typeof FLY_ACTS)[number];
export type FlyWhy = 'order' | 'dup' | 'early' | 'level' | 'slow';
export type FlyUp = 'stage' | 'release' | 'level';

export const FLY_MIN_GAP_S = 1; // between two flypet messages of one player
export const FLY_TRICK_GAP_S = 3; // between two tricks
export const FLY_DANCE_GAP_S = 10; // between two Blue dances (safety L2: it cannot be repeated at someone)
export const FLY_DANCE_NEAR_M = 6; // the trick button is the Blue dance while another player you can see is this near, else the Moonwalk
export const FLY_BANDS = 8; // 0 = no band; 1-3 unlock at level 2; 4-6 with practice at level 4; 7 unused
export const FLY_TINTS = 4; // wing tint: 0 = clear; 1-3 unlock at level 3
export const FLY_SHELLS = 2; // 0 = normal shell; 1 = lab-coat white, unlocks at level 4
/** Field skills in PlayerSnap[16] (spec §15.2.4/6): bit per stage 4-7. */
export const FLY_SKILL_BIT: Record<'sugar' | 'danger' | 'groom' | 'brake', number> = { sugar: 1, danger: 2, groom: 4, brake: 8 };
export const FLY_TS_KEEP = 20; // last nonces kept for dedupe (two game tabs); never shown, never in metrics
export const FLY_PRACTICE_MAX = 999; // practice counter cap: keeps the saved number sane

/** What the server keeps per player (persistent, inside the profile). `ts` holds random nonces from the lab page, not times. */
export interface FlyPetState { stages: FlyStage[]; released: boolean; out: boolean; practice: number; band: number; tint?: number; shell?: number; ts: number[] }
/** What clients see. `level` is derived, never stored. */
export interface FlyPetView { stages: FlyStage[]; released: boolean; out: boolean; level: number; practice: number; band: number; tint: number; shell: number }
/** Per-session guard (not saved): when the last flypet message, the last trick and the last Blue dance were accepted (ms). */
export interface FlyGuard { at: number; trickAt: number; danceAt: number }
export interface FlyMsg { act: FlyAct; stage?: FlyStage; ts?: number; band?: number; tint?: number; shell?: number }
export interface FlyResult { ok: boolean; why?: FlyWhy; up?: FlyUp }

export const isFlyStage = (s: unknown): s is FlyStage => typeof s === 'string' && (FLY_STAGES as readonly string[]).includes(s);
export const newFlyPet = (): FlyPetState => ({ stages: [], released: false, out: false, practice: 0, band: 0, ts: [] });
export const newFlyGuard = (): FlyGuard => ({ at: -Infinity, trickAt: -Infinity, danceAt: -Infinity });

/**
 * GAME_RULE (flypet-levels, spec §15.2.2): 0 = not released; 1 = released; 2 = one lesson after release (a practice
 * lesson or a new stage 4-7); 3 = 5 or more stages; 4 = all 7. Monotone: stages and practice only grow.
 */
export function flyLevel(S: Pick<FlyPetState, 'released' | 'stages' | 'practice'>): number {
  if (!S.released) return 0;
  const n = S.stages.length;
  if (n >= FLY_STAGES.length) return 4;
  if (n >= 5) return 3;
  return S.practice >= 1 || n > FLY_CORE.length ? 2 : 1;
}

export function flyView(S: FlyPetState | undefined): FlyPetView {
  const s = S ?? newFlyPet();
  return { stages: [...s.stages], released: s.released, out: s.out, level: flyLevel(s), practice: s.practice, band: s.band, tint: s.tint ?? 0, shell: s.shell ?? 0 };
}

/** Skill bits (sugar 1, danger 2, groom 4, brake 8) of a stage list. */
export const flySkills = (stages: readonly FlyStage[]): number =>
  stages.reduce((b, s) => b | ((FLY_SKILL_BIT as Record<string, number>)[s] ?? 0), 0);
/**
 * The number other players see in PlayerSnap[16] (spec §15.2.6): 0 = no pet out, else
 * level | band << 3 | tint << 6 | shell << 8 | skills << 9 (13 bits). The only encoder; unpackPet is the only decoder.
 */
export const packPet = (v: FlyPetView): number =>
  v.released && v.out ? (v.level & 7) | ((v.band & 7) << 3) | ((v.tint & 3) << 6) | ((v.shell & 1) << 8) | (flySkills(v.stages) << 9) : 0;
export interface PetLook { level: number; band: number; tint: number; shell: number; sugar: boolean; danger: boolean; groom: boolean; brake: boolean }
export function unpackPet(n: number | undefined): PetLook | null {
  if (!n || !(n > 0) || !Number.isInteger(n)) return null;
  const k = n >> 9;
  return { level: n & 7, band: (n >> 3) & 7, tint: (n >> 6) & 3, shell: (n >> 8) & 1, sugar: !!(k & 1), danger: !!(k & 2), groom: !!(k & 4), brake: !!(k & 8) };
}

/** Practice lessons that open band colours 4, 5 and 6 once the fly is at level 4 (spec §16.3). No clock, no streak: the count only grows. */
export const FLY_PRACTICE_BANDS: Readonly<Record<number, number>> = { 4: 3, 5: 6, 6: 10 };
/** Band colours a level (1-3) and practice at level 4 (4-6) unlock (index = band). */
export const bandAllowed = (band: number, level: number, practice = 0): boolean =>
  band === 0 || (Number.isInteger(band) && ((band >= 1 && band <= 3 && level >= 2) || (band in FLY_PRACTICE_BANDS && level >= 4 && practice >= FLY_PRACTICE_BANDS[band])));
/** Wing tints (1-3) unlock at level 3. */
export const tintAllowed = (tint: number, level: number): boolean => tint === 0 || (Number.isInteger(tint) && tint >= 1 && tint < FLY_TINTS && level >= 3);
/** The lab-coat shell (1) unlocks at level 4. */
export const shellAllowed = (shell: number, level: number): boolean => shell === 0 || (shell === 1 && level >= 4);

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
        if (S.stages.includes(m.stage)) { if (S.practice < FLY_PRACTICE_MAX) S.practice++; }
        else if (FLY_EXTRA.includes(m.stage)) { S.stages.push(m.stage); up = 'stage'; } // stages 4-7: any order after release
        else return { ok: false, why: 'order' };
        if (flyLevel(S) > level) up = 'level';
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
    case 'dance': // a Blue dance is a trick too: both gaps apply, and it holds back the next Moonwalk
      if (level < 2) return { ok: false, why: 'level' };
      if (now - G.trickAt < FLY_TRICK_GAP_S * 1000 * gapScale || now - G.danceAt < FLY_DANCE_GAP_S * 1000 * gapScale) return { ok: false, why: 'slow' };
      G.trickAt = G.danceAt = now;
      return { ok: true };
    case 'band':
      if (m.band === undefined || !bandAllowed(m.band, level, S.practice)) return { ok: false, why: 'level' };
      S.band = m.band;
      return { ok: true };
    case 'tint':
      if (m.tint === undefined || !tintAllowed(m.tint, level)) return { ok: false, why: 'level' };
      S.tint = m.tint;
      return { ok: true };
    case 'shell':
      if (m.shell === undefined || !shellAllowed(m.shell, level)) return { ok: false, why: 'level' };
      S.shell = m.shell;
      return { ok: true };
  }
  return { ok: false, why: 'order' };
}
