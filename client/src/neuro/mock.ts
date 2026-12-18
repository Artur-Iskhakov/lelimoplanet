// 🪰 Neuro Lab: a dev-only stand-in for brain.worker.ts (open /neurolab.html?mock=1).
// L2 is the REAL learning centre (mushroom.ts on the real wiring), run on the main thread.
// L1 is FAKE: Poisson spikes on the driven sensor / motor / dopamine sets and random background spikes, with
// hand-made motor rates. Use it only to develop the visuals without the 31 MB connectome. The UI shows "Demo data".
import { MushroomBody } from './mushroom';
import type { NeuronTable } from './neurons';
import { resolveCircuits } from './circuits';
import type { FromWorker, MBData, MotorKey, Reinforce, SpikingSense, ToWorker } from './types';

export interface BrainPort {
  postMessage(m: ToWorker, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null;
  terminate(): void;
}

export class MockBrain implements BrainPort {
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null = null;
  private mb: MushroomBody;
  private circ: ReturnType<typeof resolveCircuits>;
  private s: SpikingSense = { sugar: 0, bitter: 0, water: 0, joL: 0, joR: 0, loomL: 0, loomR: 0, walkL: 0, walkR: 0, steerL: 0, steerR: 0 };
  private odor: Float32Array;
  private rf: Reinforce = { pam: 0, ppl1: 0 };
  private running = true;
  private speed = 1;
  private t = 0;
  private timer = 0;
  private last = 0;
  private opto: { idx: number[]; hz: number }[] = [];
  private silent = new Set<number>();
  private backHz = 0; // MDN switched on by light (Fly School ▼): the fake L1 has no MDN circuit, so the rate is passed on
  private buf = new Uint32Array(1 << 15);

  constructor(private neurons: NeuronTable, mbData: MBData) {
    this.mb = new MushroomBody(mbData);
    this.circ = resolveCircuits(neurons);
    this.odor = new Float32Array(mbData.glomeruli.length);
  }

  postMessage(m: ToWorker) {
    switch (m.t) {
      case 'init':
        setTimeout(() => this.emit({ t: 'progress', phase: 'download', loaded: 34_400_000, total: 34_400_000 }), 50);
        setTimeout(() => this.emit({ t: 'progress', phase: 'decode' }), 120);
        setTimeout(() => { this.emit({ t: 'ready', N: this.neurons.N, E: 15_091_983, decodeMs: 0 }); this.last = performance.now(); this.timer = window.setInterval(() => this.tick(), 33); }, 300);
        break;
      case 'sense': this.s = m.s; this.odor = m.odor; this.rf = m.reinforce; break;
      case 'mb': this.mb.set(m.settings); break;
      case 'resetMemory': this.mb.resetMemory(); break;
      case 'snapshot': { const w = this.mb.snapshotWeights(); setTimeout(() => this.emit({ t: 'weights', id: m.id, w }), 0); break; }
      case 'loadWeights': try { this.mb.loadWeights(m.w); } catch { /* wrong length */ } break;
      case 'control': if (m.running !== undefined) this.running = m.running; if (m.speed !== undefined) this.speed = m.speed; break;
      case 'probe': { const p = this.mb.probe(m.odor); setTimeout(() => this.emit({ t: 'probe', id: m.id, valence: p.valence, kcActive: p.kcActive }), 0); break; }
      case 'opto': {
        this.opto = []; this.silent.clear(); this.backHz = 0;
        for (const r of m.rules) {
          const idx = this.neurons.select({ types: r.types, side: r.side });
          if (r.mode === 'on' && r.types.includes('MDN')) this.backHz = r.hz ?? 150;
          if (r.mode === 'on') this.opto.push({ idx, hz: r.hz ?? 150 }); else for (const i of idx) this.silent.add(i);
        }
        break;
      }
    }
  }
  terminate() { clearInterval(this.timer); }
  private emit(d: FromWorker) { this.onmessage?.({ data: d } as MessageEvent<FromWorker>); }

  private tick() {
    const now = performance.now(), wall = Math.min(100, now - this.last); this.last = now;
    if (!this.running) return;
    const dt = wall * this.speed;
    for (let k = 0; k < dt; k += 10) this.mb.step(Math.min(10, dt - k), this.odor, this.rf);
    this.t += dt;
    let n = 0;
    const sec = dt / 1000, b = this.buf, N = this.neurons.N;
    const fire = (idx: number[], hz: number) => {
      if (!(hz > 0)) return;
      const p = hz * sec;
      for (const i of idx) if (!this.silent.has(i) && Math.random() < p && n < b.length) b[n++] = i;
    };
    const c = this.circ, s = this.s;
    // fake L1: background chatter + driven sets + hand-made motor responses
    for (let k = 0; k < 900 * sec * 30; k++) b[n++] = Math.floor(Math.random() * N);
    fire(c.sensors.sugar.idx, s.sugar); fire(c.sensors.bitter.idx, s.bitter); fire(c.sensors.water.idx, s.water);
    fire(c.sensors.joL.idx, s.joL); fire(c.sensors.joR.idx, s.joR); fire(c.sensors.loomL.idx, s.loomL); fire(c.sensors.loomR.idx, s.loomR);
    fire(c.dopamine.DAN_PAM.idx, this.rf.pam * 120); // PPL1 is not driven in L1 (as in sim.ts)
    const motor: Record<MotorKey, number> = {
      walkL: s.walkL * 0.9, walkR: s.walkR * 0.9, turnL: s.steerL * 0.9 + s.loomR * 0.3, turnR: s.steerR * 0.9 + s.loomL * 0.3,
      mn9: Math.max(0, s.sugar * 0.6 - s.bitter * 0.5), gf: Math.max(s.loomL, s.loomR) > 90 ? 120 : 0, groom: Math.max(s.joL, s.joR) * 0.2, back: Math.max(s.loomL, s.loomR) * 0.15 + this.backHz * 0.9,
    };
    const ms = c.motors;
    fire(ms.walkL.idx, motor.walkL); fire(ms.walkR.idx, motor.walkR); fire(ms.turnL.idx, motor.turnL); fire(ms.turnR.idx, motor.turnR);
    fire(ms.mn9.idx, motor.mn9); fire(ms.gf.idx, motor.gf); fire(ms.groom.idx, motor.groom); fire(ms.back.idx, motor.back);
    for (const o of this.opto) fire(o.idx, o.hz);
    this.emit({ t: 'frame', simTime: this.t, dtSim: dt, speed: this.speed, spikes: b.slice(0, n), motor, mb: this.mb.frame(), dropped: 0, active: n });
  }
}
