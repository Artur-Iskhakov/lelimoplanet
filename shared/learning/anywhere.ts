// 🔬 Learn where you stand: which topic to open for a locked building, and when studying away from the Institute is allowed.
// Pure rules, used by the client (Build Mode, Levi Shop) and the server (server/world/learning.ts).
import { TECH_BY_ID } from './tech';

/**
 * The topic to open when the player wants `target` (a tech node id).
 * - already researched, or every `requires` is researched: the target itself;
 * - else walk `requires` down to the topics that can start now, and take the one already running,
 *   then the first one the player has enough Molly Stars for, then simply the first.
 * Unknown ids give null.
 */
export function nextToLearn(target: string, nodes: readonly string[], stars = Infinity, running: string | null = null): string | null {
  if (!Object.hasOwn(TECH_BY_ID, target)) return null;
  const ready: string[] = [], seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id)) return; // a loop in the data must not hang the game
    seen.add(id);
    const n = TECH_BY_ID[id];
    if (!n || nodes.includes(id)) return;
    const missing = n.requires.filter(r => !nodes.includes(r));
    if (!missing.length) ready.push(id); else missing.forEach(walk);
  };
  walk(target);
  if (!ready.length || ready.includes(target)) return target;
  return ready.find(id => id === running) ?? ready.find(id => TECH_BY_ID[id].cost <= stars) ?? ready[0];
}

/** Studying shields you, so away from the Institute it is allowed only when it is calm. */
export const STUDY_CALM = { hurtSeconds: 8, monsterRange: 25 } as const;

export interface StudyAwayState {
  /** riding a rover (driver or passenger) */
  riding: boolean;
  /** ⚔ Battle Mode is on */
  battle: boolean;
  /** seconds since the last hit given or taken */
  sinceHit: number;
  /** metres to the nearest living hostile monster or raider (Infinity = none) */
  hostileDist: number;
  onToyMoon: boolean;
}

/** Why the player can't study away from the Institute right now: one short friendly sentence, or null when it is calm. */
export function studyAwayBlocker(s: StudyAwayState): string | null {
  if (s.onToyMoon) return 'Toy Moon is for playing. You can study back on Leo Planet.';
  if (s.riding) return 'Get off your rover first. Then you can study here.';
  if (s.battle) return 'Turn off Battle Mode (B) first. Then you can study here.';
  if (s.sinceHit < STUDY_CALM.hurtSeconds) return 'You were just in a fight. Wait a few seconds, then study.';
  if (s.hostileDist < STUDY_CALM.monsterRange) return 'A monster is too close! Zap it or walk away, then study.';
  return null;
}
