// Regression tests for the Institute bug hunt: pictures, captions and answer checks must tell the same story.
import { describe, expect, it } from 'vitest';
import { lessonSlider } from '../../client/src/ui/sims';
import { arcadeSet, arcadeText } from '../../shared/arcade';
import type { Placed } from '../../shared/buildings';
import { rocketLevel } from '../../shared/levels';
import { exploreGoal } from '../../shared/learning/explore';
import { cannonHit, heatIce, heatSteps } from '../../shared/learning/physics';
import { allTasks, calcTasks, checkAnswer, solution, stepHint } from '../../shared/learning/tasks';
import { TOPICS } from '../../shared/learning/topics';
import { PUZZLES, TRIZ_CALC, TRIZ_THINK } from '../../shared/learning/triz';
import { tuneTask } from '../../shared/learning/tune';
import type { Level, Task } from '../../shared/learning/types';
import { SHIELD_MULT } from '../../shared/teamplay';

const levels: Level[] = [0, 1, 2];
const mk = (id: number, type: string, x: number, z: number, extra: Partial<Placed> = {}): Placed => ({ id, type: type as any, x, z, rot: 0, owner: 'a', powered: true, ...extra });
const texts = (t: Task) => [t.prompt, t.hint, stepHint(t), ...solution(t), ...(t.kind === 'choice' ? t.choices : []), ...(t.kind === 'mistake' ? t.work : []), ...(t.kind === 'order' ? t.items : []), ...(t.mistakes ?? []).map(m => m.why)];

describe('🔧 tuning tasks use the real base', () => {
  it('greenhouse: when two needs tie for the smallest, each of them is a right answer — and only those', () => {
    const g = mk(1, 'greenhouse', 0, 0);
    const tie = tuneTask(g, [g], 0, { ice: 0 })!; // no pump, no dome: water half, CO₂ half
    expect(tie.kind).toBe('choice');
    expect(checkAnswer(tie, 1).ok).toBe(true);
    expect(checkAnswer(tie, 2).ok).toBe(true);
    expect(checkAnswer(tie, 0).ok).toBe(false);
    expect(tie.prompt).toMatch(/either one is right/);
    expect(tie.steps.join(' ')).toMatch(/water and .*CO₂ are both the smallest/);
    const water = [g, mk(2, 'habitat', 3, 0)], co2 = [g, mk(3, 'pump', 3, 0)];
    const w = tuneTask(g, water, 0, { ice: 0 })!, c = tuneTask(g, co2, 0, { ice: 0 })!;
    expect([0, 1, 2].map(i => checkAnswer(w, i).ok)).toEqual([false, true, false]);
    expect([0, 1, 2].map(i => checkAnswer(c, i).ok)).toEqual([false, false, true]);
    expect(w.prompt).not.toMatch(/tie/);
    const dark = { ...g, powered: false };
    expect([0, 1, 2].map(i => checkAnswer(tuneTask(dark, [dark], 0, { ice: 0 })!, i).ok)).toEqual([true, false, false]);
  });
  it('oxygen: the goal is the Oxygen stage of the team\'s rocket level, and a full stage never asks for "0 more"', () => {
    for (let n = 1; n <= 7; n++) {
      const goal = rocketLevel(n).oxygenPoints;
      for (let k = 1; k <= 40; k++) {
        const gens = Array.from({ length: k }, (_, i) => mk(i + 1, 'oxygen', i, 0));
        const t = tuneTask(gens[0], gens, 1, { ice: 0, oxygenGoal: goal })!;
        expect(t.prompt).toContain(`full at ${goal} points`);
        expect(t.answer as number).toBeGreaterThan(0);
        if (k * 5 < goal) expect(t.answer).toBe(Math.ceil((goal - k * 5) / 5)); else { expect(t.answer).toBe(goal / 5); expect(t.prompt).not.toMatch(/MORE/); }
        expect(texts(t).join(' ')).not.toMatch(/−\d+ points|-\d+ points| 0 points missing/);
        expect(checkAnswer(t, t.answer).ok).toBe(true);
      }
    }
    expect(rocketLevel(2).oxygenPoints).toBe(40); // level 2 is not 25 any more
  });
});

