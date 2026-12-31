import { describe, expect, it } from 'vitest';
import claims from '../../science/claims.json';
import { publicNote } from '../../client/src/whySo';

describe('the grown-ups fold shows the science, not our notes', () => {
  it('notes for the authors never reach the card', () => {
    for (const c of claims) expect(publicNote(c.simplification), c.id).not.toMatch(/RU parity|science-gate|Scheduled|§|\.tsx?\b|DECISIONS/);
  });
  it('the science stays', () => {
    expect(publicNote('Bitter cells stop feeding. RU parity OK.')).toBe('Bitter cells stop feeding.');
    expect(publicNote(claims.find(c => c.id === 'space-sun-eyes')!.simplification)).toBe(claims.find(c => c.id === 'space-sun-eyes')!.simplification);
    expect(publicNote(null)).toBe('');
  });
});
