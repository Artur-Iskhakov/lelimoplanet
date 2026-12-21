// A8 Adaptive difficulty: the level the player chose (Cadet / Engineer / Scientist) stays the base; each topic moves
// one level up or down on its own, from the player's recent answers in that topic (stay in the "zone": not too easy,
// not too hard; LEARNING_DESIGN.md principle 9). Pure rules, used by the server and checked by tests.
import type { Level } from './types';

/** One answered task: 1 = right first try without a hint, 0.5 = right after a hint or a second try, 0 = not solved. */
export type Outcome = 0 | 0.5 | 1;

export const ADAPT = {
  /** answers remembered per topic */
  keep: 6,
  /** move up: this many clean answers (1) in the last `upOf`, and mastery at least `upMastery` */
  up: 4, upOf: 5, upMastery: 50,
  /** move down: this many unsolved (0) in the last `downOf` */
  down: 3, downOf: 4,
} as const;

/** The topic's level: the chosen level moved by the topic's shift (−1, 0 or +1), never below Cadet or above Scientist. */
export const topicLevel = (base: number, shift: number | undefined): Level => Math.max(0, Math.min(2, base + (shift ?? 0))) as Level;

/** Which answers count. A clean answer counts for "up" only on a ★★ or ★★★ task (an easy ★ task is from the level below);
 *  a miss counts for "down" only on a ★ or ★★ task (missing a ★★★ stretch task is fine). */
export function counts(o: Outcome, diff: 1 | 2 | 3): Outcome | null {
  if (o === 1 && diff === 1) return 0.5;
  if (o === 0 && diff === 3) return null;
  return o;
}

/** After an answer: the new history and shift, and whether the topic moved. The history starts again after a move. */
export function adapt(hist: Outcome[], shift: number, o: Outcome | null, mastery: number, base: number): { hist: Outcome[]; shift: number; moved?: 'up' | 'down' } {
  if (o === null) return { hist, shift };
  const h = [...hist, o].slice(-ADAPT.keep);
  const up = h.slice(-ADAPT.upOf).filter(x => x === 1).length, down = h.slice(-ADAPT.downOf).filter(x => x === 0).length;
  const lv = topicLevel(base, shift);
  if (up >= ADAPT.up && mastery >= ADAPT.upMastery && shift < 1 && lv < 2) return { hist: [], shift: shift + 1, moved: 'up' };
  if (down >= ADAPT.down && shift > -1 && lv > 0) return { hist: [], shift: shift - 1, moved: 'down' };
  return { hist: h, shift };
}
