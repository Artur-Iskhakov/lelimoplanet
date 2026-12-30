// 🪱 Worm Lab part 2: smell school on the real route ADF → RIA → SMD, the crowd, and "Fly or worm?" with two live models.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WormData } from '../../client/src/worm/brain';
import { ANSWER, bothLearn, Duel, ROUNDS } from '../../client/src/worm/duel';
import { Crowd, DROP_R, DROPS, mostOf, SMELL_PARTS, TURN, SmellBrain, SmellLesson, WORMS, type Most, type SmellPart } from '../../client/src/worm/smell';
import type { MBData } from '../../client/src/neuro/types';

const data: WormData = JSON.parse(readFileSync('client/public/worm/worm.json', 'utf8'));
const seeded = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
/** run the clock until the lesson reaches its next step */
function wait(L: SmellLesson) { for (let t = 0; t < 20; t += 0.05) { const s = L.tick(0.05); if (s) return s; } throw new Error(`stuck in ${L.step}`); }

describe('smell model', () => {
  it('the route of the lesson is on the real map', () => {
    const b = new SmellBrain(data);
    expect(b.contacts(['ADF'], ['RIA'])).toBe(31);
    expect(b.contacts(['RIA'], TURN)).toBe(69);
  });
  // Ha et al. 2010: without AWB no preference and no learning; without ADF or RIA the preference stays and the lesson does not stick
  const rows: [SmellPart | null, Most, Most][] = [[null, 'purple', 'green'], ['nose', 'half', 'half'], ['teacher', 'purple', 'purple'], ['link', 'purple', 'purple']];
  for (const [off, before, after] of rows) it(`${off ?? 'all cells on'}: ${before} before, ${after} after, whatever the luck`, () => {
    for (let s = 1; s < 40; s++) {
      const b = new SmellBrain(data), c = new Crowd(seeded(s * 7919)); b.reset(off ? [off] : []);
      expect(mostOf(c.choose(b.likes))).toBe(before); b.lesson(); expect(mostOf(c.choose(b.likes))).toBe(after);
    }
  });
});

describe('smell lesson', () => {
  it('try, teach, guess, look; then again with one part off; every part once', () => {
    for (let seed = 1; seed < 12; seed++) {
      const L = new SmellLesson(data, seeded(seed * 104729));
      L.start();
      expect(L.teach()).toBe(false); expect(L.say('green')).toBe(false);
      expect(L.letChoose()).toBe(true); expect(wait(L)).toBe('teach');
      expect(L.crowd.at('purple')).toBe(L.before); expect(L.crowd.at('green')).toBe(WORMS - L.before!);
      expect(L.teach()).toBe(true); expect(wait(L)).toBe('guess'); expect(L.crowd.ill).toBeGreaterThan(0.9);
      expect(L.say('green')).toBe(true); expect(wait(L)).toBe('seen');
      expect(L.hit).toBe(true); expect(L.runs).toBe(1);
      for (const p of SMELL_PARTS) {
        L.again(); expect(L.cut(p)).toBe(true); expect(L.canCut(p)).toBe(false);
        expect(L.before).toBe(null); L.letChoose(); wait(L); L.teach(); wait(L); L.say('green'); wait(L);
        expect(mostOf(L.before!)).toBe(p === 'nose' ? 'half' : 'purple'); expect(mostOf(L.after!)).toBe(mostOf(L.before!)); // these worms' own "before"
        expect(L.hit).toBe(false); // the lesson never works with a part missing
      }
      L.again(); expect(SMELL_PARTS.every(p => L.canCut(p))).toBe(true);
    }
  });
  it('the crowd arrives by itself, stays in the dish and ends inside the drops', () => {
    for (let s = 1; s < 25; s++) {
      const c = new Crowd(seeded(s * 31337)); c.choose(0.2);
      let t = 0; while (!c.step(1 / 60)) { t += 1 / 60; for (const w of c.worms) expect(Math.hypot(w.x, w.y)).toBeLessThan(0.95); }
      expect(t).toBeLessThan(8.5); expect(t).toBeGreaterThan(2);
      for (const w of c.worms) { const d = DROPS[w.to as 'green']; expect(Math.hypot(w.x - d.x, w.y - d.y)).toBeLessThan(DROP_R + 0.03); }
    }
  });
});

describe('fly or worm?', () => {
  it('four rounds, one pick each, all three answers appear', () => {
    const d = new Duel(); d.start();
    for (const [i, r] of ROUNDS.entries()) { expect(d.round).toBe(r); expect(d.next()).toBe(false); expect(d.pick('fly')).toBe(true); expect(d.pick('worm')).toBe(false); expect(d.next()).toBe(i < ROUNDS.length - 1); }
    expect(d.done).toBe(true); expect(new Set(Object.values(ANSWER)).size).toBe(3);
  });
  it('both live models like the lesson smell less after the lesson', () => {
    const r = bothLearn(JSON.parse(readFileSync('client/public/neuro/mb.json', 'utf8')) as MBData, data);
    expect(Math.abs(r.fly[0])).toBeLessThan(0.05); expect(r.fly[1]).toBeLessThan(-0.5);
    expect(r.worm[0]).toBeCloseTo(0.5); expect(r.worm[1]).toBeCloseTo(-0.5);
  });
});
