import { describe, expect, it } from 'vitest';
import { E_MAX_SPOKEN, E_REPEAT_AFTER_S, HOVER_DWELL_MS, PORTRAIT_HEROES, REAL_NAME_HINT, heroSpeech, hoverDwell, labSpeech, newEPrompt, pictureFirst, stepEPrompt } from '../../shared/picture';
import { SPECIES } from '../../shared/species';
import { NEURO_LABEL, neuroText, type NeuroKind } from '../../shared/neuro';

describe('VS-12 picture-first entry', () => {
  it('portrait heroes are Finn and Barbara and say their names', () => {
    expect(PORTRAIT_HEROES.map(h => SPECIES[h.species].name)).toEqual(['Finn the Frog', 'Barbara the Bee']);
    expect(heroSpeech(1)).toBe('Finn the Frog');
    expect(heroSpeech(3)).toBe('Barbara the Bee');
    expect(REAL_NAME_HINT).toBe("Don't use your real name.");
  });
  it('E prompt: voice once on entering, once more after 10 s, never more than 2 per visit', () => {
    const s = newEPrompt(); let spoken = 0;
    let r = stepEPrompt(s, true, 0.016); if (r.speak) spoken++;
    expect(spoken).toBe(1); expect(r.pulse).toBe('soft');
    for (let t = 0; t < 60; t += 0.5) { r = stepEPrompt(s, true, 0.5); if (r.speak) spoken++; }
    expect(spoken).toBe(E_MAX_SPOKEN); expect(r.pulse).toBe('hard');
    expect(E_REPEAT_AFTER_S).toBe(10);
  });
  it('E prompt: the second voice waits for 10 s, leaving the range starts a new visit', () => {
    const s = newEPrompt();
    stepEPrompt(s, true, 0);
    expect(stepEPrompt(s, true, 9).speak).toBe(false);
    expect(stepEPrompt(s, true, 1.5).speak).toBe(true);
    expect(stepEPrompt(s, false, 1).pulse).toBeNull();
    expect(stepEPrompt(s, true, 0.1).speak).toBe(true); // new visit
  });
  it('first visit or little profile = picture-first hub; adults with a level keep the full hub', () => {
    expect(pictureFirst(true, false)).toBe(true);
    expect(pictureFirst(false, true)).toBe(true);
    expect(pictureFirst(false, false)).toBe(false); // a returning player keeps the full hub
  });
  it('lab voice: "Brain lab" for Neuroscience, name otherwise; hover speaks once after 600 ms', () => {
    expect(labSpeech('neuro', 'Neuroscience Lab')).toBe('Brain lab');
    expect(labSpeech('energy', 'Energy Lab')).toBe('Energy Lab');
    let ran = 0, delay = -1; const cancelled: unknown[] = [];
    const cancel = hoverDwell(() => ran++, (f, ms) => { delay = ms; return f; }, h => cancelled.push(h));
    expect(delay).toBe(HOVER_DWELL_MS); expect(ran).toBe(0);
    cancel(); expect(cancelled.length).toBe(1);
  });
  it('§2: no return-pressure words in the Neuro Lab toasts; star cap text is the decided line', () => {
    const bad = /tomorrow|today|in a row|завтра|сегодня|подряд/i;
    const kinds = Object.keys(NEURO_LABEL) as NeuroKind[];
    for (const k of kinds) for (const why of ['first', 'repeat', 'cap', 'research'] as const) expect(neuroText(k, { stars: 1, first: why === 'first', why, left: 3 })).not.toMatch(bad);
    expect(neuroText(kinds[0], { stars: 0, first: false, why: 'cap', left: 0 })).toContain('You did it! Stars are full for now. Experiments are still fun.');
  });
});
