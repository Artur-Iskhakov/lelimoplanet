import { beforeAll, describe, expect, it } from 'vitest';
import { NeuroSim, OPTO_MAX_L1_CELLS, OverloadGuard, ZERO_SENSE, optoPolicy, optoPolicyReason } from '../../client/src/neuro/sim';
import type { MBData, Reinforce, SpikingSense } from '../../client/src/neuro/types';
import { loadConnectome, loadMB, loadNeurons } from './data';

let mbData: MBData;
const NO_R: Reinforce = { pam: 0, ppl1: 0 };
const sense = (o: Partial<SpikingSense>): SpikingSense => ({ ...ZERO_SENSE, ...o });
let blue: Float32Array;
let G: number;

function fresh(): NeuroSim {
  const s = new NeuroSim(graph, neurons, mbData, 5);
  return s;
}
let graph: ReturnType<typeof loadConnectome>;
let neurons: ReturnType<typeof loadNeurons>;

beforeAll(() => {
  graph = loadConnectome();
  neurons = loadNeurons();
  mbData = loadMB();
  G = mbData.glomeruli.length;
  blue = new Float32Array(G);
  for (const [n, v] of Object.entries({ DL5: 1, VA5: 0.8, DC2: 0.6, VC3: 0.5 })) blue[mbData.glomeruli.indexOf(n)] = v;
});

const spikesIn = (s: NeuroSim, idx: number[], ms: number): number => {
  s.brain.resetCounts();
  s.advance(ms);
  return idx.reduce((a, i) => a + s.brain.spikeCount[i], 0);
};

