// End-to-end: the REAL brain (L1 spiking whole brain + L2 mushroom body) drives the REAL World and
// ExperimentRunner, exactly like the page does (sense → brain → motor → body). Slow (~1–2 min), so it
// runs only with LEO_SLOW=1:  LEO_SLOW=1 npx vitest run tests/neuro/closedloop.test.ts
import { beforeAll, expect, test } from 'vitest';
import { ExperimentRunner, mergeReinforce, type GoalKind } from '../../client/src/neuro/experiments';
import type { OdorId } from '../../client/src/neuro/odors';
import { NeuroSim } from '../../client/src/neuro/sim';
import type { MBData, MotorKey } from '../../client/src/neuro/types';
import { World } from '../../client/src/neuro/world';
import { loadConnectome, loadMB, loadNeurons } from './data';

const slow = process.env.LEO_SLOW === '1';
let graph: ReturnType<typeof loadConnectome>, neurons: ReturnType<typeof loadNeurons>, mbData: MBData;
beforeAll(() => { if (!slow) return; graph = loadConnectome(); neurons = loadNeurons(); mbData = loadMB(); });

function run(goal: GoalKind, seed: number, maxSecs: number) {
  const sim = new NeuroSim(graph, neurons, mbData, seed);
  const w = new World({ seed, glomeruli: mbData.glomeruli });
  const r = new ExperimentRunner();
  r.start(goal, { seed, coach: true }); // the auto-coach protocol (the page defaults to coach OFF for conditioning: the child presses)
  const byOdor: Partial<Record<OdorId, number>> = {};
  let motor = {} as Record<MotorKey, number>, valence = 0, lastProbe = -1e9, mbFrame = null as ReturnType<NeuroSim['takeFrame']>['mb'] | null;
  const dt = 33, t0 = Date.now();
  let steps = 0;
  for (; steps < (maxSecs * 1000) / dt && !r.state().done; steps++) {
    w.update(dt, motor, { valence, byOdor });
    const s = w.sense();
    const manual = { pam: 0, ppl1: 0 };
    const re = mergeReinforce(r.tick(dt, w, mbFrame as any, manual), manual);
    sim.setSense(w.spikingFull(s), Float32Array.from(s.odorMean), re);
    sim.advance(dt);
    const f = sim.takeFrame();
    motor = f.motor; valence = f.mb.valence; mbFrame = f.mb;
    if (w.simT - lastProbe > 400) { lastProbe = w.simT; for (const id of w.odorIdsInPlay()) byOdor[id] = sim.probe(w.probeVector(id)).valence; }
    r.drainNarration();
  }
  return { st: r.state(), byOdor, wallS: (Date.now() - t0) / 1000, simS: (steps * dt) / 1000 };
}

test.skipIf(!slow)('conditionOdor with the real brain: the fly learns Blue = treat', () => {
  const { st, byOdor, wallS, simS } = run('conditionOdor', 3, 420);
  const base = st.curve.filter(p => p.phase === 'baseline'), testP = st.curve.filter(p => p.phase === 'test');
  console.log(`conditionOdor: done=${st.done} PI=${st.pi?.toFixed(2)} baseline=${base.map(p => p.value.toFixed(2)).join(',')} byOdor=${JSON.stringify(byOdor)} sim ${simS.toFixed(0)} s in ${wallS.toFixed(0)} s wall`);
  expect(st.done).toBe(true);
  expect(base.length).toBeGreaterThanOrEqual(1); // 2 naive trials (a trial without a choice adds no point)
  expect(testP.length).toBeGreaterThanOrEqual(5); // 6 test trials
  expect(byOdor.blue ?? 0).toBeGreaterThan(0.3);
  expect(Math.abs(byOdor.orange ?? 0)).toBeLessThan(0.3);
  expect(st.pi ?? 0).toBeGreaterThan(0.3);
}, 600_000);

