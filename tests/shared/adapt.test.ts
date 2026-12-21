// A8 adaptive difficulty: a topic moves one level up after clean answers, one level down after misses.
import { describe, expect, it } from 'vitest';
import { adapt, counts, topicLevel, type Outcome } from '../../shared/learning/adapt';

const run = (os: (Outcome | null)[], base: number, mastery = 80, shift = 0) => {
  let h: Outcome[] = [], s = shift, moved: string | undefined;
  for (const o of os) { const a = adapt(h, s, o, mastery, base); h = a.hist; s = a.shift; moved = a.moved ?? moved; }
  return { s, moved, h };
};

describe('adaptive difficulty (A8)', () => {
  it('4 clean answers of the last 5 move the topic one level up', () => {
    expect(run([1, 1, 0.5, 1, 1], 0)).toMatchObject({ s: 1, moved: 'up', h: [] });
    expect(run([1, 1, 0.5, 1], 0).s).toBe(0);
  });
  it('no move up without mastery (lucky guesses)', () => {
    expect(run([1, 1, 1, 1, 1], 0, 30).s).toBe(0);
  });
  it('3 misses of the last 4 move it one level down', () => {
    expect(run([0, 1, 0, 0], 1)).toMatchObject({ s: -1, moved: 'down' });
  });
  it('never more than one level away from the chosen level, never past Cadet or Scientist', () => {
    expect(run([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 0).s).toBe(1);
    expect(run([1, 1, 1, 1, 1], 2).s).toBe(0); // a Scientist is already at the top
    expect(run([0, 0, 0, 0, 0, 0, 0, 0], 0).s).toBe(0); // a Cadet is already at the bottom
    expect(run([0, 0, 0, 0, 0, 0, 0, 0], 2).s).toBe(-1);
    expect(topicLevel(0, 1)).toBe(1); expect(topicLevel(2, 1)).toBe(2); expect(topicLevel(0, -1)).toBe(0);
  });
  it('after a move down, clean answers bring it back up', () => {
    const down = run([0, 0, 0], 1);
    expect(down.s).toBe(-1);
    expect(run([1, 1, 1, 1], 1, 80, -1).s).toBe(0);
  });
  it('easy ★ tasks do not push you up; missing a ★★★ stretch task does not push you down', () => {
    expect(counts(1, 1)).toBe(0.5);
    expect(counts(0, 3)).toBeNull();
    expect(counts(1, 3)).toBe(1);
    expect(run([counts(0, 3), counts(0, 3), counts(0, 3), counts(0, 3)], 1).s).toBe(0);
  });
});