describe('🔥 heat: ice stops at 0 °C while it melts', () => {
  it('energy numbers', () => {
    expect(heatIce(-10, 2, 21)).toEqual({ temp: -5, melted: 0 });
    expect(heatIce(-10, 2, 42)).toEqual({ temp: 0, melted: 0 });
    expect(heatIce(-10, 1, 21 + 167)).toEqual({ temp: 0, melted: 0.5 });
    expect(heatIce(-10, 1, 355)).toEqual({ temp: 0, melted: 1 });
    expect(heatIce(-10, 1, 355 + 42).temp).toBeCloseTo(10, 9);
    // the Cadet heater: 30 steps on 1 kg of ice at −6 °C never show +24 °C
    for (let v = 0; v <= 30; v++) { const s = heatIce(-6, 1, heatSteps(1, v)); expect(s.temp).toBeCloseTo(Math.min(0, -6 + v), 9); expect(s.melted).toBeCloseTo(Math.max(0, ((v - 6) * 2.1) / 334), 9); }
    for (let e = 0; e <= 1200; e += 0.5) { const s = heatIce(-20, 3, e); if (s.melted < 1) expect(s.temp).toBeLessThanOrEqual(0); if (s.temp < 0) expect(s.melted).toBe(0); }
  });
  it('every lesson challenge can be solved with the lesson\'s own slider; the heat and dome lessons have one', () => {
    for (const topic of TOPICS) for (const level of levels) {
      const part = topic.lesson[level], goal = exploreGoal(part.sim, part.simParams);
      if (!goal) continue;
      const cfg = lessonSlider(part.sim, part.simParams);
      const hits: number[] = [];
      for (let v = cfg.min; v <= cfg.max + 1e-9; v += cfg.step) if (goal.ok(Math.round(v * 100) / 100)) hits.push(v);
      expect(hits.length, `${topic.id} ${level}: ${goal.ask}`).toBeGreaterThan(0);
      expect(`${goal.ask} ${goal.done(hits[0])}`).not.toMatch(/undefined|NaN/);
    }
    const heat = TOPICS.find(t => t.id === 'heat')!, area = TOPICS.find(t => t.id === 'area')!;
    for (const level of levels) expect(exploreGoal('thermo', heat.lesson[level].simParams), `heat ${level}`).not.toBeNull();
    expect(lessonSlider('thermo', heat.lesson[1].simParams).unit).toBe('kJ');
    expect(exploreGoal('thermo', heat.lesson[1].simParams)!.ok(42)).toBe(true);  // 2 kg × 2.1 × 10 °C
    expect(exploreGoal('thermo', heat.lesson[2].simParams)!.ok(355)).toBe(true); // 21 kJ to warm + 334 kJ to melt
    // Scientist Area: the caption talks about a radius, so the picture is a dome with a radius slider
    expect(area.lesson[2].simParams.dome).toBe(1);
    expect(area.lesson[2].simCaption).toMatch(/radius/);
    expect(lessonSlider('area', area.lesson[2].simParams).label).toMatch(/radius/i);
    expect(exploreGoal('area', area.lesson[2].simParams)!.ok(7)).toBe(true); // ⅔π·7³ ≈ 718 ≥ 600 > ⅔π·6³ ≈ 452
    expect(exploreGoal('area', area.lesson[2].simParams)!.ok(6)).toBe(false);
  });
});

describe('🎯 cannon: the answer check is the picture\'s HIT rule', () => {
  it('every slider angle: right exactly when the picture says HIT', () => {
    let n = 0, wide = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const t = allTasks('motion', 2, seed)[0];
      if (t.kind !== 'slider' || t.sim !== 'cannon') throw new Error('motion.2.0 is the cannon task');
      const p = t.params as { speed: number; g: number; target: number };
      for (let a = t.min; a <= t.max; a += t.step) { const hit = cannonHit(p, a); expect(checkAnswer(t, a).ok, `${JSON.stringify(p)} at ${a}°`).toBe(hit); n++; if (hit && Math.abs(a - (t.answer as number)) > 1.5 && Math.abs(a - t.alt![0]) > 1.5) wide++; }
      expect(checkAnswer(t, t.answer).ok).toBe(true); expect(checkAnswer(t, t.alt![0]).ok).toBe(true);
      expect(checkAnswer(t, 5).ok).toBe(false); expect(checkAnswer(t, 85).ok).toBe(false);
    }
    expect(n).toBeGreaterThan(60_000);
    expect(wide, 'angles the picture shows as HIT but the old ±1.5° rule refused').toBeGreaterThan(0);
  });
  it('the "two angles" design task uses the same rule', () => {
    for (let seed = 1; seed <= 200; seed++) for (const t of allTasks('motion', 2, seed)) if (t.kind === 'design' && t.check === 'aimPair') {
      const p = t.params as { speed: number; g: number; target: number };
      for (let a = 5; a < 45; a += 0.5) for (const b of [90 - a, 80, 50]) expect(checkAnswer(t, [a, b]).ok).toBe(cannonHit(p, a) && cannonHit(p, b));
    }
  });
});

