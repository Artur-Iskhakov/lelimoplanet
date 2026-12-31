// 🌗 How the life of Glowside behaves (docs/specs/glowside.md, slice 3b, criteria 9 and 10), without a browser.
import { describe, expect, it } from 'vitest';
import { KEEP, LifeBrain, ROAM, WAIT, nextLight, type LifeEvent, type LifeHero, type LightKind } from '../../client/src/lifeBrain';
import { BURROWS, FLOCKS, FLOWERS } from '../../shared/glowLife';

const DT = 0.05;
const hero = (x: number, z: number, o: Partial<LifeHero> = {}): LifeHero => ({ x, z, still: true, run: false, ...o });
const play = (b: LifeBrain, secs: number, me: LifeHero, light: LightKind = 'plain') => { const all: LifeEvent[] = []; for (let i = 0; i < secs / DT; i++) { b.step(DT, me, light, []); all.push(...b.events); } return all; };
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

it('the three lights go round', () => { expect([nextLight('plain'), nextLight('flower'), nextLight('warm')]).toEqual(['flower', 'warm', 'plain']); });

describe('flutterers', () => {
  it('10 minutes beside a hero who does nothing: no group moves towards him', () => {
    for (const home of FLOCKS) for (const off of [4, 8, 20]) {
      const b = new LifeBrain(), me = hero(home.x + off, home.z); let last = b.flocks.map(f => dist(f, me));
      for (let i = 0; i < 600 / DT; i++) { b.step(DT, me, 'plain', []); const d = b.flocks.map(f => dist(f, me)); for (const [n, v] of d.entries()) expect(v).toBeGreaterThanOrEqual(last[n] - 1e-9); last = d; }
    }
  });
  it('never nearer than 1.5 m on their own, in any light, also when the hero stands at the flower they want', () => {
    expect(KEEP - ROAM).toBeGreaterThanOrEqual(1.5);
    for (const f of FLOWERS) for (const light of ['flower', 'warm'] as const) {
      const b = new LifeBrain(), me = hero(f.x + 0.3, f.z); const prev = b.flocks.map(q => dist(q, me));
      for (let i = 0; i < 60 / DT; i++) { b.step(DT, me, light, []); for (const [n, q] of b.flocks.entries()) { const d = dist(q, me); if (d < prev[n]) expect(d - ROAM).toBeGreaterThanOrEqual(1.5); prev[n] = d; } }
    }
  });
  it('a hero who walks or runs straight through a group never touches one', () => {
    for (const v of [7, 11.2, 16]) for (const run of [false, true]) { const b = new LifeBrain(), f = FLOCKS[0]; for (let x = f.x - 15; x < f.x + 15; x += v * DT) { const me = hero(x, f.z, { still: false, run }); b.step(DT, me, 'plain', []); expect(dist(b.flocks[0], me)).toBeGreaterThanOrEqual(3); } }
  });
  it('a child leads a group along three flowers with flower light', () => {
    const b = new LifeBrain(), led = new Set<number>();
    for (const i of [0, 1, 2]) for (const e of play(b, 14, hero(FLOWERS[i].x + 3, FLOWERS[i].z), 'flower')) if (e.k === 'led') led.add(e.i);
    expect(led.size).toBeGreaterThanOrEqual(3);
    expect(play(new LifeBrain(), 14, hero(FLOWERS[0].x + 3, FLOWERS[0].z), 'warm').filter(e => e.k === 'led')).toEqual([]);
  });
  it('a runner makes them fly up and away; they calm down', () => {
    const b = new LifeBrain(), me = hero(FLOCKS[0].x + 5, FLOCKS[0].z, { still: false, run: true }); play(b, 1, me);
    expect(b.flocks[0].up).toBeGreaterThan(0.9); expect(dist(b.flocks[0], me)).toBeGreaterThan(8); expect(b.flocks[1].up).toBe(0);
    play(b, 4, hero(me.x, me.z)); expect(b.flocks[0].up).toBe(0);
  });
});

describe('burrowers', () => {
  const B = BURROWS[0], life = (e: LifeEvent[]) => e.some(x => x.k === 'life' && x.i === 0);
  it('look out after 3 s of standing still, in any light, and only the near one', () => {
    for (const l of ['plain', 'warm'] as const) { const b = new LifeBrain(); play(b, WAIT - 0.2, hero(B.x + 5, B.z), l); expect(b.out[0]).toBe(0); expect(life(play(b, 2, hero(B.x + 5, B.z), l))).toBe(true); expect([...b.out]).toEqual([1, 0, 0, 0]); }
  });
  it('stay in while I walk about, and go in when I run or step on the mound', () => {
    const b = new LifeBrain(); expect(life(play(b, 20, hero(B.x + 5, B.z, { still: false })))).toBe(false);
    play(b, 6, hero(B.x + 5, B.z)); expect(b.out[0]).toBe(1); play(b, 1, hero(B.x + 5, B.z, { still: false })); expect(b.out[0]).toBe(1); // walking is fine
    play(b, 0.6, hero(B.x + 7, B.z, { still: false, run: true })); expect(b.out[0]).toBe(0);
    play(b, 6, hero(B.x + 5, B.z)); play(b, 0.6, hero(B.x + 1.5, B.z)); expect(b.out[0]).toBe(0);
  });
});

it('a flower opens at my touch and stays open once it is found', () => {
  const b = new LifeBrain(), f = FLOWERS[4]; expect(play(b, 1, hero(f.x + 4, f.z)).length).toBe(0); expect(b.open[4]).toBe(0);
  expect(play(b, 1, hero(f.x + 1, f.z))).toContainEqual({ k: 'flower', i: 4 }); expect(b.open[4]).toBe(1);
  for (let i = 0; i < 40; i++) b.step(DT, hero(f.x + 20, f.z), 'plain', [4]); expect(b.open[4]).toBe(1);
  play(b, 1, hero(f.x + 20, f.z)); expect(b.open[4]).toBe(0);
});
