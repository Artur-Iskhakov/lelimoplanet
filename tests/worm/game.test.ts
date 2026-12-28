// 🪱 Worm Lab rules: four activities, no fail state, answers come from the model worm. Plus the crawling body.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { WormBody } from '../../client/src/worm/body';
import { WormBrain, type WormData } from '../../client/src/worm/brain';
import { GROUPS, GROUP_ASKS, TouchWatch, WormGame, type End, type Group, type What } from '../../client/src/worm/game';

const data: WormData = JSON.parse(readFileSync('client/public/worm/worm.json', 'utf8'));
let brain: WormBrain, game: WormGame, watch: TouchWatch;
beforeEach(() => { brain = new WormBrain(data); game = new WormGame(brain, [], () => 0.5); watch = new TouchWatch(brain); });
/** touch and wait like the page does; [what it did, was a medal won] */
function touch(end: End): [What, boolean] {
  expect(game.canTouch(end)).toBe(true);
  expect(watch.start(end)).toBe(true);
  let out: [What, boolean] | null = null;
  for (let t = 0; t < 6000 && watch.busy; t += 25) { brain.step(25); const r = watch.tick(25); if (r) out = [r.what, game.saw(r.end, r.what, r.crawls)]; }
  expect(watch.busy).toBe(false);
  return out!;
}

describe('touch', () => {
  it('two ends, two answers, one medal', () => {
    game.enter('touch');
    expect(touch('tail')).toEqual(['faster', false]);
    expect(touch('head')).toEqual(['back', true]);
    expect(game.next).toBe('laser');
  });
  it('every quick next touch still gets the right answer', () => {
    game.enter('touch');
    for (const e of ['head', 'tail', 'head', 'head', 'tail', 'tail', 'head', 'tail'] as const) expect(touch(e)[0]).toBe(e === 'head' ? 'back' : 'faster');
  });
  it('one touch at a time', () => { expect(watch.start('head')).toBe(true); expect(watch.start('tail')).toBe(false); });
});

describe('laser', () => {
  it('pick, say, touch: three different tries give the medal, right or wrong', () => {
    game.enter('laser');
    const seen: What[] = [];
    for (const [i, g] of (['front', 'rear', 'backward'] as Group[]).entries()) {
      expect(game.canTouch('head')).toBe(false);
      expect(game.zap(g)).toBe(true);
      expect(game.canTouch(GROUP_ASKS[g])).toBe(false); // first say what will happen
      expect(game.guess(i === 0 ? 'stay' : 'back')).toBe(true);
      expect(game.guess('faster')).toBe(false);
      const [what, medal] = touch(GROUP_ASKS[g]); seen.push(what);
      expect(medal).toBe(i === 2);
      expect(game.canZap('forward')).toBe(false); // this worm is used: take a new one
      game.fresh();
      if (i < 2) expect(game.canZap(g)).toBe(false);
    }
    expect(seen).toEqual(['none', 'none', 'stop']);
    expect(game.medals.has('laser')).toBe(true);
    expect(game.laser.hits).toEqual([]); // a new row starts, all groups are open again
    expect(GROUPS.every(g => game.canZap(g))).toBe(true);
  });
  it('a switched-off group never does its job', () => {
    for (const g of GROUPS) { game.enter('laser'); game.zap(g); game.guess('stay'); expect(['none', 'stop'], g).toContain(touch(GROUP_ASKS[g])[0]); }
  });
});

describe('detective', () => {
  it('every mystery can be solved from its clues alone', () => {
    const clues = new Map<string, Group>();
    for (const [i, g] of GROUPS.entries()) {
      const one = new WormGame(brain, [], () => (i + 0.5) / GROUPS.length); game = one;
      one.enter('detective'); expect(one.mystery.group).toBe(g);
      touch('head'); touch('tail');
      const key = JSON.stringify(one.mystery.clues);
      expect(clues.has(key), `${g} looks like ${clues.get(key)}: ${key}`).toBe(false);
      clues.set(key, g);
    }
  });
  it('no answer before both clues; a wrong pick costs nothing; two solved = medal', () => {
    game.enter('detective');
    let last: Group | null = null;
    for (let n = 0; n < 2; n++) {
      if (n) game.newCase();
      const g = game.mystery.group!;
      expect(g).not.toBe(last); last = g;
      expect(game.accuse(g)).toBe(null);
      touch('head'); expect(game.canAccuse).toBe(false); touch('tail');
      const wrong = GROUPS.find(x => x !== g)!;
      expect(game.accuse(wrong)).toBe(false); expect(game.accuse(wrong)).toBe(null);
      expect(game.accuse(g)).toBe(true);
      expect(game.canTouch('head')).toBe(false);
      expect(game.caseClosed()).toBe(n === 1);
    }
    expect(game.medals.has('detective')).toBe(true);
  });
});

it('map: five different cells', () => {
  game.enter('map');
  expect(['AVAL', 'AVAL', 'AVAR', 'PLML', 'ALML'].map(n => game.meet(n))).toEqual([false, false, false, false, false]);
  expect(game.meet('AVM')).toBe(true); expect(game.meet('DB1')).toBe(false);
});

describe('body', () => {
  it('stays in the dish for 5 minutes, forward and back, with no jumps', () => {
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const b = new WormBody(rnd, 0.15); let far = 0;
    for (let i = 0; i < 300 * 40; i++) { b.step(0.025, i % 400 > 340 ? -0.3 : i % 400 > 320 ? 0 : 0.4); for (let k = 0; k < b.x.length; k += 16) far = Math.max(far, Math.hypot(b.x[k], b.y[k])); }
    expect(far).toBeGreaterThan(0.5); expect(far).toBeLessThan(3.1);
  });
});
