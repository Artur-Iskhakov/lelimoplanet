// 🚀 Space Map: rules of the four activities and the numbers a child sees.
import { describe, expect, it } from 'vitest';
import { SpaceGame } from '../../client/src/space/game';
import { DATA, HEIGHTS, JUMP_WORLDS, WORLDS, airTime, ballEarthCm, ballEarthM, bigger, biggerSun, feet, jumpHeight, nearest, round2 } from '../../client/src/space/worlds';

const T0 = Date.UTC(2026, 11, 30, 12);
describe('Space Map rules', () => {
  it('visit: five different worlds, once each', () => {
    const g = new SpaceGame(T0);
    for (const w of ['earth', 'earth', 'mars', 'moon', 'sun'] as const) expect(g.visit(w)).toBe(false);
    expect(g.visit('pluto')).toBe(true); expect(g.visit('venus')).toBe(false); expect(g.next).toBe('size');
  });
  it('size: no closer before the guess, four steps, any guess counts', () => {
    const g = new SpaceGame(T0); g.enter('size');
    expect(g.closer()).toBe(false); expect(g.guessFar('table')).toBe(true); expect(g.guessFar('street')).toBe(false);
    expect([g.closer(), g.closer(), g.closer(), g.closer(), g.closer()]).toEqual([false, false, false, true, false]);
    expect(g.sizeDone()).toBe(true);
  });
  it('jump: guess first, a wrong guess counts, no world twice', () => {
    const g = new SpaceGame(T0); g.enter('jump');
    expect(g.land()).toBeNull(); g.pick('moon'); expect(g.pick('mars')).toBe(false); expect(g.land()).toBeNull();
    g.guessJump('box'); expect(g.land()).toEqual({ hit: false, medal: false, all: false }); expect(g.land()).toBeNull(); expect(g.pick('moon')).toBe(false);
    g.pick('mars'); g.guessJump('table'); expect(g.land()?.hit).toBe(true);
    g.pick('pluto'); g.guessJump('giraffe'); expect(g.land()).toEqual({ hit: true, medal: true, all: true });
  });
  it('mars: today misses, the hint comes, December 2028 meets Mars', () => {
    const g = new SpaceGame(T0); g.enter('mars');
    expect(g.launch()!.hit).toBe(false); g.setDay(700); expect(g.mars.day).toBe(0); // the day cannot change in flight
    expect(g.arrive()).toEqual({ hit: false, medal: false }); expect(g.mars.hint).toBe(true);
    g.setDay(705); expect(g.launch()!.hit).toBe(true); expect(g.arrive()).toEqual({ hit: true, medal: true });
    g.setDay(5000); expect(g.mars.day).toBe(850); g.setDay(-3); expect(g.mars.day).toBe(0);
  });
});
describe('numbers', () => {
  it('the jump: each world has one clear picture, and three kinds of answers exist', () => {
    expect(JUMP_WORLDS.map(w => nearest(jumpHeight(DATA[w].g)))).toEqual(['door', 'table', 'table', 'box', 'giraffe']);
    expect(new Set(JUMP_WORLDS.map(w => nearest(jumpHeight(DATA[w].g)))).size).toBe(HEIGHTS.length);
    expect(jumpHeight(1.6)).toBeCloseTo(1.84, 2); expect(airTime(1.6)).toBeCloseTo(3.03, 2);
    expect(feet(1.6, airTime(1.6) / 2)).toBeCloseTo(jumpHeight(1.6), 5); expect(feet(1.6, airTime(1.6))).toBeCloseTo(0, 5);
  });
  it('the football Sun: Earth is 2 mm wide and 24 m away', () => { expect(ballEarthCm).toBeCloseTo(0.2, 1); expect(Math.round(ballEarthM)).toBe(24); });
  it('drawn sizes: real near a world, never smaller than real, planets never touch the Sun', () => {
    for (const w of WORLDS) if (w !== 'sun') expect(bigger(DATA[w].d * (w === 'saturn' ? 6.4 : 3.6)), w).toBeLessThan(1.05);
    expect(biggerSun(DATA.sun.d * 3.6)).toBe(1); expect(bigger(1e10)).toBe(1500);
    expect((DATA.sun.d / 2) * 20 + (DATA.mercury.d / 2) * 1500).toBeLessThan(46e6);
    expect([round2(1), round2(1483), round2(7.6), round2(23.4)]).toEqual([1, 1500, 8, 23]);
  });
});
