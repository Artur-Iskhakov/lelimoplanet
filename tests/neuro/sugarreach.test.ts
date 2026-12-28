// 🎓 Fly School, stage `sugar`, with the REAL brain (L1 + L2): how often does the fly reach a bead the child drops?
// Same loop as the page (sense → brain → motor → body, coach on, tap at a random floor spot, 40 s a try).
// Slow, so only with LEO_SLOW=1:  LEO_SLOW=1 npx vitest run tests/neuro/sugarreach.test.ts   (LEO_FLIES = how many flies)
import { beforeAll, expect, test } from 'vitest';
import { ExperimentRunner, mergeReinforce } from '../../client/src/neuro/experiments';
import { sugarSpot } from '../../client/src/neuro/flySchool';
import type { OdorId } from '../../client/src/neuro/odors';
import { NeuroSim } from '../../client/src/neuro/sim';
import type { MBData, MotorKey } from '../../client/src/neuro/types';
import { World } from '../../client/src/neuro/world';
import { mulberry32 } from '../../shared/rng';
import { loadConnectome, loadMB, loadNeurons } from './data';

const slow = process.env.LEO_SLOW === '1';
const FLIES = Number(process.env.LEO_FLIES ?? 20), FIRST = Number(process.env.LEO_FIRST ?? 1);
let graph: ReturnType<typeof loadConnectome>, neurons: ReturnType<typeof loadNeurons>, mbData: MBData;
beforeAll(() => { if (!slow) return; graph = loadConnectome(); neurons = loadNeurons(); mbData = loadMB(); });

/** one child: up to `tries` taps at random floor spots. Returns each try: distance of the bead, reached, seconds. */
function child(seed: number, tries: number) {
  const rnd = mulberry32(seed * 7919), sim = new NeuroSim(graph, neurons, mbData, seed), w = new World({ seed, glomeruli: mbData.glomeruli });
  const r = new ExperimentRunner();
  r.start('findFood', { seed, trials: 1, byTap: true }); r.setCoach(true);
  const byOdor: Partial<Record<OdorId, number>> = {}, out: { d: number; ok: boolean; s: number }[] = [];
  let motor = {} as Record<MotorKey, number>, valence = 0, mb: ReturnType<NeuroSim['takeFrame']>['mb'] | null = null, lastProbe = -1e9, d = 0, t0 = 0, cur = 0;
  const dt = 33;
  for (let t = 0; t < 45_000 * (tries + 1); t += dt) {
    if (r.waiting && t > 1500) {
      const a = rnd() * Math.PI * 2, q = Math.sqrt(rnd()) * (w.R - 2);
      const p = sugarSpot(w.fly, { x: Math.cos(a) * q, y: Math.sin(a) * q }, w.R);
      d = Math.hypot(p.x - w.fly.x, p.y - w.fly.y); t0 = t; r.tap(w, p);
    }
    w.update(dt, motor, { valence, byOdor });
    const manual = { pam: 0, ppl1: 0 }, re = mergeReinforce(r.tick(dt, w, mb as any, manual), manual);
    const ev = w.eventsSince(cur); cur = ev.last;
    const s = w.sense();
    sim.setSense(w.spikingFull(s), Float32Array.from(s.odorMean), re); sim.advance(dt);
    const f = sim.takeFrame(); motor = f.motor; valence = f.mb.valence; mb = f.mb;
    if (w.simT - lastProbe > 400) { lastProbe = w.simT; for (const id of w.odorIdsInPlay()) byOdor[id] = sim.probe(w.probeVector(id)).valence; }
    const keys = r.drainNarration().map(n => n.key);
    if (keys.includes('trial.success')) { out.push({ d, ok: true, s: (t - t0) / 1000 }); break; }
    if (keys.includes('trial.timeout')) { out.push({ d, ok: false, s: 40 }); if (out.length >= tries) break; }
  }
  return out;
}

test.skipIf(!slow)('stage sugar with the real brain: most flies reach the bead on the first tap', () => {
  const all = Array.from({ length: FLIES }, (_, i) => child(FIRST + i, 2));
  const first = all.filter(c => c[0]?.ok), two = all.filter(c => c.some(x => x.ok)), secs = all.flat().filter(x => x.ok).map(x => x.s).sort((a, b) => a - b);
  console.log(`RESULT first tap ${first.length}/${FLIES}, within two taps ${two.length}/${FLIES}, median ${secs[secs.length >> 1]?.toFixed(1)} s\n${all.map((c, i) => `#${FIRST + i} ${c.map(x => `${x.d.toFixed(0)}mm ${x.ok ? `ok ${x.s.toFixed(0)}s` : 'no'}`).join(' | ')}`).join('\n')}`);
  expect(first.length / FLIES).toBeGreaterThanOrEqual(0.7);
}, 1_800_000);
