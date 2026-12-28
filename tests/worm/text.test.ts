// 🪱 Worm Lab words: EN and RU for every line, science lines carry claim ids that exist, and the registry points back.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ABOUT, CHALFIE, GROUP_NAME, GUESS_NAME, MODE_NAME, T, WHAT_NAME, type Line } from '../../client/src/worm/text';

const claims: { id: string; where: string[] }[] = JSON.parse(readFileSync('science/claims.json', 'utf8'));
const ids = new Set(claims.map(c => c.id));
const lines: [string, Line][] = [...Object.entries(T), ...Object.entries(MODE_NAME), ...Object.entries(GROUP_NAME), ...Object.entries(GUESS_NAME), ...Object.entries(WHAT_NAME), ...ABOUT.map((l, i): [string, Line] => [`ABOUT${i}`, l])] as [string, Line][];

describe('Worm Lab text', () => {
  it('every line has EN and RU, and RU is really Russian', () => {
    for (const [k, l] of lines) { expect(l.en.length, k).toBeGreaterThan(1); if (k !== 'lang') { expect(l.ru, k).toMatch(/[а-яё]/i); expect(l.en, k).not.toMatch(/[а-яё]/i); } }
    for (const r of CHALFIE) expect(r.real.ru).toMatch(/[а-яё]/i);
  });
  it('every claim id is in science/claims.json, and every worm claim is used', () => {
    const used = new Set<string>();
    for (const [k, l] of lines) for (const c of l.claims) { expect(ids.has(c), `${k}: ${c}`).toBe(true); used.add(c); }
    expect(claims.filter(c => c.id.startsWith('worm-') && !used.has(c.id)).map(c => c.id)).toEqual([]);
  });
  it('the registry names lines that exist and that carry the id', () => {
    const map = new Map(lines);
    for (const c of claims) for (const w of c.where) {
      const k = w.match(/^client\/src\/worm\/text\.ts#(\w+)$/)?.[1];
      if (!k) continue;
      const l = k === 'ABOUT' ? ABOUT : k === 'GROUP_NAME' ? Object.values(GROUP_NAME) : [map.get(k)!];
      expect(l[0], `${c.id}: ${k}`).toBeDefined();
      expect(l.some(x => x.claims.includes(c.id)), `${k} does not carry ${c.id}`).toBe(true);
    }
  });
  it('what a child hears is short: at most 13 words in a sentence', () => {
    for (const [k, l] of Object.entries(T)) for (const s of l.en.split(/[.!?:]\s*/)) expect(s.split(/\s+/).length, `${k}: ${s}`).toBeLessThanOrEqual(13);
  });
});
