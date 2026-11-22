import { beforeAll, describe, expect, it } from 'vitest';
import { Brain, type Graph } from '../../client/src/neuro/engine';
import { MOTORS, SENSORS, DAN_PAM, DAN_PPL1, resolveCircuits } from '../../client/src/neuro/circuits';
import type { NeuronTable } from '../../client/src/neuro/neurons';
import { loadConnectome, loadNeurons } from './data';

let g: Graph;
let nr: NeuronTable;
let mn9: number[];

const meanRate = (b: Brain, idx: number[], ms: number): number => idx.reduce((s, i) => s + b.spikeCount[i], 0) / idx.length / (ms / 1000);

beforeAll(() => {
  g = loadConnectome();
  nr = loadNeurons();
  mn9 = nr.select(MOTORS.mn9.sel);
});

describe('L1 whole-brain LIF engine (port of FLY67)', () => {
  it('decodes the real connectome and neuron table', () => {
    expect(g.N).toBe(138639);
    expect(g.E).toBe(15091983);
    expect(g.rowptr[g.N]).toBe(g.E);
    expect(nr.N).toBe(g.N);
    expect(mn9.length).toBeGreaterThanOrEqual(2);
    const c = resolveCircuits(nr);
    expect(c.sensors.sugar.idx.length).toBe(29);
    expect(c.motors.gf.idx.length).toBeGreaterThanOrEqual(2);
    expect(c.motors.walkL.idx.length).toBeGreaterThan(0);
    expect(c.motors.turnR.idx.length).toBeGreaterThan(0);
  });

  it('dopamine neuron sets: PAM (307) and PPL1 (16)', () => {
    const pam = nr.select(DAN_PAM.sel);
    const ppl = nr.select(DAN_PPL1.sel);
    console.log(`DAN sets: PAM ${pam.length}, PPL1 ${ppl.length}`);
    expect(pam.length).toBe(307);
    expect(ppl.length).toBe(16);
    expect(nr.typeOf(pam[0]).startsWith('PAM')).toBe(true);
  });

  it('baseline: no input, no spikes', () => {
    const b = new Brain(g, {}, 1);
    expect(b.run(500)).toBe(0);
    expect(b.nActive).toBe(0);
  });

  it('sugar GRNs at 100 Hz for 1 s: MN9 fires at the rate the reference engine gives on this data (~51 Hz), several seeds', () => {
    // Reference value: FLY67's own engine.js on this v783 data (29 sugar GRNs, both hemispheres) gives 52.5 / 52.5 / 45.0 / 54.5 Hz
    // for these seeds (verified spike-for-spike against our port). The "68 Hz" of the FLY67 README is the v630 validation
    // with 21 right-side GRNs and a single MN9 cell; it is not reproducible on the v783 data shipped here.
    const sugar = nr.select(SENSORS.sugar.sel);
    const rates: number[] = [];
    for (const seed of [3, 11, 42, 777]) {
      const b = new Brain(g, {}, seed);
      b.setStim(sugar, 100);
      b.run(1000);
      rates.push(meanRate(b, mn9, 1000));
    }
    const mean = rates.reduce((a, b) => a + b, 0) / rates.length;
    console.log(`MN9 rate at sugar 100 Hz: ${rates.map((r) => r.toFixed(1)).join(', ')}; mean ${mean.toFixed(1)} Hz`);
    expect(mean).toBeGreaterThan(51 * 0.85);
    expect(mean).toBeLessThan(51 * 1.15);
    for (const r of rates) {
      expect(r).toBeGreaterThan(35);
      expect(r).toBeLessThan(70);
    }
  });

  it('looming detectors (LC4 + LPLC2) at 80 Hz make the Giant Fiber (DNp01) fire', () => {
    const loom = [...nr.select(SENSORS.loomL.sel), ...nr.select(SENSORS.loomR.sel)];
    const gf = nr.select(MOTORS.gf.sel);
    for (const seed of [1, 2]) {
      const b = new Brain(g, {}, seed);
      b.setStim(loom, 80);
      b.run(500);
      const rate = meanRate(b, gf, 500);
      console.log(`Giant Fiber rate under looming (seed ${seed}): ${rate.toFixed(1)} Hz`);
      expect(rate).toBeGreaterThan(5);
    }
  });

  it('silencing a neuron set cuts its output (Shiu et al. optogenetic silencing)', () => {
    const sugar = nr.select(SENSORS.sugar.sel);
    const b = new Brain(g, {}, 5);
    b.setStim(sugar, 100);
    b.setSilenced(sugar, true);
    b.run(500);
    expect(meanRate(b, mn9, 500)).toBeLessThan(1);
  });

  it('lazy integration is exact: identical spike counts to the full (non-lazy) reference for the same seed', () => {
    const sugar = nr.select(SENSORS.sugar.sel);
    const run = (lazy: boolean) => {
      const b = new Brain(g, { lazy }, 9);
      b.setStim(sugar, 100);
      b.run(60);
      return b.spikeCount.reduce((a, c) => a + c, 0);
    };
    const lazyN = run(true);
    const fullN = run(false);
    console.log(`60 ms of sugar: lazy ${lazyN} spikes, full ${fullN} spikes`);
    expect(lazyN).toBe(fullN);
  });
});
