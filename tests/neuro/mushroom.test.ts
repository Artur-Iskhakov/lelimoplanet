import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { APL_OFF_SPARSITY, MushroomBody } from '../../client/src/neuro/mushroom';
import { odorById } from '../../client/src/neuro/odors';
import type { MBData } from '../../client/src/neuro/types';

let data: MBData;
let G: number;

function odor(profile: Record<string, number>): Float32Array {
  const a = new Float32Array(G);
  for (const [name, v] of Object.entries(profile)) {
    const g = data.glomeruli.indexOf(name);
    if (g < 0) throw new Error(`no glomerulus ${name}`);
    a[g] = v;
  }
  return a;
}
const BLUE = { DL5: 1, VA5: 0.8, DC2: 0.6, VC3: 0.5 };
const ORANGE = { DM6: 1, VA6: 0.8, DL1: 0.6, VC1: 0.5 };
/** made-up odour SIMILAR to Blue (shares DL5 + VA5), from the odour library */
const TEAL = odorById('teal')!.profile;
const NONE = { pam: 0, ppl1: 0 };
const REWARD = { pam: 1, ppl1: 0 };
const PUNISH = { pam: 0, ppl1: 1 };

/** one pairing: 1 s of smell + dopamine, then 5 s of rest (no smell, no dopamine) */
function pair(mb: MushroomBody, a: Float32Array, r: { pam: number; ppl1: number }, rest = 5): void {
  const none = new Float32Array(G);
  for (let i = 0; i < 100; i++) mb.step(10, a, r);
  for (let i = 0; i < rest * 100; i++) mb.step(10, none, NONE);
}
const overlap = (a: Uint16Array, b: Uint16Array): number => {
  const s = new Set(a);
  let n = 0;
  for (const k of b) if (s.has(k)) n++;
  return n;
};

beforeAll(() => {
  data = JSON.parse(readFileSync('client/public/neuro/mb.json', 'utf8')) as MBData;
  G = data.glomeruli.length;
});

