// Independent check of the TypeScript engine against the AUTHORS' Brian2 model
// (philshiu/Drosophila_brain_model, model.py, Brian2 2.11, FlyWire v783), run by
// /home/claude/work/brian2_ref.py on 2026-11-21: sugar GRNs at 100 Hz, 1 s, 4 trials.
import { beforeAll, expect, test } from 'vitest';
import { Brain, type Graph } from '../../client/src/neuro/engine';
import type { NeuronTable } from '../../client/src/neuro/neurons';
import ref from './brian2_783_sugar100.json';
import { loadConnectome, loadNeurons } from './data';

let g: Graph, nr: NeuronTable;
beforeAll(() => { g = loadConnectome(); nr = loadNeurons(); });

function pearson(a: number[], b: number[]) {
  const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { const da = a[i] - ma, db = b[i] - mb; sab += da * db; saa += da * da; sbb += db * db; }
  return sab / Math.sqrt(saa * sbb);
}

test('TS engine reproduces the Brian2 reference model (sugar 100 Hz, v783)', () => {
  const stim = nr.select({ ids: ref.stim });
  expect(stim.length).toBe(ref.stim.length);
  const T = 24, counts = new Float64Array(g.N);
  for (let t = 0; t < T; t++) {
    const b = new Brain(g, {}, 1000 + t);
    b.setStim(stim, ref.hz);
    b.run(1000);
    for (let i = 0; i < g.N; i++) counts[i] += b.spikeCount[i];
  }
  const refC = ref.counts_per_trial as Record<string, number>;
  const ids = new Set<string>(Object.keys(refC));
  for (let i = 0; i < g.N; i++) if (counts[i] > 0) ids.add(nr.ids[i]);
  const stimIds = new Set(ref.stim);
  const a: number[] = [], b: number[] = [];
  for (const id of ids) {
    if (stimIds.has(id)) continue; // driven neurons are trivially equal
    const i = nr.idToIndex.get(id);
    a.push(refC[id] ?? 0); b.push(i === undefined ? 0 : counts[i] / T);
  }
  const r = pearson(a, b);
  const mn9 = nr.select({ types: ['CB0701'] });
  const mn9Ref = mn9.reduce((s, i) => s + (refC[nr.ids[i]] ?? 0), 0) / mn9.length;
  const mn9Ts = mn9.reduce((s, i) => s + counts[i] / T, 0) / mn9.length;
  console.log(`Brian2 vs TS: neurons ${a.length}, Pearson r = ${r.toFixed(4)}, MN9 ${mn9Ref.toFixed(1)} vs ${mn9Ts.toFixed(1)} Hz`);
  expect(r).toBeGreaterThan(0.97);
  expect(Math.abs(mn9Ts - mn9Ref) / mn9Ref).toBeLessThan(0.2);
});
