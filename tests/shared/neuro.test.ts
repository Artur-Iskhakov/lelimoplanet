// 🧠 "How a Fly Learns" (Lab topic for the 🪰 Neuro Lab) and the Neuro Lab → Molly Stars rules.
import { describe, expect, it } from 'vitest';
import { checkDesign } from '../../shared/learning/design';
import { exploreGoal } from '../../shared/learning/explore';
import { FLY, NEURO_TOPIC } from '../../shared/learning/neuro';
import { allTasks, calcTasks, checkAnswer, isConceptual, makeTask } from '../../shared/learning/tasks';
import { TECH_BY_ID } from '../../shared/learning/tech';
import { TOPIC_BY_ID } from '../../shared/learning/topics';
import type { Level, Task } from '../../shared/learning/types';
import { NEURO_DAILY_CAP, NEURO_FIRST_STARS, NEURO_KINDS, neuroAward, neuroText, parseNeuroBus, type NeuroState } from '../../shared/neuro';
import { parseClientMsg } from '../../shared/schema';
import { TOPIC_NODE } from '../../shared/upgrades';

const levels: Level[] = [0, 1, 2];
const nums = (s: string) => (s.replace(/(\d),(\d{3})/g, '$1$2').match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

/** The science must be right and the numbers sensible, for every generated task. */
function sensible(t: Task) {
  const ans = Array.isArray(t.answer) ? t.answer : [t.answer];
  for (const a of ans) expect(Number.isFinite(a), t.prompt).toBe(true);
  if (t.kind === 'number') {
    expect(t.unit, `number task without a unit: ${t.prompt}`).toBeTruthy();
    const a = t.answer as number;
    if (t.unit === 'cells') { expect(a).toBeGreaterThan(0); expect(a).toBeLessThanOrEqual(FLY.kc); }
    if (t.unit === '%') { expect(a).toBeGreaterThan(0); expect(a).toBeLessThanOrEqual(100); }
    if (t.unit === 'units') expect(a).toBeGreaterThan(0);
  }
  if (t.kind === 'slider' && t.params.mode === 3 && t.params.slider === 1) { // PI = (nA − nB) / n
    const { nA, nB } = t.params;
    expect(t.answer).toBeCloseTo((nA - nB) / (nA + nB), 6);
    expect(Math.abs(t.answer as number)).toBeLessThanOrEqual(1);
  }
  if (t.kind === 'slider' && t.params.mode === 3 && t.params.slider === 2) expect((t.answer as number) + t.params.nA).toBe(nums(t.prompt)[0]);
  if (t.kind === 'slider' && t.params.mode === 2) { // shortest gap: below the limit, and half a second less is not
    const lim = t.params.limit / 100, a = t.answer as number;
    expect(Math.exp(-a / FLY.tau)).toBeLessThan(lim);
    expect(Math.exp(-(a - 0.5) / FLY.tau)).toBeGreaterThanOrEqual(lim);
  }
  if (t.kind === 'slider' && t.params.mode === 1) { // smallest pairings
    const k = t.answer as number; expect(Number.isInteger(k)).toBe(true); expect(k).toBeGreaterThanOrEqual(1);
  }
  if (t.prompt.includes('5,177 Kenyon cells') && t.kind === 'number' && t.prompt.includes('How many cells is that')) {
    const p = nums(t.prompt).find(v => v > 0 && v < 100 && v !== 5177)!;
    expect(t.answer).toBe(Math.round((p * FLY.kc) / 100));
  }
  if (t.prompt.includes('BOTH smells')) { const p = nums(t.prompt)[0] / 100; expect(t.answer as number).toBeCloseTo(FLY.kc * p * p, 1); }
  if (t.prompt.includes('What percent of the trace is left')) { const sec = Number(t.prompt.match(/arrives ([\d.]+) s later/)![1]); expect(t.answer as number).toBeCloseTo(100 * Math.exp(-sec / 1.5), 0); }
  if (t.kind === 'design') {
    expect(t.check).toBe('trainProtocol');
    expect(checkDesign(t.check, t.params, t.answer as number[]).ok).toBe(true);
    expect(checkDesign(t.check, t.params, t.sliders.map(s => s.min)).ok).toBe(false); // the start is not already a design
  }
  // every text is clean
  const texts = [t.prompt, t.hint, ...t.steps, ...(t.kind === 'choice' ? t.choices : []), ...(t.kind === 'mistake' ? t.work : []), ...(t.kind === 'order' ? t.items : [])];
  for (const x of texts) expect(x).not.toMatch(/undefined|NaN|Infinity|\[object/);
  // the typical mistakes are wrong and explained
  for (const m of t.mistakes ?? []) { const r = checkAnswer(t, m.value as number); expect(r.ok).toBe(false); expect(r.why).toBe(m.why); }
  expect(checkAnswer(t, t.answer).ok).toBe(true);
}

describe('🧠 How a Fly Learns — lesson', () => {
  it('is a Lab topic and a free tech node of its own branch, with a perk and the Worm Terrarium', () => {
    expect(TOPIC_BY_ID.neuro).toBe(NEURO_TOPIC);
    const n = TECH_BY_ID.neuro;
    expect(n).toMatchObject({ title: 'How a Fly Learns', icon: '🧠', branch: 'neuro', topic: 'neuro', cost: 0, requires: [], unlocks: ['terrarium'] });
    expect(n.perk).toMatch(/Neuro Lab/);
    expect(neuroText('wormcase', { stars: 3, first: true, why: 'first', left: 5 })).toMatch(/Worm Lab.*\+3/);
    expect(TOPIC_NODE.neuro).toBe('neuro');
  });
  it('uses the real FlyWire numbers', () => {
    const text = NEURO_TOPIC.lesson.map(l => `${l.concept} ${l.realLife}`).join(' ');
    for (const s of ['138,639', '5,177', '96', '307', '16', 'APL', 'τ = 1.5 s', 'Lin et al. 2014', 'Tully & Quinn']) expect(text).toContain(s);
    expect(FLY.kcActive / FLY.kc).toBeCloseTo(0.05, 2); // 258 of 5,177 ≈ 5%
  });
  it("every lesson picture has a Molly's challenge that its slider can solve", () => {
    for (const part of NEURO_TOPIC.lesson) {
      const g = exploreGoal(part.sim, part.simParams);
      expect(g, part.simCaption).not.toBeNull();
    }
    expect(exploreGoal('neuro', { mode: 0, target: 5 })!.ok(5)).toBe(true);
    expect(exploreGoal('neuro', { mode: 1 })!.ok(3)).toBe(false); // 0.125 is not below 0.1
    expect(exploreGoal('neuro', { mode: 2 })!.ok(2)).toBe(true);
    expect(Math.exp(-2 / 1.5)).toBeGreaterThanOrEqual(0.25); expect(Math.exp(-2.5 / 1.5)).toBeLessThan(0.25);
  });
  for (const level of levels) {
    it(`level ${level}: 300+ random tasks are correct, finite, sensible and have units`, () => {
      let n = 0;
      for (let seed = 1; seed <= 60; seed++) for (const t of allTasks('neuro', level, seed)) { sensible(t); n++; }
      for (let seed = 1; seed <= 100; seed++) { sensible(makeTask('neuro', level, seed)); n++; }
      expect(n).toBeGreaterThanOrEqual(300);
    });
    it(`level ${level}: at least 1 in 3 tasks makes you think (predict, find the mistake, order, design)`, () => {
      const all = allTasks('neuro', level, 5);
      expect(all.filter(isConceptual).length / all.length).toBeGreaterThanOrEqual(1 / 3);
      expect(calcTasks('neuro', level, 5).length).toBeGreaterThanOrEqual(3);
    });
  }
  it('the Cadet level has the three kinds of task asked for: percent of 100, reflex or learning, a T-maze tally', () => {
    const prompts = Array.from({ length: 40 }, (_, s) => allTasks('neuro', 0, s + 1)).flat().map(t => t.prompt).join('\n');
    expect(prompts).toMatch(/out of every 100/); expect(prompts).toMatch(/reflex or something it learned/); expect(prompts).toMatch(/T-maze test/);
  });
  it('the training-round design check follows the real protocol', () => {
    const p = { mode: 2, tau: 1.5, cs: 4, pulse: 1, leak: 5, build: 50, maxGap: 8 };
    expect(checkDesign('trainProtocol', p, [6, 2]).ok).toBe(true); // Molly's Neuro Lab: 6 s air, dopamine at 2 s
    expect(checkDesign('trainProtocol', p, [1, 2]).notes.join(' ')).toMatch(/More clean air/);
    expect(checkDesign('trainProtocol', p, [6, 0.5]).notes.join(' ')).toMatch(/later/);
    expect(checkDesign('trainProtocol', p, [6, 3.5]).notes.join(' ')).toMatch(/earlier/);
  });
});

describe('🪰 Neuro Lab → Molly Stars rules', () => {
  const fresh = (): NeuroState => ({ kinds: [], day: '2026-11-21', stars: 0, n: 0 });
  it('firsts pay once per kind (never capped); repeats need the research and stop at the daily cap', () => {
    const S = fresh();
    for (const k of NEURO_KINDS) expect(neuroAward(S, k, false, '2026-11-21')).toMatchObject({ stars: NEURO_FIRST_STARS, first: true });
    expect(neuroAward(S, 'reflex', false, '2026-11-21')).toMatchObject({ stars: 0, why: 'research' });
    const paid = Array.from({ length: 8 }, () => neuroAward(S, 'memory', true, '2026-11-21').stars);
    expect(paid.reduce((a, b) => a + b, 0)).toBe(NEURO_DAILY_CAP);
    expect(neuroAward(S, 'tmaze', true, '2026-11-21')).toMatchObject({ stars: 0, why: 'cap', left: 0 });
    expect(neuroAward(S, 'tmaze', true, '2026-11-22')).toMatchObject({ stars: 1, why: 'repeat', left: NEURO_DAILY_CAP - 1 }); // a new day
    expect(S.kinds).toEqual([...NEURO_KINDS]);
    expect(S.n).toBe(NEURO_KINDS.length + 1 + 8 + 2);
    for (const why of ['first', 'repeat', 'cap', 'research'] as const) expect(neuroText('apl', { stars: 1, first: why === 'first', why, left: 2 })).toMatch(/Neuro Lab/);
    expect(neuroText('wormcase', { stars: 3, first: true, why: 'first', left: 5 })).toMatch(/Worm Lab.*\+3/);
  });
  it('the client message is validated', () => {
    expect(parseClientMsg('{"t":"neuro","kind":"tmaze","ts":1763750000000}')).toEqual({ t: 'neuro', kind: 'tmaze', ts: 1763750000000 });
    expect(parseClientMsg('{"t":"neuro","kind":"opto"}')).toEqual({ t: 'neuro', kind: 'opto' });
    for (const bad of ['{"t":"neuro","kind":"stars"}', '{"t":"neuro"}', '{"t":"neuro","kind":"memory","ts":-1}', '{"t":"neuro","kind":"memory","ts":"x"}', '{"t":"neuro","kind":"__proto__"}'])
      expect(parseClientMsg(bad)).toBeNull();
  });
  it('BroadcastChannel messages from the other tab are validated too', () => {
    expect(parseNeuroBus({ t: 'neuroAch', kind: 'apl', ts: 5 })).toEqual({ t: 'neuroAch', kind: 'apl', ts: 5 });
    expect(parseNeuroBus({ t: 'neuroAch', kind: 'apl' })).toBeNull();
    expect(parseNeuroBus({ t: 'neuroAch', kind: 'hack', ts: 5 })).toBeNull();
    expect(parseNeuroBus({ t: 'neuroPong', ready: 'yes' })).toEqual({ t: 'neuroPong', ready: false, little: false });
    // R7: only a real boolean true makes a little path; anything else is the full lab
    expect(parseNeuroBus({ t: 'neuroPong', ready: true, little: true })).toEqual({ t: 'neuroPong', ready: true, little: true });
    for (const bad of ['true', 1, 'yes', null, {}, [], undefined]) expect((parseNeuroBus({ t: 'neuroPong', ready: true, little: bad }) as { little: boolean }).little).toBe(false);
    expect(parseNeuroBus({ t: 'neuroStars', kind: 'opto', stars: 3, first: true, text: 'x'.repeat(999) })?.t).toBe('neuroStars');
    expect((parseNeuroBus({ t: 'neuroStars', kind: 'opto', stars: 3, first: true, text: 'x'.repeat(999) }) as { text: string }).text.length).toBe(300);
    for (const bad of [null, 1, 'neuroPing', {}, { t: 'other' }]) expect(parseNeuroBus(bad)).toBeNull();
  });
});