describe('💡 TRIZ sentences are written, not glued', () => {
  it('every puzzle through every generator reads as a sentence', () => {
    for (let pi = 0; pi < PUZZLES.length; pi++) {
      const p = PUZZLES[pi];
      for (const s of [p.story, p.want, p.trouble, p.fight, p.ideal, p.idea, p.compromise]) expect(s.length).toBeGreaterThan(8);
      expect(p.story).toMatch(/ — but .*\.$/); expect(p.fight).toMatch(/ vs /);
      for (const s of [p.want, p.trouble, p.fight, p.ideal]) expect(s).not.toMatch(/[.!?]$/);
      const rng = () => { let first = true; return () => { if (first) { first = false; return (pi + 0.5) / PUZZLES.length; } return 0.37; }; };
      for (const G of [TRIZ_CALC, TRIZ_THINK]) for (const level of levels) for (const g of G[level]) {
        const all = texts(g(rng(), level)).join(' ⏎ ');
        expect(all).not.toMatch(/\bnot not\b|AND not|we want it [A-Z]{2}|we want it to|not so it|undefined|\.\.|: \./);
      }
    }
  });
});

describe('small wording fixes', () => {
  it('arcade: a question that already asks is not asked twice', () => {
    expect(arcadeText('7 × 8')).toBe('7 × 8 = ?');
    expect(arcadeText('3 × 200 W = ? W')).toBe('3 × 200 W = ? W');
    for (const level of levels) for (let seed = 1; seed <= 50; seed++) for (const q of arcadeSet(level, seed)) expect(arcadeText(q.q).match(/\?/g)!.length, q.q).toBe(1);
  });
  it('Engineer Oxygen: the balance task shows its equation (also in the lesson example and the library)', () => {
    expect(calcTasks('oxygen', 1, 7)[0].prompt).toMatch(/Balance the equation .+ → .+:/);
    for (let seed = 1; seed <= 60; seed++) { const t = allTasks('oxygen', 1, seed)[0]; if (t.kind !== 'tiles' || !t.equation) throw new Error('oxygen.1.0 is the balance task'); expect(t.prompt).toContain(`${t.equation.left.join(' + ')} → ${t.equation.right.join(' + ')}`); }
  });
  it('a design with nothing set is never "So close!"; Cadet floors talk about squares', () => {
    let designs = 0, floors = 0;
    for (const topic of TOPICS) for (const level of levels) for (let seed = 1; seed <= 60; seed++) for (const t of allTasks(topic.id, level, seed)) {
      if (t.kind !== 'design') continue;
      designs++;
      const r = checkAnswer(t, t.sliders.map(s => s.min));
      expect(r.ok).toBe(false); expect(r.close, t.prompt).toBe(false);
      if (t.check === 'floorPlan' && level === 0) {
        floors++;
        for (const v of [[1, 1], [12, 12], [1, 12], [2, 3]]) { const why = checkAnswer(t, v).why ?? ''; expect(why).not.toMatch(/m²| m\b/); if (why) expect(why).toMatch(/squares/); }
      }
      if (t.check === 'floorPlan' && level === 1) expect(checkAnswer(t, [1, 1]).why).toMatch(/m²/);
    }
    expect(designs).toBeGreaterThan(100); expect(floors).toBeGreaterThan(10);
  });
  it('one panel, one fly; the ×2 fund is called a practice fund (the real shield fund is not ×2)', () => {
    expect(SHIELD_MULT).not.toBe(2);
    for (const topic of TOPICS) for (const level of levels) for (let seed = 1; seed <= 300; seed++) for (const t of allTasks(topic.id, level, seed)) {
      const all = texts(t).join(' ⏎ ');
      expect(all, t.gen).not.toMatch(/\b1 (flies|panels|batteries|generators|machines|scouts|pairs|pairings|coins each)\b/);
      if (topic.id === 'teams' && level === 0 && /doubles|DOUBLES|doubled/i.test(t.prompt)) expect(t.prompt, t.gen).toMatch(/practice/i);
      if (topic.id === 'teams' && level === 0) expect(t.prompt).not.toMatch(/Meteor Shield/);
    }
  });
});

