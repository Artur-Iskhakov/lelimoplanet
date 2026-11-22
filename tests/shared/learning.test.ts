import { describe, expect, it } from 'vitest';
import { sideAtoms } from '../../shared/learning/chem';
import { allTasks, checkAnswer, isConceptual, makeTask, toView } from '../../shared/learning/tasks';
import { checkDesign } from '../../shared/learning/design';
import { TOPICS } from '../../shared/learning/topics';
import type { Level, Task } from '../../shared/learning/types';

const levels: Level[] = [0, 1, 2];

function valid(t: Task) {
  expect(t.prompt.length).toBeGreaterThan(10);
  expect(t.steps.length).toBeGreaterThan(0);
  expect(t.hint.length).toBeGreaterThan(5);
  const ans = Array.isArray(t.answer) ? t.answer : [t.answer];
  for (const a of ans) expect(Number.isFinite(a)).toBe(true);
  if (t.kind === 'slider') { for (const a of [t.answer as number, ...(t.alt ?? [])]) { expect(a).toBeGreaterThanOrEqual(t.min); expect(a).toBeLessThanOrEqual(t.max); } }
  if (t.kind === 'tiles') { expect((t.answer as number[]).length).toBe(t.labels.length); for (const a of t.answer as number[]) { expect(Number.isInteger(a)).toBe(true); expect(a).toBeLessThanOrEqual(t.max); expect(a).toBeGreaterThanOrEqual(0); } }
  if (t.kind === 'tiles' && t.equation) { const a = t.answer as number[], n = t.equation.left.length; expect(sideAtoms(t.equation.left, a.slice(0, n))).toEqual(sideAtoms(t.equation.right, a.slice(n))); }
  const texts = [t.prompt, t.hint, ...t.steps, ...(t.kind === 'choice' ? t.choices : []), ...(t.kind === 'mistake' ? t.work : []), ...(t.kind === 'order' ? t.items : []), ...(t.mistakes ?? []).map(m => m.why)];
  for (const x of texts) { expect(x).not.toMatch(/undefined|NaN|Infinity|\[object/); }
  if (t.kind === 'mistake') { expect(Number.isInteger(t.answer)).toBe(true); expect(t.answer as number).toBeLessThan(t.work.length); }
  if (t.kind === 'order') { const a = t.answer as number[]; expect([...a].sort((x, y) => x - y)).toEqual(t.items.map((_, i) => i)); expect(a.some((v, i) => v !== i)).toBe(true); }
  if (t.kind === 'design') { expect(checkDesign(t.check, t.params, t.answer as number[]).ok).toBe(true); for (const [i, sl] of t.sliders.entries()) { expect((t.answer as number[])[i]).toBeGreaterThanOrEqual(sl.min); expect((t.answer as number[])[i]).toBeLessThanOrEqual(sl.max); } }
  for (const m of t.mistakes ?? []) { const r = checkAnswer(t, m.value as any); expect(r.ok, `a typical mistake equals the answer: ${t.prompt}`).toBe(false); expect(r.why).toBe(m.why); }
  if (t.kind === 'choice' && t.prompt.includes('LIMITING FACTOR')) { const p = t.params!; const vals = [p.light, p.water, p.co2]; expect(vals.filter(x => x === Math.min(...vals)).length, 'only one limiting factor').toBe(1); }
  if (t.kind === 'design' && t.check === 'aimPair') { const [a, b] = t.answer as number[]; expect(checkDesign('aimPair', t.params, [a, a + 2]).ok).toBe(false); expect(checkDesign('aimPair', t.params, [b, a]).ok).toBe(true); }
  if (t.kind === 'choice') { expect(Number.isInteger(t.answer)).toBe(true); expect(t.answer as number).toBeLessThan(t.choices.length); }
  if (t.level === 0 && (t.kind === 'number' || t.kind === 'slider')) expect(Number.isInteger(t.answer)).toBe(true); // Cadets get whole numbers
  expect(checkAnswer(t, t.answer).ok).toBe(true);
  for (const a of t.alt ?? []) expect(checkAnswer(t, a).ok).toBe(true);
  const wrong = Array.isArray(t.answer) ? t.answer.map(v => v + (t.kind === 'design' ? 1000 : 1)) : (t.answer as number) + 1000;
  expect(checkAnswer(t, wrong as any).ok).toBe(false);
  const v = toView(t, 7) as any;
  expect(v.answer).toBeUndefined(); expect(v.steps).toBeUndefined(); expect(v.tid).toBe(7);
}

describe('learning content', () => {
  it('every topic has 3 lessons with text, formula parts and a picture', () => {
    expect(TOPICS.length).toBe(9);
    for (const t of TOPICS) for (const l of t.lesson) { expect(l.concept.length).toBeGreaterThan(40); expect(l.parts.length).toBeGreaterThan(0); expect(l.realLife.length).toBeGreaterThan(5); }
  });
  for (const topic of TOPICS) for (const level of levels) {
    it(`${topic.id} level ${level}: 300 random tasks are valid and self-consistent`, () => {
      for (let seed = 1; seed <= 100; seed++) for (const t of allTasks(topic.id, level, seed)) valid(t);
      for (let seed = 1; seed <= 100; seed++) valid(makeTask(topic.id, level, seed));
    });
  }
  it('every topic and level has thinking tasks, and makeTask avoids repeats', () => {
    for (const topic of TOPICS) for (const level of levels) {
      const all = allTasks(topic.id, level, 3);
      expect(all.filter(isConceptual).length).toBeGreaterThanOrEqual(2);
      let last: string[] = [];
      for (let s = 1; s <= 30; s++) { const t = makeTask(topic.id, level, s, { avoid: last }); expect(last).not.toContain(t.gen); last = [t.gen!, ...last].slice(0, 2); }
      const c = makeTask(topic.id, level, 9, { prefer: 'concept' }); expect(isConceptual(c)).toBe(true);
    }
  });
  it('task mix is mostly interactive', () => {
    const kinds: Record<string, number> = {};
    for (const topic of TOPICS) for (const level of levels) for (let s = 1; s <= 200; s++) { const k = makeTask(topic.id, level, s).kind; kinds[k] = (kinds[k] ?? 0) + 1; }
    const total = Object.values(kinds).reduce((a, b) => a + b, 0);
    const interactive = ((kinds.slider ?? 0) + (kinds.tiles ?? 0) + (kinds.design ?? 0) + (kinds.mistake ?? 0) + (kinds.order ?? 0)) / total;
    expect(interactive).toBeGreaterThan(0.6);
    expect((kinds.number ?? 0) / total).toBeLessThan(0.3);
  });
  it('spot checks of the science', () => {
    // 2H2O -> 2H2 + O2: 36 g water gives 32 g oxygen
    const ox = allTasks('oxygen', 2, 3)[0]; expect(ox.prompt).toMatch(/g of water/);
    const m = Number(ox.prompt.match(/splitting (\d+) g/)![1]); expect(ox.answer).toBeCloseTo((m * 32) / 36, 5);
    // projectile: the alternative angle is 90 - θ
    const c = allTasks('motion', 2, 5)[0]; expect((c.alt ?? [])[0]).toBe(90 - (c.answer as number));
  });
});
