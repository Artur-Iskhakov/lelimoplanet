// ⚡ Molly Arcade questions are complete sentences: the client prints them as they are (first-hour spec A11).
import { describe, expect, it } from 'vitest';
import { arcadeSet } from '../../shared/arcade';
import type { Level } from '../../shared/learning/types';

describe('arcade questions', () => {
  it('every question has exactly one "?" and never "= ?" twice', () => {
    for (const level of [0, 1, 2] as Level[]) for (let seed = 1; seed <= 40; seed++) for (const q of arcadeSet(level, seed)) {
      expect(q.q.split('?').length - 1, q.q).toBe(1);
      expect(q.q, q.q).not.toMatch(/= \?.*= \?/);
      expect(q.q, q.q).toMatch(/(= \?( [A-Za-z]+)?|→ \? J out)$/); // "… = ?", "… = ? W", "… → ? J out"
      expect(Number.isFinite(q.a)).toBe(true);
    }
  });
});