test.skipIf(!slow)('robust over seeds: naive ≈ chance, trained PI > 0, avoidOdor PI < 0', () => {
  let naive = 0, nNaive = 0, goodC = 0, goodA = 0, sumC = 0, sumA = 0, wrongC = 0, wrongA = 0;
  // 12 flies; the kid-length protocol has only 6 test choices per fly, so a single fly's PI moves in steps of 0.33
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13];
  for (const seed of seeds) {
    const c = run('conditionOdor', seed, 420), a = run('avoidOdor', seed, 420);
    const base = c.st.curve.filter(p => p.phase === 'baseline');
    const nb = base.length; // running PI → recover choices from the last value
    if (nb) { naive += base[nb - 1].value * nb; nNaive += nb; }
    if ((c.st.pi ?? 0) > 0) goodC++;
    if ((a.st.pi ?? 0) < 0) goodA++;
    if ((c.st.pi ?? 0) < 0) wrongC++;
    if ((a.st.pi ?? 0) > 0) wrongA++;
    sumC += c.st.pi ?? 0; sumA += a.st.pi ?? 0;
    console.log(`seed ${seed}: cond PI ${c.st.pi?.toFixed(2)} (blue ${c.byOdor.blue?.toFixed(2)}, orange ${c.byOdor.orange?.toFixed(2)}) | avoid PI ${a.st.pi?.toFixed(2)} (orange ${a.byOdor.orange?.toFixed(2)}, blue ${a.byOdor.blue?.toFixed(2)}) | naive PI ${nb ? base[nb - 1].value.toFixed(2) : '-'}`);
  }
  console.log(`pooled naive PI ${(naive / Math.max(1, nNaive)).toFixed(2)} over ${nNaive} choices; mean PI conditioned ${(sumC / seeds.length).toFixed(2)}, avoid ${(sumA / seeds.length).toFixed(2)}; right sign ${goodC}/${seeds.length} and ${goodA}/${seeds.length}, wrong sign ${wrongC} and ${wrongA}`);
  expect(Math.abs(naive / Math.max(1, nNaive))).toBeLessThan(0.35);
  expect(wrongC).toBe(0);
  expect(wrongA).toBeLessThanOrEqual(1);
  expect(goodC).toBeGreaterThanOrEqual(seeds.length - 2);
  expect(goodA).toBeGreaterThanOrEqual(seeds.length - 3);
  expect(sumC / seeds.length).toBeGreaterThan(0.4);
  expect(sumA / seeds.length).toBeLessThan(-0.3);
}, 600_000);

test.skipIf(!slow)('naive T-maze with the real brain, 16 seeds × 4 trials: no preference for an odour or a side', () => {
  const tally = { blue: 0, orange: 0, L: 0, R: 0, none: 0 };
  const t0 = Date.now();
  for (let seed = 1; seed <= 16; seed++) {
    // one fly per seed, tested 4 times in a row (like the runner: the World and the brain persist between trials)
    const sim = new NeuroSim(graph, neurons, mbData, 1000 + seed * 7);
    const w = new World({ seed: 1000 + seed * 7, glomeruli: mbData.glomeruli, layout: 'tmaze' });
    const byOdor: Partial<Record<OdorId, number>> = {};
    let motor = {} as Record<MotorKey, number>, valence = 0;
    for (let k = 0; k < 4; k++) {
      const blueLeft = (seed + k) % 2 === 0; // sides alternate
      w.setTMaze(blueLeft ? 'blue' : 'orange', blueLeft ? 'orange' : 'blue'); w.resetFly();
      const cursor = w.lastEventId;
      let choice: { side: string; odor: string } | null = null;
      for (let t = 0; t < 14_000 && !choice; t += 33) {
        w.update(33, motor, { valence, byOdor });
        const s = w.sense();
        sim.setSense(w.spikingFull(s), Float32Array.from(s.odorMean), { pam: 0, ppl1: 0 });
        sim.advance(33);
        const f = sim.takeFrame(); motor = f.motor; valence = f.mb.valence;
        for (const id of w.odorIdsInPlay()) byOdor[id] = sim.probe(w.probeVector(id)).valence;
        const ch = w.eventsSince(cursor).events.find(e => e.name === 'choice');
        if (ch) choice = { side: String(ch.data?.side), odor: String(ch.data?.odor) };
      }
      if (!choice) tally.none++;
      else { tally[choice.odor as 'blue' | 'orange']++; tally[choice.side as 'L' | 'R']++; }
    }
  }
  const n = tally.blue + tally.orange;
  console.log(`naive T-maze, 16 seeds × 4 trials: blue ${tally.blue}, orange ${tally.orange}, left ${tally.L}, right ${tally.R}, no choice ${tally.none}; PI ${((tally.blue - tally.orange) / Math.max(1, n)).toFixed(2)}, side index ${((tally.R - tally.L) / Math.max(1, n)).toFixed(2)} (${((Date.now() - t0) / 1000).toFixed(0)} s wall)`);
  expect(n).toBeGreaterThanOrEqual(48);
  expect(Math.abs(tally.blue - tally.orange) / n).toBeLessThan(0.3);
  expect(Math.abs(tally.L - tally.R) / n).toBeLessThan(0.3); // without world.ts course control: 7 left vs 25 right
}, 600_000);

test.skipIf(!slow)('findFood with the real brain: the fly reaches the sugar', () => {
  const { st, wallS, simS } = run('findFood', 4, 300);
  console.log(`findFood: done=${st.done} curve=${st.curve.map(p => `${p.ok ? '✓' : '✗'}${p.value?.toFixed?.(1)}`).join(' ')} sim ${simS.toFixed(0)} s in ${wallS.toFixed(0)} s wall`);
  expect(st.curve.filter(p => p.ok).length).toBeGreaterThanOrEqual(4);
}, 600_000);
