// 🙂 The easy view of the Neuro Lab: same keys as the full lab (so the same claims), short lines, no science words.
import { describe, expect, it } from 'vitest';
import { EASY_LINES, EASY_UI, initialEasy, trView, verdict } from '../../client/src/neuro/easy';
import { NARRATION_EN, STATUS_EN } from '../../client/src/neuro/experiments';
import { NARR, tr, type Key } from '../../client/src/neuro/i18n';

const HARD = /neuron|synap|dopamin|kenyon|mbon|\bpam\b|ppl1|\bmn9\b|adn1|\bpi\b|index|innate|glomerul|johnston|giant fiber|t-maze|optogen|apl|connectome|нейрон|синапс|дофамин|кеньон|индекс|врожд|клубоч|джонстон|волокн|лабиринт|оптоген|коннектом/i;
const holes = (s: string) => new Set([...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]));
/** lines only the full lab can say (its drawer and saves) */
const FULL_ONLY = new Set(['viz.aplOff', 'viz.aplOn', 'viz.opto', 'viz.loaded', 'viz.overload']);
const full: Record<string, string> = { ...NARR.en, ...NARRATION_EN, ...STATUS_EN };

describe('Neuro Lab easy view', () => {
  it('has a line for everything Molly says there, in both languages, and no key of its own', () => {
    for (const l of ['en', 'ru'] as const) expect(Object.keys(EASY_LINES[l]).sort()).toEqual(Object.keys(full).filter(k => !FULL_ONLY.has(k)).sort());
    expect(Object.keys(EASY_UI.en).sort()).toEqual(Object.keys(EASY_UI.ru).sort());
  });
  it('uses no science words, at most 20 words a line, and only values the lab fills in', () => {
    for (const l of ['en', 'ru'] as const) for (const [k, s] of [...Object.entries(EASY_LINES[l]), ...Object.entries(EASY_UI[l])]) {
      expect(s, `${l} ${k}`).not.toMatch(HARD);
      expect(s.split(/\s+/).length, `${l} ${k}: ${s}`).toBeLessThanOrEqual(20);
      const known = holes(full[k] ?? tr(l, k as Key)); if (k.endsWith('.pi')) { known.add('odor'); known.add('k'); }
      for (const h of holes(s)) expect(known.has(h) || (k === 'result.pi' && h === 'verdict') /* filled in by main.ts */, `${l} ${k} {${h}}`).toBe(true);
    }
  });
  it('opens only when the game asks, and the full lab keeps its words', () => {
    expect(initialEasy(null)).toBe(false); expect(initialEasy('easy')).toBe(true);
    expect(trView(true, 'en', 'reward')).toBe('Treat'); expect(trView(false, 'en', 'reward')).toBe('Reward'); expect(trView(true, 'en', 'close')).toBe('Close');
  });
  it('the result says if the fly did what it was taught', () => {
    for (const l of ['en', 'ru'] as const) { expect(EASY_LINES[l]['result.pi']).toContain('{verdict}'); expect(verdict(l, true)).not.toBe(verdict(l, false)); }
    expect(verdict('en', true)).toBe('🎉 Just as you taught it!');
    expect(verdict('en', false)).toContain('Try the lesson again!');
  });
});
