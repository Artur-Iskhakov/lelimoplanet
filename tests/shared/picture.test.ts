import { describe, expect, it } from 'vitest';
import { E_HARD_AFTER_S, PORTRAIT_HEROES, REAL_NAME_HINT, newEPrompt, pictureFirst, stepEPrompt } from '../../shared/picture';
import { SPECIES } from '../../shared/species';
import { NEURO_LABEL, neuroText, type NeuroKind } from '../../shared/neuro';

describe('VS-12 picture-first entry', () => {
  it('portrait heroes are Finn and Barbara with their names as captions', () => {
    expect(PORTRAIT_HEROES.map(h => SPECIES[h.species].name)).toEqual(['Finn the Frog', 'Barbara the Bee']);
    expect(PORTRAIT_HEROES.map(h => h.say)).toEqual(['Finn the Frog', 'Barbara the Bee']);
    expect(REAL_NAME_HINT).toBe("Don't use your real name.");
  });
  it('E prompt: soft pulse on entering, hard after 10 s, leaving the range starts a new visit', () => {
    const s = newEPrompt();
    expect(stepEPrompt(s, true, 0)).toBe('soft');
    expect(stepEPrompt(s, true, 9)).toBe('soft');
    expect(stepEPrompt(s, true, 1.5)).toBe('hard');
    expect(stepEPrompt(s, false, 1)).toBeNull();
    expect(stepEPrompt(s, true, 0.1)).toBe('soft'); // new visit
    expect(E_HARD_AFTER_S).toBe(10);
  });
  it('first visit or little profile = picture-first hub; adults with a level keep the full hub', () => {
    expect(pictureFirst(true, false)).toBe(true);
    expect(pictureFirst(false, true)).toBe(true);
    expect(pictureFirst(false, false)).toBe(false); // a returning player keeps the full hub
  });
  it('§2: no return-pressure words in the Neuro Lab toasts; star cap text is the decided line', () => {
    const bad = /tomorrow|today|in a row|завтра|сегодня|подряд/i;
    const kinds = Object.keys(NEURO_LABEL) as NeuroKind[];
    for (const k of kinds) for (const why of ['first', 'repeat', 'cap', 'research'] as const) expect(neuroText(k, { stars: 1, first: why === 'first', why, left: 3 })).not.toMatch(bad);
    expect(neuroText(kinds[0], { stars: 0, first: false, why: 'cap', left: 0 })).toContain('You did it! Stars are full for now. Experiments are still fun.');
  });
});