describe('NeuroSim (the worker core: L1 + L2 + sense mapping)', () => {
  it('silent at rest', () => {
    const s = fresh();
    s.setSense(ZERO_SENSE, new Float32Array(G), NO_R);
    s.advance(200);
    const f = s.takeFrame();
    expect(f.spikes.length).toBe(0);
    expect(f.mb.valence).toBe(0);
  });

  it('sugar -> MN9, loom -> Giant Fiber, JO -> grooming neurons, motor rates are Hz per neuron', () => {
    const s = fresh();
    s.setSense(sense({ sugar: 100 }), new Float32Array(G), NO_R);
    s.advance(1000);
    const f = s.takeFrame();
    console.log(`motor Hz under sugar: mn9 ${f.motor.mn9.toFixed(1)}`);
    expect(f.motor.mn9).toBeGreaterThan(30);
    expect(f.motor.mn9).toBeLessThan(80);
    expect(f.spikes.length).toBeGreaterThan(1000);
    expect(f.dtSim).toBeCloseTo(1000, 0);

    const s2 = fresh();
    s2.setSense(sense({ loomL: 80, loomR: 80 }), new Float32Array(G), NO_R);
    s2.advance(500);
    expect(s2.takeFrame().motor.gf).toBeGreaterThan(20);
  });

  it('walkL/R drive DNp09, steerL/R drive DNa02 (left and right separately)', () => {
    const s = fresh();
    s.setSense(sense({ walkL: 80, walkR: 80, steerR: 100 }), new Float32Array(G), NO_R);
    s.advance(500);
    const f = s.takeFrame();
    console.log(`walk/turn Hz: walkL ${f.motor.walkL.toFixed(0)} walkR ${f.motor.walkR.toFixed(0)} turnL ${f.motor.turnL.toFixed(0)} turnR ${f.motor.turnR.toFixed(0)}`);
    expect(f.motor.walkL).toBeGreaterThan(30);
    expect(f.motor.walkR).toBeGreaterThan(30);
    expect(f.motor.turnR).toBeGreaterThan(30);
    expect(f.motor.turnR).toBeGreaterThan(2 * f.motor.turnL);
  });

  it('reward drives the real PAM neurons in L1; reward and punishment write memory in L2', () => {
    const pam = neurons.select({ typePrefix: 'PAM' });
    const ppl = neurons.select({ typePrefix: 'PPL1' });
    const s = fresh();
    s.setSense(ZERO_SENSE, blue, { pam: 1, ppl1: 0 });
    const nPam = spikesIn(s, pam, 1000);
    const nPpl = spikesIn(s, ppl, 1);
    const hzPam = nPam / pam.length;
    console.log(`reward: PAM ${hzPam.toFixed(0)} Hz per neuron in L1, V(blue) = ${s.probe(blue).valence.toFixed(2)}`);
    expect(hzPam).toBeGreaterThan(60);
    expect(nPpl).toBeLessThan(nPam / 20);
    expect(s.probe(blue).valence).toBeGreaterThan(0.2);

    const s2 = fresh();
    s2.setSense(ZERO_SENSE, blue, { pam: 0, ppl1: 1 });
    s2.advance(1000);
    const f = s2.takeFrame();
    // punishment is learned in L2 only; it is deliberately NOT driven into L1 (L1_DRIVE_PPL1 = false, see sim.ts):
    // driving PPL1 in the spiking model ignites its unstable olfactory loop, so L1 must stay quiet here
    expect(f.spikes.length).toBeLessThan(500);
    expect(Math.max(...f.mb.da)).toBeGreaterThan(0.5);
    expect(s2.probe(blue).valence).toBeLessThan(-0.05);
  });

  it('optogenetics: "on" fires a cell type, "off" silences its output', () => {
    const s = fresh();
    s.setSense(ZERO_SENSE, new Float32Array(G), NO_R);
    s.setOpto([{ id: 'a', types: ['DNp01'], mode: 'on' }]);
    s.advance(300);
    expect(s.takeFrame().motor.gf).toBeGreaterThan(80);
    s.setOpto([]);
    s.advance(300);
    s.takeFrame();
    s.advance(300);
    expect(s.takeFrame().motor.gf).toBeLessThan(5);

    const s2 = fresh();
    s2.setSense(sense({ sugar: 100 }), new Float32Array(G), NO_R);
    s2.setOpto([{ id: 'b', types: ['LPLC2'], mode: 'off' }, { id: 'c', types: [], mode: 'off' }]);
    s2.advance(500);
    expect(s2.takeFrame().motor.mn9).toBeGreaterThan(30); // unrelated circuit untouched
  });

  it('optoPolicy: KC / ORN / PPL1 go to L2, > 300 cells are blocked, the rest is driven in L1', () => {
    expect(optoPolicy('KCab', 1643)).toBe('l2');
    expect(optoPolicy('KCg-m', 2189)).toBe('l2');
    expect(optoPolicy('ORN_DM1', 68)).toBe('l2');
    expect(optoPolicy('DM1_lPN', 2)).toBe('l2'); // measured: 2 PN cells in L1 → 0.23× real time
    expect(optoPolicy('VP5+VP3_l2PN', 2)).toBe('l2');
    expect(optoPolicy('CB1321', 3, 'ALPN')).toBe('l2');
    expect(optoPolicy('WEDPN3', 10, 'WEDPN')).toBe('l1');
    expect(optoPolicyReason('DM1_lPN', 2)?.key).toBe('opto.why.pn');
    expect(optoPolicy('PPL101', 2)).toBe('l2');
    expect(optoPolicy('PAM12', 23)).toBe('l1');
    expect(optoPolicy('DNp01', 2)).toBe('l1');
    expect(optoPolicy('R1-6', 7932)).toBe('blocked');
    expect(optoPolicy('T4a', 1462)).toBe('blocked');
    expect(optoPolicy('LC12', 380)).toBe('blocked');
    expect(optoPolicy('LC4', OPTO_MAX_L1_CELLS)).toBe('l1');
    expect(optoPolicyReason('R1-6', 7932)?.key).toBe('opto.why.big');
    expect(optoPolicyReason('KCab', 1643)?.key).toBe('opto.why.kc');
    expect(optoPolicyReason('DNp01', 2)).toBeNull();
  });

  it('overload guard: < 0.6× the requested speed for 2 s with opto rules → one overload message', () => {
    const g = new OverloadGuard();
    const run = (from: number, to: number, measured: number, requested = 1, active = true) => {
      const out: { speed: number; since: number }[] = [];
      for (let t = from; t <= to; t += 30) {
        const r = g.update(t, measured, requested, t * measured, active);
        if (r) out.push(r);
      }
      return out;
    };
    expect(run(0, 1900, 0.3)).toEqual([]); // not yet 2 s
    const hit = run(1930, 4000, 0.3);
    expect(hit.length).toBe(1); // once per episode
    expect(hit[0].speed).toBe(0.3);
    expect(hit[0].since).toBeCloseTo(0, 6); // brain time when the slowdown began
    expect(run(4030, 5000, 0.9)).toEqual([]); // recovered → re-armed
    expect(run(5030, 8000, 0.3).length).toBe(1);
    g.reset();
    expect(run(8030, 12000, 0.3, 1, false)).toEqual([]); // no opto rules: never
    expect(run(12030, 16000, 0.2, 0.25)).toEqual([]); // 0.2 at a requested 0.25× is fine (0.8 of it)
  });

  it('mb.json local indices point at the right neurons of the whole-brain table', () => {
    expect(neurons.typeOf(mbData.kc[0]).startsWith('KC')).toBe(true);
    expect(neurons.typeOf(mbData.mbon[0]).startsWith('MBON')).toBe(true);
    expect(mbData.dan.every((g, i) => neurons.typeOf(g) === mbData.danType.names[mbData.danType.idx[i]])).toBe(true);
  });

  it('opto: KC, ORN and big types are not driven in L1 (KC/ORN reach L2 instead); the report says where each went', () => {
    const s = fresh();
    s.setSense(ZERO_SENSE, new Float32Array(G), NO_R);
    const applied = s.setOpto([
      { id: 'kc', types: ['KCab'], mode: 'on' },
      { id: 'orn', types: ['ORN_DL5'], mode: 'on' },
      { id: 'r16', types: ['R1-6'], mode: 'on' },
      { id: 'pn', types: ['DM1_lPN'], mode: 'on' },
    ]);
    expect(applied.map((a) => `${a.type}:${a.policy}`)).toEqual(['KCab:l2', 'ORN_DL5:l2', 'R1-6:blocked', 'DM1_lPN:l2']);
    const t0 = performance.now();
    s.advance(300);
    const wall = performance.now() - t0;
    const f = s.takeFrame();
    console.log(`opto KCab+ORN_DL5+R1-6+DM1_lPN on: ${f.spikes.length} L1 spikes in 300 ms (${(300 / wall).toFixed(1)}× real time), ${f.mb.kcActive.length} KCs active in L2`);
    expect(f.spikes.length).toBeLessThan(500); // nothing driven in L1
    expect(f.mb.kcActive.length).toBeGreaterThan(1600); // KCab forced + the DL5 fictive smell
    expect(applied.every((a) => a.nCells > 0)).toBe(true);
    // a PN alone, without a smell, makes Kenyon cells fire in L2 (and not in L1)
    const s2 = fresh();
    s2.setSense(ZERO_SENSE, new Float32Array(G), NO_R);
    s2.setOpto([{ id: 'pn', types: ['DM1_lPN'], mode: 'on' }]);
    s2.advance(100);
    const f2 = s2.takeFrame();
    expect(f2.spikes.length).toBeLessThan(50);
    expect(f2.mb.kcActive.length).toBeGreaterThan(20);
  });

  it('opto on PAM + a smell, no buttons: a memory forms; it teaches only through the activated PAM types', () => {
    const s = fresh();
    s.setSense(ZERO_SENSE, blue, NO_R);
    const pamTypes = [...new Set(mbData.danType.names.filter((n) => n.startsWith('PAM')))];
    s.setOpto([{ id: 'pam', types: pamTypes, mode: 'on' }]);
    const pam = neurons.select({ typePrefix: 'PAM' });
    const n = spikesIn(s, pam, 1000);
    const v = s.probe(blue).valence;
    console.log(`opto PAM on + blue: PAM ${(n / pam.length).toFixed(0)} Hz in L1, V(blue) = ${v.toFixed(2)}`);
    expect(n / pam.length).toBeGreaterThan(60);
    expect(v).toBeGreaterThan(0.2);
    // the same with half the light (75 Hz) teaches less
    const s2 = fresh();
    s2.setSense(ZERO_SENSE, blue, NO_R);
    s2.setOpto([{ id: 'pam', types: pamTypes, mode: 'on', hz: 75 }]);
    s2.advance(1000);
    expect(s2.probe(blue).valence).toBeLessThan(v);
    expect(s2.probe(blue).valence).toBeGreaterThan(0.05);
  });

  it('opto off on all PAM + the 🍬 button: no dopamine, no memory (punishment through PPL1 still works)', () => {
    const s = fresh();
    s.setOpto([{ id: 'nopam', types: [...new Set(mbData.danType.names.filter((n) => n.startsWith('PAM')))], mode: 'off' }]);
    s.setSense(ZERO_SENSE, blue, { pam: 1, ppl1: 0 });
    s.advance(1000);
    const f = s.takeFrame();
    expect(Math.max(...f.mb.da)).toBe(0);
    expect(Math.abs(s.probe(blue).valence)).toBeLessThan(1e-9);
    s.setSense(ZERO_SENSE, blue, { pam: 0, ppl1: 1 });
    s.advance(1000);
    expect(s.probe(blue).valence).toBeLessThan(-0.05);
  });

  it('opto off on the avoid / approach MBON types changes the valence of a reward memory as expected', () => {
    const s = fresh();
    s.setSense(ZERO_SENSE, blue, { pam: 1, ppl1: 0 });
    s.advance(1000);
    s.setSense(ZERO_SENSE, new Float32Array(G), NO_R);
    s.advance(200);
    const v0 = s.probe(blue).valence;
    // MBON types whose cells are all in one valence class (computed from the wiring by mushroom.ts)
    const typesOf = (pred: (v: number) => boolean) => {
      const byType = new Map<string, boolean>();
      mbData.mbonType.idx.forEach((t, m) => {
        const name = mbData.mbonType.names[t];
        byType.set(name, (byType.get(name) ?? true) && pred(s.mb.mbonValence[m]));
      });
      return [...byType].filter(([, ok]) => ok).map(([n]) => n);
    };
    const avoid = typesOf((v) => v < -0.3);
    const approach = typesOf((v) => v > 0.3);
    s.setOpto([{ id: 'avoid', types: avoid, mode: 'off' }]);
    const vAvoidOff = s.probe(blue).valence;
    s.setOpto([{ id: 'appr', types: approach, mode: 'off' }]);
    const vApprOff = s.probe(blue).valence;
    console.log(`reward memory ${v0.toFixed(2)}; avoid MBON types (${avoid.length}) off → ${vAvoidOff.toFixed(2)}; approach types (${approach.length}) off → ${vApprOff.toFixed(2)}`);
    expect(v0).toBeGreaterThan(0.2);
    expect(vAvoidOff).toBeLessThan(0.5 * v0); // the reward memory lives in the depressed AVOID MBONs
    expect(vApprOff).toBeGreaterThan(0.8 * v0);
    s.setOpto([]);
    expect(s.probe(blue).valence).toBeCloseTo(v0, 6);
  });

  it('settings and memory reset reach L2', () => {
    const s = fresh();
    s.setSense(ZERO_SENSE, blue, { pam: 1, ppl1: 0 });
    s.advance(1000);
    expect(s.probe(blue).valence).toBeGreaterThan(0.2);
    s.resetMemory();
    expect(Math.abs(s.probe(blue).valence)).toBeLessThan(1e-9);
    s.setMB({ apl: false });
    expect(s.probe(blue).kcActive).toBeGreaterThan(600); // APL off: ~16% of 5,177 KCs (APL_OFF_SPARSITY) instead of 258
  });

  it('speed: brain-ms per CPU-ms at idle, with sugar, and with reinforcement + smell', () => {
    // Speed = brain time per CPU time of this process, not per wall time: a loaded CI machine (or the full suite
    // running in parallel) steals wall time but not the CPU time the simulation itself used. Best of 3 runs.
    const cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
    const bench = (label: string, setup: (s: NeuroSim) => void): number => {
      let best = 0;
      for (let run = 0; run < 3; run++) {
        const s = fresh();
        setup(s);
        s.advance(100); // warm-up
        const t0 = cpuMs();
        s.advance(2000);
        best = Math.max(best, 2000 / Math.max(1, cpuMs() - t0));
      }
      console.log(`speed ${label}: ${best.toFixed(1)} brain-ms per cpu-ms`);
      return best;
    };
    const idle = bench('idle', (s) => s.setSense(ZERO_SENSE, new Float32Array(G), NO_R));
    const sugar = bench('sugar 100 Hz', (s) => s.setSense(sense({ sugar: 100, walkL: 80, walkR: 80 }), new Float32Array(G), NO_R));
    const learn = bench('smell + reward + walking', (s) => s.setSense(sense({ walkL: 80, walkR: 80 }), blue, { pam: 1, ppl1: 0 }));
    expect(idle).toBeGreaterThan(2);
    expect(sugar).toBeGreaterThan(2);
    expect(learn).toBeGreaterThan(2);
  });
});
