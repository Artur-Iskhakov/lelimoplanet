// 🪱 Worm Lab: the model worm next to real laser experiments (Chalfie et al. 1985, table III and text).
// The same rows are shown to grown-ups on the page, with their mismatches: a row marked `misses` must really miss,
// so nobody can quietly turn a mismatch into a "matches" (or the other way round).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WormBrain, react, type WormData } from '../../client/src/worm/brain';
import { CHALFIE } from '../../client/src/worm/text';

const data: WormData = JSON.parse(readFileSync('client/public/worm/worm.json', 'utf8'));
const worm = (kill: readonly string[] = []) => { const b = new WormBrain(data); b.kill(kill); return b; };

describe('worm wiring data', () => {
  it('has the numbers of the paper', () => {
    expect(data.neurons.length).toBe(302);
    expect(new Set(data.neurons.map(n => n.n)).size).toBe(302);
    const used = new Set<number>();
    for (const l of [data.chem, data.gap]) for (let i = 0; i < l.length; i += 3) { used.add(l[i]); used.add(l[i + 1]); expect(l[i + 2]).toBeGreaterThan(0); }
    expect(used.size).toBe(279);
    const sum = (l: number[]) => l.reduce((s, x, i) => s + (i % 3 === 2 ? x : 0), 0);
    expect(sum(data.chem)).toBe(6394); // the paper prints 6393
    expect(sum(data.gap)).toBe(890);
  });
  it('knows the touch circuit: AVM is wired to the forward team, PLM to PVC by gap junctions', () => {
    const i = (n: string) => data.neurons.findIndex(x => x.n === n);
    const has = (l: number[], a: string, b: string, both: boolean) => { for (let k = 0; k < l.length; k += 3) if ((l[k] === i(a) && l[k + 1] === i(b)) || (both && l[k] === i(b) && l[k + 1] === i(a))) return true; return false; };
    expect(has(data.chem, 'AVM', 'AVBL', false)).toBe(true);
    expect(has(data.gap, 'PLMR', 'PVCR', true)).toBe(true);
  });
});

describe('the model next to Chalfie et al. 1985', () => {
  for (const r of CHALFIE) it(`${r.kill.join('+') || 'healthy'}${r.misses ? ' (known mismatch)' : ''}`, () => {
    const b = worm(r.kill), head = react(b, 'head').what, tail = react(b, 'tail').what;
    const ok = { head: r.head.includes(head), tail: r.tail.includes(tail) };
    expect(ok, `head ${head}, tail ${tail}`).toEqual({ head: r.misses !== 'head', tail: r.misses !== 'tail' });
  });
  it('most rows match, and the page keeps the rows that do not', () => {
    const miss = CHALFIE.filter(r => r.misses).length;
    expect(miss).toBeGreaterThan(0);
    expect((CHALFIE.length - miss) / CHALFIE.length).toBeGreaterThanOrEqual(0.7);
  });
});

describe('the model worm is steady', () => {
  it('crawls forward by itself; without AVB and PVC it stands still', () => {
    const a = worm(); a.step(3000); expect(a.drive).toBe('forward');
    const b = worm(['AVB', 'PVC']); b.step(3000); expect(b.drive).toBe('still');
  });
  it('answers the same way 12 times in a row, in any order, and always crawls on', () => {
    const b = worm();
    for (const e of ['head', 'head', 'tail', 'head', 'tail', 'tail', 'head', 'tail', 'head', 'head', 'tail', 'tail'] as const) expect(react(b, e).what).toBe(e === 'head' ? 'back' : 'faster');
    b.step(3000); expect(b.drive).toBe('forward');
  });
  it('nothing outside the touch circuit breaks the reflex, and no number blows up', () => {
    const b = worm(), broke: string[] = [];
    for (const c of new Set(b.cls)) {
      b.reset(); b.kill([c]);
      if (react(b, 'head').what !== 'back' || react(b, 'tail').what !== 'faster') broke.push(c);
      expect(b.v.every(x => Number.isFinite(x) && Math.abs(x) <= 1), c).toBe(true);
    }
    expect(broke.sort()).toEqual(['AVD', 'AVM', 'PLM', 'PVC']);
  }, 30_000);
});