describe('fuzz: thousands of seeds, the canonical answer is right and wrong answers are wrong', () => {
  for (const topic of TOPICS) it(`${topic.id}`, () => {
    let n = 0;
    for (const level of levels) for (let seed = 1; seed <= 1500; seed++) for (const t of allTasks(topic.id, level, seed * 7919 + level)) {
      n++;
      expect(checkAnswer(t, t.answer).ok, `${t.gen} seed ${seed}`).toBe(true);
      for (const a of t.alt ?? []) expect(checkAnswer(t, a).ok, t.gen).toBe(true);
      const bad: (number | number[])[] = [];
      if (t.kind === 'choice') bad.push(...t.choices.map((_, i) => i).filter(i => i !== t.answer && !(t.alt ?? []).includes(i)), -1, t.choices.length);
      else if (t.kind === 'mistake') bad.push(...t.work.map((_, i) => i).filter(i => i !== t.answer));
      else if (t.kind === 'order') bad.push([...(t.answer as number[])].reverse(), (t.answer as number[]).map((_, i) => i));
      else if (t.kind === 'design') bad.push(t.sliders.map(s => s.min), t.sliders.map(s => s.max), (t.answer as number[]).map(v => v + 1000));
      else if (t.kind === 'tiles') bad.push((t.answer as number[]).map(v => v + 1), (t.answer as number[]).map(() => 0));
      else if (t.kind === 'slider' && t.sim === 'cannon') bad.push(...[t.min, t.max, 45].filter(a => !cannonHit(t.params as any, a)));
      else { const a = t.answer as number; bad.push(a + 1000, -a - 7, a * 3 + 50, Number.NaN); }
      for (const b of bad) { if (Array.isArray(b) && Array.isArray(t.answer) && t.kind !== 'design' && b.every((v, i) => v === (t.answer as number[])[i])) continue; expect(checkAnswer(t, b as any).ok, `${t.gen} seed ${seed} wrong ${JSON.stringify(b)}: ${t.prompt}`).toBe(false); }
      for (const m of t.mistakes ?? []) expect(checkAnswer(t, m.value as any).ok, t.gen).toBe(false);
    }
    expect(n).toBeGreaterThan(4000);
  });
  it('tuning tasks on random bases', () => {
    let s = 12345; const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    const types = ['solar', 'battery', 'oxygen', 'pump', 'greenhouse', 'turret', 'mine', 'fuelplant', 'habitat', 'pad'];
    let n = 0;
    for (let k = 0; k < 3000; k++) {
      const mods = Array.from({ length: 2 + Math.floor(r() * 10) }, (_, i) => mk(i + 1, types[Math.floor(r() * types.length)], Math.round(r() * 30), Math.round(r() * 30), { powered: r() < 0.8 }));
      const res = { ice: Math.floor(r() * 30), oxygenGoal: rocketLevel(1 + Math.floor(r() * 6)).oxygenPoints };
      for (const m of mods) {
        const t = tuneTask(m, mods, Math.floor(r() * 3) as Level, res, r() < 0.3);
        if (!t) continue;
        n++;
        expect(texts(t).join(' ')).not.toMatch(/undefined|NaN|Infinity/);
        expect(checkAnswer(t, t.answer).ok, t.prompt).toBe(true);
        for (const a of t.alt ?? []) expect(checkAnswer(t, a).ok).toBe(true);
        if (t.kind === 'choice') { const right = [t.answer as number, ...(t.alt ?? [])]; for (let i = 0; i < t.choices.length; i++) expect(checkAnswer(t, i).ok, t.prompt).toBe(right.includes(i)); expect(right.length).toBeLessThan(t.choices.length); }
        else expect(checkAnswer(t, (t.answer as number) + 1000).ok).toBe(false);
        if (t.gen === 'tune-oxygen' || t.gen === 'tune-solar' || t.gen === 'tune-battery') expect(t.answer as number).toBeGreaterThan(0);
      }
    }
    expect(n).toBeGreaterThan(5000);
  });
});