describe('MushroomBody on the real FlyWire wiring', () => {
  it('has the expected circuit size', () => {
    const mb = new MushroomBody(data);
    expect([mb.G, mb.P, mb.K, mb.M, mb.D]).toEqual([53, 685, 5177, 96, 323]);
    let approach = 0;
    let avoid = 0;
    for (const v of mb.mbonValence) {
      if (v > 0.3) approach++;
      else if (v < -0.3) avoid++;
    }
    console.log(`MBON valence classes: approach ${approach}, avoid ${avoid}, unclassified ${96 - approach - avoid}`);
    expect(approach).toBeGreaterThan(30);
    expect(avoid).toBeGreaterThan(30);
  });

  it('APL on: a 4-glomerulus smell activates 4-7% of Kenyon cells', () => {
    const mb = new MushroomBody(data, { apl: true });
    for (const o of [BLUE, ORANGE, { DM1: 1, VM2: 0.8, DM4: 0.6, DM2: 0.4 }]) {
      const p = mb.probe(odor(o));
      const frac = p.kcActive / mb.K;
      console.log(`sparseness ${(frac * 100).toFixed(2)}% (${p.kcActive} KCs)`);
      expect(frac).toBeGreaterThanOrEqual(0.04);
      expect(frac).toBeLessThanOrEqual(0.07);
    }
    mb.step(10, odor(BLUE), NONE);
    const f = mb.frame();
    expect(f.sparseness).toBeCloseTo(f.kcActive.length / mb.K, 9);
    expect(f.kcActive.length).toBeGreaterThan(200);
  });

  it('APL on: two smells with disjoint glomeruli share < 15% of their KCs', () => {
    const mb = new MushroomBody(data);
    const a = mb.kcCode(odor(BLUE));
    const b = mb.kcCode(odor(ORANGE));
    const ov = overlap(a, b);
    console.log(`overlap A/B with APL: ${ov} of ${a.length} (${((100 * ov) / a.length).toFixed(1)}%)`);
    expect(ov / Math.min(a.length, b.length)).toBeLessThan(0.15);
  });

  it('naive fly: V(A) = 0', () => {
    const mb = new MushroomBody(data);
    expect(Math.abs(mb.probe(odor(BLUE)).valence)).toBeLessThan(1e-9);
    expect(Math.abs(mb.probe(odor(BLUE)).raw)).toBeLessThan(1e-9);
    mb.step(10, odor(BLUE), NONE);
    expect(Math.abs(mb.frame().valence)).toBeLessThan(1e-9);
  });

  it('reward A x3 then punish B x3: A attractive, B aversive, A unharmed; probe is side-effect free', () => {
    const mb = new MushroomBody(data);
    const A = odor(BLUE);
    const B = odor(ORANGE);
    const before = mb.snapshotWeights();
    mb.probe(A);
    expect(mb.snapshotWeights()).toEqual(before);
    const curve: number[] = [];
    for (let i = 0; i < 3; i++) {
      pair(mb, A, REWARD);
      curve.push(mb.probe(A).valence);
    }
    const vA = mb.probe(A);
    const vB = mb.probe(B);
    console.log(`after reward A x3: V(A)=${vA.valence.toFixed(3)} (raw ${vA.raw.toFixed(2)}), V(B)=${vB.valence.toFixed(3)} (raw ${vB.raw.toFixed(2)}); curve ${curve.map((v) => v.toFixed(2)).join(' ')}`);
    expect(vA.valence).toBeGreaterThan(0.5);
    expect(Math.abs(vB.valence)).toBeLessThan(0.25 * vA.valence);
    // the learning curve rises monotonically
    expect(curve[1]).toBeGreaterThan(curve[0]);
    expect(curve[2]).toBeGreaterThan(curve[1]);

    for (let i = 0; i < 3; i++) pair(mb, B, PUNISH);
    const wA = mb.probe(A);
    const wB = mb.probe(B);
    console.log(`after punish B x3: V(A)=${wA.valence.toFixed(3)} (raw ${wA.raw.toFixed(2)}), V(B)=${wB.valence.toFixed(3)} (raw ${wB.raw.toFixed(2)})`);
    expect(wB.valence).toBeLessThan(0);
    expect(wA.valence).toBeGreaterThan(0);
    expect(wA.valence).toBeGreaterThan(0.5);
  });

  it('no dopamine, no learning; smell alone changes nothing; dopamine without smell changes nothing', () => {
    const mb = new MushroomBody(data, { forget: 0 });
    const A = odor(BLUE);
    for (let i = 0; i < 500; i++) mb.step(10, A, NONE);
    expect(Math.abs(mb.probe(A).valence)).toBeLessThan(1e-9);
    const mb2 = new MushroomBody(data, { forget: 0 });
    const none = new Float32Array(G);
    for (let i = 0; i < 500; i++) mb2.step(10, none, REWARD);
    expect(Math.abs(mb2.probe(A).valence)).toBeLessThan(1e-9);
  });

  it('timing matters: dopamine long after the smell (> 3 tau) writes (almost) no memory', () => {
    const mb = new MushroomBody(data);
    const A = odor(BLUE);
    const none = new Float32Array(G);
    for (let i = 0; i < 100; i++) mb.step(10, A, NONE);
    for (let i = 0; i < 1000; i++) mb.step(10, none, NONE); // 10 s gap
    for (let i = 0; i < 100; i++) mb.step(10, none, REWARD);
    expect(mb.probe(A).valence).toBeLessThan(0.05);
  });

  it('learnRate 0 disables learning, higher is faster', () => {
    const A = odor(BLUE);
    const v = (lr: number) => {
      const mb = new MushroomBody(data, { learnRate: lr });
      pair(mb, A, REWARD);
      return mb.probe(A).valence;
    };
    expect(Math.abs(v(0))).toBeLessThan(1e-9);
    expect(v(3)).toBeGreaterThan(v(1));
    expect(v(1)).toBeGreaterThan(v(0.3));
  });

  it('teal is a made-up odour similar to Blue: 2 shared + 2 own glomeruli, no innate valence', () => {
    const teal = odorById('teal')!;
    expect(teal.madeUp).toBe(true);
    expect(teal.innate).toBe(0);
    const shared = Object.keys(TEAL).filter((g) => g in BLUE);
    expect(shared.length).toBeGreaterThanOrEqual(2);
    expect(shared.length).toBeLessThanOrEqual(3);
    expect(Object.keys(TEAL).length - shared.length).toBeGreaterThanOrEqual(1);
  });

  // Lin et al. 2014, Nat Neurosci 17:559: blocking APL feedback → less sparse, more correlated KC codes, and impaired
  // learned discrimination of SIMILAR odours but NOT of dissimilar ones. Reward Blue ×3 (1 s pairings), then probe.
  const afterRewardBlue = (apl: boolean) => {
    const mb = new MushroomBody(data, { apl });
    const B = odor(BLUE);
    for (let i = 0; i < 3; i++) pair(mb, B, REWARD);
    const vb = mb.probe(B).valence;
    const vt = mb.probe(odor(TEAL)).valence;
    const vo = mb.probe(odor(ORANGE)).valence;
    console.log(`APL ${apl ? 'on ' : 'off'}: V(blue)=${vb.toFixed(3)}  V(teal)=${vt.toFixed(3)} (${(vt / vb).toFixed(2)}×)  V(orange)=${vo.toFixed(3)} (${(vo / vb).toFixed(2)}×)`);
    return { vb, vt, vo };
  };

  it('APL on: the fly tells similar Teal from Blue and dissimilar Orange from Blue', () => {
    const { vb, vt, vo } = afterRewardBlue(true);
    expect(vb).toBeGreaterThan(0.5);
    expect(vt).toBeLessThan(0.5 * vb);
    expect(vo).toBeLessThan(0.2 * vb);
  });

  it('APL off (weaker inhibition, Lin et al. 2014): denser code, similar Teal generalises, dissimilar Orange does not', () => {
    const mb = new MushroomBody(data, { apl: false });
    const A = odor(BLUE);
    const B = odor(ORANGE);
    const T = odor(TEAL);
    const ka = mb.kcCode(A);
    const kb = mb.kcCode(B);
    const kt = mb.kcCode(T);
    const on = new MushroomBody(data);
    const kaOn = on.kcCode(A);
    const ktOn = on.kcCode(T);
    console.log(
      `APL off: ${ka.length} KCs (${((100 * ka.length) / mb.K).toFixed(1)}%), overlap blue/orange ${((100 * overlap(ka, kb)) / ka.length).toFixed(1)}%, blue/teal ${((100 * overlap(ka, kt)) / ka.length).toFixed(1)}% (APL on ${((100 * overlap(kaOn, ktOn)) / kaOn.length).toFixed(1)}%)`,
    );
    // less sparse: about APL_OFF_SPARSITY of the KCs instead of 5% (not "every driven KC", ~60% on this wiring)
    expect(ka.length / mb.K).toBeGreaterThan(0.12);
    expect(ka.length / mb.K).toBeLessThanOrEqual(APL_OFF_SPARSITY + 0.001);
    // more correlated codes, most of all for the similar pair
    expect(overlap(ka, kt) / ka.length).toBeGreaterThan(overlap(kaOn, ktOn) / kaOn.length + 0.15);
    expect(overlap(ka, kb) / ka.length).toBeLessThan(0.35);
    const { vb, vt, vo } = afterRewardBlue(false);
    expect(vb).toBeGreaterThan(0.5);
    expect(vt).toBeGreaterThan(0.7 * vb);
    expect(vo).toBeLessThan(0.3 * vb);
    // switching APL back on at run time restores a sparse code
    mb.set({ apl: true });
    expect(mb.probe(A).kcActive / mb.K).toBeLessThan(0.08);
  });

  it('per-DAN drive (optogenetics): activating PAM12 puts dopamine and memory only into PAM12 compartments', () => {
    const mb = new MushroomBody(data, { forget: 0 });
    const t = data.danType.names.indexOf('PAM12');
    const drive = new Float32Array(mb.D);
    data.danType.idx.forEach((ti, d) => {
      if (ti === t) drive[d] = 1;
    });
    const mine = new Set<number>();
    for (let i = 0; i < data.dm.length; i += 3) if (drive[data.dm[i]]) mine.add(data.dm[i + 1]);
    expect(mine.size).toBeGreaterThan(0);
    expect(mine.size).toBeLessThan(mb.M / 2);
    mb.setDanDrive(drive);
    const A = odor(BLUE);
    for (let i = 0; i < 100; i++) mb.step(10, A, NONE); // no 🍬 button: the DAN drive alone
    const f = mb.frame();
    for (let m = 0; m < mb.M; m++) {
      if (mine.has(m)) continue;
      expect(f.da[m]).toBe(0);
      expect(f.wMean[m]).toBeCloseTo(1, 6);
    }
    expect(Math.max(...[...mine].map((m) => f.da[m]))).toBeGreaterThan(0.1);
    expect(Math.min(...[...mine].map((m) => f.wMean[m]))).toBeLessThan(0.999);
    console.log(`PAM12 → ${mine.size} MBON compartments; V(blue) after 1 s = ${mb.probe(A).valence.toFixed(3)}`);
    // no drive, no smell-only learning
    mb.setDanDrive(null);
    mb.resetMemory();
    for (let i = 0; i < 100; i++) mb.step(10, A, NONE);
    expect(Math.abs(mb.probe(A).valence)).toBeLessThan(1e-9);
  });

  it('silenced DANs: no dopamine even from the reward button, so no memory', () => {
    const mb = new MushroomBody(data);
    const pamOff = Uint8Array.from(data.danCluster, (c) => (c === 0 ? 1 : 0));
    mb.setMasks({ danOff: pamOff });
    for (let i = 0; i < 3; i++) pair(mb, odor(BLUE), REWARD);
    expect(Math.max(...mb.frame().da)).toBe(0);
    expect(Math.abs(mb.probe(odor(BLUE)).valence)).toBeLessThan(1e-9);
    // punishment (PPL1) still works
    for (let i = 0; i < 3; i++) pair(mb, odor(ORANGE), PUNISH);
    expect(mb.probe(odor(ORANGE)).valence).toBeLessThan(-0.3);
  });

  it('silenced KCs do not fire (no replacements); forced KCs join the code', () => {
    const mb = new MushroomBody(data);
    const A = odor(BLUE);
    const code = mb.kcCode(A);
    const off = new Uint8Array(mb.K);
    for (let i = 0; i < code.length; i += 2) off[code[i]] = 1;
    mb.setMasks({ kcOff: off });
    const c2 = mb.kcCode(A);
    expect(c2.length).toBe(code.length - Math.ceil(code.length / 2));
    for (const k of c2) expect(off[k]).toBe(0);
    mb.setMasks({ kcOff: null });
    const forced = new Uint8Array(mb.K);
    for (let k = 0; k < 100; k++) forced[k] = 1;
    mb.setKcForced(forced);
    mb.step(10, new Float32Array(G), NONE); // no smell: only the forced KCs
    expect(mb.frame().kcActive.length).toBe(100);
    expect(mb.kcCode(A).length).toBe(code.length); // probe / kcCode ignore forced activity (a stimulus, not the circuit)
  });

  it('silenced MBONs output 0 and carry no valence: silencing the avoid group blocks a reward memory', () => {
    const mb = new MushroomBody(data, { forget: 0 });
    const A = odor(BLUE);
    for (let i = 0; i < 3; i++) pair(mb, A, REWARD);
    const v0 = mb.probe(A).valence;
    const cls = (sign: number) => Uint8Array.from(mb.mbonValence, (v) => (sign * v > 0.3 ? 1 : 0));
    mb.setMasks({ mbonOff: cls(-1) });
    const vAvoidOff = mb.probe(A).valence;
    mb.step(10, A, NONE);
    const f = mb.frame();
    mb.mbonValence.forEach((v, m) => {
      if (v < -0.3) expect(f.mbon[m]).toBe(0);
    });
    mb.setMasks({ mbonOff: cls(1) });
    const vApproachOff = mb.probe(A).valence;
    console.log(`reward memory V(blue) ${v0.toFixed(3)}; avoid MBONs silenced ${vAvoidOff.toFixed(3)}; approach MBONs silenced ${vApproachOff.toFixed(3)}`);
    expect(Math.abs(vAvoidOff)).toBeLessThan(0.3 * v0);
    expect(vApproachOff).toBeGreaterThan(0.7 * v0);
  });

  it('fictive odour (ORN optogenetics): a glomerulus drive acts like a smell', () => {
    const mb = new MushroomBody(data);
    const gd = new Float32Array(G);
    for (const [g, v] of Object.entries(BLUE)) gd[data.glomeruli.indexOf(g)] = v;
    mb.setGlomDrive(gd);
    mb.step(10, new Float32Array(G), NONE);
    expect([...mb.frame().kcActive]).toEqual([...mb.kcCode(odor(BLUE))]);
  });

  it('resetMemory returns V(A) to 0; snapshot / load round-trips', () => {
    const mb = new MushroomBody(data);
    const A = odor(BLUE);
    for (let i = 0; i < 3; i++) pair(mb, A, REWARD);
    const trained = mb.probe(A).valence;
    expect(trained).toBeGreaterThan(0.5);
    const snap = mb.snapshotWeights();
    mb.resetMemory();
    expect(Math.abs(mb.probe(A).valence)).toBeLessThan(1e-9);
    mb.loadWeights(snap);
    expect(mb.probe(A).valence).toBeCloseTo(trained, 6);
    expect(() => mb.loadWeights(new Float32Array(3))).toThrow();
  });

  it('forgetting: memory decays towards naive when forget > 0, stays when 0', () => {
    const A = odor(BLUE);
    const none = new Float32Array(G);
    const run = (forget: number) => {
      const mb = new MushroomBody(data, { forget });
      for (let i = 0; i < 3; i++) pair(mb, A, REWARD);
      const v0 = mb.probe(A).raw;
      for (let i = 0; i < 6000; i++) mb.step(10, none, NONE); // 60 s
      return mb.probe(A).raw / v0;
    };
    expect(run(0)).toBeCloseTo(1, 3);
    const r = run(0.5);
    console.log(`forget 0.5/min, 60 s later: ${r.toFixed(3)} of the memory left`);
    expect(r).toBeLessThan(0.75);
    expect(r).toBeGreaterThan(0.3);
  });

  it('frame() exposes consistent state', () => {
    const mb = new MushroomBody(data);
    const A = odor(BLUE);
    for (let i = 0; i < 100; i++) mb.step(10, A, REWARD);
    const f = mb.frame();
    expect(f.mbon.length).toBe(96);
    expect(f.da.length).toBe(96);
    expect(f.wMean.length).toBe(96);
    expect(Math.max(...f.da)).toBeGreaterThan(0.5);
    expect(Math.min(...f.wMean)).toBeLessThan(1);
    expect(Math.min(...(f.wActive as Float32Array))).toBeLessThan(0.9);
    expect(f.valence).toBeGreaterThan(0);
    expect(f.valence).toBeLessThanOrEqual(1);
    expect(mb.pnAct.length).toBe(685);
  });

  it('performance: 1000 steps of 10 ms in < 1.5 s (idle, smell, learning)', () => {
    const mb = new MushroomBody(data);
    const A = odor(BLUE);
    const B = odor(ORANGE);
    const time = (f: (i: number) => void): number => {
      const t0 = performance.now();
      for (let i = 0; i < 1000; i++) f(i);
      return performance.now() - t0;
    };
    const idle = time(() => mb.step(10, new Float32Array(G).fill(0), NONE));
    const smell = time((i) => mb.step(10, i & 1 ? A : B, NONE));
    const learn = time((i) => mb.step(10, i < 500 ? A : B, REWARD));
    const off = new MushroomBody(data, { apl: false });
    const dense = time(() => off.step(10, A, REWARD));
    console.log(`1000 steps: idle ${idle.toFixed(0)} ms, alternating smells ${smell.toFixed(0)} ms, learning ${learn.toFixed(0)} ms, APL off + learning ${dense.toFixed(0)} ms`);
    expect(learn).toBeLessThan(1500);
    expect(smell).toBeLessThan(1500);
    expect(dense).toBeLessThan(1500);
  });
});
