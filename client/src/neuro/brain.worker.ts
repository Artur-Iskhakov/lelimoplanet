// 🪰 Neuro Lab — brain worker. Owns L1 (whole-brain LIF, 138,639 neurons) and L2 (mushroom-body learning centre).
// Protocol: ToWorker / FromWorker in types.ts. Timing loop after FLY67 worker.js (MIT, © 2026 Ruben Gexhaw, https://github.com/znatgost/fly67):
// MessageChannel tick, 14 ms budget per tick, never a backlog > 150 ms, a frame every >= 30 ms.
// Page usage: new Worker(new URL('./brain.worker.ts', import.meta.url), { type: 'module' })

import { decodeConnectome } from './engine';
import { fetchBytes, fetchSplit } from './loader';
import { NeuroSim, OverloadGuard, ZERO_SENSE } from './sim';
import { decodeNeurons, type NeuronMeta } from './neurons';
import type { FromWorker, MBData, ToWorker } from './types';

interface Ctx {
  postMessage(m: FromWorker, o?: { transfer: Transferable[] }): void;
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
}
const ctx = self as unknown as Ctx;
const post = (m: FromWorker, transfer: Transferable[] = []) => ctx.postMessage(m, { transfer });

/** Rough download size of everything (connectome 31.4 MB + neurons 1.9 MB + mb.json 1.1 MB), only for the progress bar. */
const TOTAL_BYTES = 34_400_000;
const BUDGET_MS = 14;
const MAX_BACKLOG_MS = 150;
const FRAME_EVERY_MS = 30;

let sim: NeuroSim | null = null;
let running = true;
let speed = 1; // requested sim-ms per wall-ms
let simTarget = 0;
let lastWall = 0;
let lastPost = 0;
let simAtPost = 0;
let wallSincePost = 0;
/** opto rules on + measured speed < 0.6× requested for 2 s → post 'overload' (sim.ts OverloadGuard) */
const overload = new OverloadGuard();

ctx.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.t === 'init') {
    void init(m.base);
    return;
  }
  if (!sim) return;
  switch (m.t) {
    case 'sense':
      sim.setSense(m.s, m.odor, m.reinforce);
      break;
    case 'opto':
      post({ t: 'optoApplied', applied: sim.setOpto(m.rules) });
      overload.reset();
      break;
    case 'mb':
      sim.setMB(m.settings);
      break;
    case 'resetMemory':
      sim.resetMemory();
      break;
    case 'control':
      if (m.running !== undefined) running = m.running;
      if (m.speed !== undefined) speed = Math.min(2, Math.max(0.25, m.speed));
      overload.reset();
      simTarget = sim.time;
      lastWall = performance.now();
      break;
    case 'snapshot': {
      const w = sim.mb.snapshotWeights();
      post({ t: 'weights', id: m.id, w }, [w.buffer]);
      break;
    }
    case 'loadWeights':
      try { sim.mb.loadWeights(m.w); } catch { /* wrong length (old save): ignore */ }
      break;
    case 'probe': {
      const p = sim.probe(m.odor);
      post({ t: 'probe', id: m.id, valence: p.valence, kcActive: p.kcActive });
      break;
    }
  }
};

async function init(base: string): Promise<void> {
  try {
    const dir = base.endsWith('/') ? base : `${base}/`;
    // aggregate progress over the sequential downloads
    let done = 0;
    let part = 0;
    const track = (l: number) => {
      part = l;
      post({ t: 'progress', phase: 'download', loaded: Math.min(done + part, TOTAL_BYTES), total: TOTAL_BYTES });
    };
    const connBytes = await fetchSplit(`${dir}connectome.json`, (l) => track(l));
    done += part;
    const neuronBytes = await fetchBytes(`${dir}neurons.bin.gz`, (l) => track(l));
    done += part;
    const meta = (await (await fetch(`${dir}neurons.json`)).json()) as NeuronMeta;
    const mbData = (await (await fetch(`${dir}mb.json`)).json()) as MBData;
    post({ t: 'progress', phase: 'download', loaded: TOTAL_BYTES, total: TOTAL_BYTES });

    post({ t: 'progress', phase: 'decode' });
    const t0 = performance.now();
    const graph = decodeConnectome(connBytes);
    const neurons = decodeNeurons(neuronBytes, meta);
    sim = new NeuroSim(graph, neurons, mbData);
    sim.setSense(ZERO_SENSE, new Float32Array(sim.mb.G), { pam: 0, ppl1: 0 });
    post({ t: 'ready', N: graph.N, E: graph.E, decodeMs: performance.now() - t0 });
    lastWall = performance.now();
    lastPost = lastWall;
    loop();
  } catch (err) {
    post({ t: 'error', message: String((err as Error)?.message ?? err) });
  }
}

const channel = new MessageChannel();
channel.port1.onmessage = tick;
function loop(): void {
  channel.port2.postMessage(0);
}

function tick(): void {
  const s = sim;
  if (!s) return;
  const now = performance.now();
  const wallDt = Math.min(now - lastWall, 100);
  lastWall = now;
  if (running) {
    simTarget += wallDt * speed;
    if (simTarget - s.time > MAX_BACKLOG_MS) simTarget = s.time + MAX_BACKLOG_MS; // never build up a backlog
    s.run(simTarget, now + BUDGET_MS);
  } else {
    simTarget = s.time;
  }
  wallSincePost += wallDt;
  if (now - lastPost >= FRAME_EVERY_MS) postFrame(now, s);
  if (!running) setTimeout(loop, 16); // idle while paused (no busy loop)
  else if (s.time >= simTarget) setTimeout(loop, 2);
  else loop();
}

function postFrame(now: number, s: NeuroSim): void {
  const f = s.takeFrame();
  const measured = (f.simTime - simAtPost) / Math.max(1, wallSincePost);
  const ov = overload.update(now, measured, speed, f.simTime, running && s.optoCount > 0);
  if (ov) post({ t: 'overload', speed: ov.speed, since: ov.since });
  const mb = f.mb;
  const transfer: Transferable[] = [f.spikes.buffer, mb.kcActive.buffer, mb.mbon.buffer, mb.da.buffer, mb.wMean.buffer];
  if (mb.wActive) transfer.push(mb.wActive.buffer);
  post(
    {
      t: 'frame',
      simTime: f.simTime,
      dtSim: f.simTime - simAtPost,
      speed: measured,
      spikes: f.spikes,
      motor: f.motor,
      mb,
      dropped: f.dropped,
      active: f.active,
    },
    transfer,
  );
  simAtPost = f.simTime;
  lastPost = now;
  wallSincePost = 0;
}
