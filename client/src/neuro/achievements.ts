// 🪰 Neuro Lab → ⭐ Molly Stars. This page has no server connection: it notices when an experiment succeeds
// (AchievementDetector, pure logic, unit-tested) and posts it on a BroadcastChannel (NeuroLink). The game tab
// (client/src/neuroBridge.ts) forwards it to the server and sends the answer back the same way.
import type { TmKind } from '../../../shared/telemetry';
import { labOf, NEURO_CHANNEL, NEURO_LABEL, NEURO_MIN_GAP_S, parseNeuroBus, type NeuroBus, type NeuroKind } from '../../../shared/neuro';
import type { FlyPetView, FlyWhy } from '../../../shared/flypet';
import type { MotorKey, Reinforce } from './types';

export interface DetectorFrame {
  /** page clock, ms */
  now: number;
  motor: Record<MotorKey, number>;
  /** the player's own 🍬 / ⚡ buttons */
  manual: Reinforce;
  /** all dopamine given right now (Molly's coach + the player) */
  reinforce: Reinforce;
  /** how much the KC→MBON weights of the active Kenyon cells dropped since the last frame (a memory being written) */
  wDrop: number;
  /** learned valence of the smell the fly is in */
  valence: number;
  /** learned valence of every odour probed in the background */
  probes: number[];
  /** optogenetics rules switched on */
  opto: number;
}
export interface ExperimentSnap { goal: string | null; done: boolean; pi: number | null; target: number; t: number }

/** Tuning (MODEL thresholds, chosen to match what a child sees on screen). */
export const ACH = {
  /** memory: |valence| above this after the player's own dopamine wrote a memory … */
  memoryValence: 0.5,
  /** … within this many ms of that write */
  memoryWindow: 10_000,
  /** a KC→MBON weight drop that counts as "a memory was written" */
  writeDrop: 0.01,
  /** dopamine level that counts as "given" */
  daOn: 0.3,
  /** T-maze: PI in the right direction */
  tmazePI: 0.5,
  /** opto: watch the fly this long after a rule changes; ignore the first part (effects need a moment) */
  optoWatch: 8000, optoSettle: 700,
  /** opto behaviour change: a reflex motor channel rises by this many Hz (and doubles) */
  optoReflexHz: 15,
  /** opto learning change: a probed valence moves this much without any dopamine from the buttons or the coach
   *  (probes, not the smell the fly is in: walking into another smell must not count) */
  optoValence: 0.3,
  /** the same kind again (the server pays repeats only after the 🧠 research, max 5 ⭐ a day) */
  repeatMs: { reflex: 600_000, memory: 180_000, tmaze: 0, apl: 0, opto: 180_000, wormlaser: 0, wormcase: 0, wormsmell: 0, spacemars: 0 } as Record<NeuroKind, number>,
};

const REFLEX_KEYS: MotorKey[] = ['gf', 'mn9', 'groom', 'back'];
const COND = new Set(['conditionOdor', 'avoidOdor']);
const maxAbs = (xs: number[]) => xs.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

export class AchievementDetector {
  private last = new Map<NeuroKind, number>();
  private wroteAt = -Infinity;
  private ema: Record<string, number> = {};
  private emaT = -1;
  private optoBase: { from: number; motor: Record<string, number>; probes: number; walk: number; turn: number } | null = null;
  private run = { goal: null as string | null, t: 0, apl: true, mixed: false, done: false };
  private aplRuns = new Set<boolean>();
  private now = 0;

  /** kinds achieved at least once in this page session */
  readonly seen = new Set<NeuroKind>();

  private fire(kind: NeuroKind, out: NeuroKind[]) {
    const t = this.last.get(kind);
    if (t !== undefined && this.now - t < ACH.repeatMs[kind]) return;
    this.last.set(kind, this.now); this.seen.add(kind); out.push(kind);
  }

  /** a world event: 'escape' = the Giant Fiber jump */
  worldEvent(name: string, now: number): NeuroKind[] {
    this.now = now;
    const out: NeuroKind[] = [];
    if (name === 'escape') this.fire('reflex', out);
    return out;
  }

  /** an optogenetics rule was added or removed: start watching what it does */
  optoChanged(rules: number, now: number) {
    this.now = now;
    const m = { ...this.ema };
    this.optoBase = rules > 0 ? { from: now, motor: m, probes: NaN, walk: (m.walkL ?? 0) + (m.walkR ?? 0), turn: (m.turnL ?? 0) - (m.turnR ?? 0) } : null;
  }

  /** one brain frame (~30 Hz) */
  frame(f: DetectorFrame): NeuroKind[] {
    this.now = f.now;
    const out: NeuroKind[] = [];
    // smoothed motor output (τ ≈ 0.6 s), the baseline for the optogenetics check
    const dt = this.emaT < 0 ? 1000 : Math.max(0, f.now - this.emaT), k = 1 - Math.exp(-dt / 600);
    this.emaT = f.now;
    for (const key in f.motor) this.ema[key] = (this.ema[key] ?? f.motor[key as MotorKey]) + (f.motor[key as MotorKey] - (this.ema[key] ?? f.motor[key as MotorKey])) * k;
    // 🍬 memory: the player's own dopamine weakened the active synapses, and the smell now has a clear valence
    const own = f.manual.pam > ACH.daOn || f.manual.ppl1 > ACH.daOn;
    if (own && f.wDrop > ACH.writeDrop) this.wroteAt = f.now;
    if (f.now - this.wroteAt < ACH.memoryWindow && Math.max(Math.abs(f.valence), maxAbs(f.probes)) > ACH.memoryValence) this.fire('memory', out);
    // 💡 optogenetics changed behaviour or learning
    const B = this.optoBase;
    if (B && f.opto > 0) {
      if (Number.isNaN(B.probes)) B.probes = maxAbs(f.probes);
      const el = f.now - B.from;
      if (el > ACH.optoWatch) this.optoBase = null;
      else if (el > ACH.optoSettle) {
        const noDA = f.reinforce.pam < 0.05 && f.reinforce.ppl1 < 0.05;
        const reflex = REFLEX_KEYS.some(key => { const b = B.motor[key] ?? 0, v = this.ema[key] ?? 0; return v > b + ACH.optoReflexHz && v > 2 * b; });
        const walk = (this.ema.walkL ?? 0) + (this.ema.walkR ?? 0), turn = (this.ema.turnL ?? 0) - (this.ema.turnR ?? 0);
        const moved = (B.walk > 20 && walk < 0.4 * B.walk) || Math.abs(turn - B.turn) > 20;
        const learned = noDA && Math.abs(maxAbs(f.probes) - B.probes) > ACH.optoValence;
        if (reflex || moved || learned) { this.fire('opto', out); this.optoBase = null; }
      }
    }
    return out;
  }

  /** the experiment state (polled a few times a second); apl = the APL brake right now */
  experiment(e: ExperimentSnap, apl: boolean, now: number): NeuroKind[] {
    this.now = now;
    const out: NeuroKind[] = [], R = this.run;
    if (e.goal !== R.goal || e.t < R.t - 1) Object.assign(R, { goal: e.goal, apl, mixed: false, done: false });
    R.t = e.t;
    if (apl !== R.apl) R.mixed = true;
    if (e.done && !R.done && e.goal && COND.has(e.goal)) {
      R.done = true;
      // 🧭 the T-maze test finished with PI ≥ 0.5 in the direction the training asked for
      if (e.pi !== null && e.target !== 0 && e.target * e.pi >= ACH.tmazePI) this.fire('tmaze', out);
      // 🧪 the APL experiment: a whole conditioning run with the brake ON and another with it OFF
      if (!R.mixed) {
        this.aplRuns.add(R.apl);
        if (this.aplRuns.size === 2) { this.fire('apl', out); this.aplRuns.clear(); }
      }
    } else if (e.done) R.done = true;
    return out;
  }
}

// ------------------------------------------------------------------ the BroadcastChannel link to the game tab
interface Bus { postMessage(m: unknown): void; onmessage: ((e: { data: unknown }) => void) | null; close(): void }
export interface LinkOptions {
  /** make the channel (tests pass a fake); null = BroadcastChannel is missing */
  channel?: () => Bus | null;
  onChange(): void;
  /** called each time a game tab becomes linked */
  onLinked?(): void;
  onStars(m: Extract<NeuroBus, { t: 'neuroStars' }>): void;
  /** 🪰 Fly School: a logged-in game tab answered a ping (pet = the server's pet state, missing on an old game tab) or passed on the server's reply */
  onPet?(pet: FlyPetView | undefined, why?: FlyWhy): void;
  pingMs?: number;
  /** no answer for this long → "open Leo Planet" */
  lostMs?: number;
  /** ms clock (tests pass a fake one) */
  clock?: () => number;
}

/** Achievements go to the server ONE at a time: it ignores any that comes sooner than NEURO_MIN_GAP_S after another (spam guard),
 *  so the next one waits that long; one with no answer (ignored, or lost on the way) is sent again, a few times. */
export const LINK = { gapMs: NEURO_MIN_GAP_S * 1000 + 500, retryMs: 6000, tries: 5 };

export class NeuroLink {
  /** null = not known yet; true = a logged-in game tab answers; false = no game tab (or not logged in) */
  linked: boolean | null = null;
  /** the game tab says the profile is a little astronaut (U9): the Neuro Lab opens the little path */
  little = false;
  private bus: Bus | null;
  /** waiting for the server's answer, oldest first, one per kind (tries = times sent) */
  private queue: { kind: NeuroKind; ts: number; tries: number }[] = [];
  private sentAt = -Infinity;
  private nextAt = -Infinity;
  private wake = 0;
  private lastPong = -Infinity;
  private started = 0;
  private timer = 0;
  constructor(private o: LinkOptions) {
    this.bus = (o.channel ?? (() => (typeof BroadcastChannel === 'undefined' ? null : (new BroadcastChannel(NEURO_CHANNEL) as unknown as Bus))))();
    if (this.bus) this.bus.onmessage = e => this.onMessage(e.data);
  }
  private clock = () => (this.o.clock ?? (() => performance.now()))();
  start() {
    this.started = this.clock();
    this.ping();
    if (typeof window !== 'undefined') this.timer = window.setInterval(() => this.ping(), this.o.pingMs ?? 3000);
  }
  stop() { if (this.timer) clearInterval(this.timer); if (this.wake) clearTimeout(this.wake); this.bus?.close(); this.bus = null; }
  /** ask for a game tab; also re-checks whether the last one went away */
  ping() {
    const now = this.clock();
    this.bus?.postMessage({ t: 'neuroPing' } satisfies NeuroBus);
    const lost = this.o.lostMs ?? 7000;
    this.setLinked(now - this.lastPong < lost ? true : now - this.started >= Math.min(1500, lost) || !this.bus ? false : null);
    this.flush();
  }
  /** an experiment succeeded: send it now, or keep it until a game tab shows up */
  achieve(kind: NeuroKind, ts = Date.now()) {
    if (!this.queue.some(q => q.kind === kind)) this.queue.push({ kind, ts, tries: 0 }); // the same kind again while it waits: one answer is enough
    this.flush();
  }
  /** 📊 telemetry number for the game tab (dropped when no game tab is linked; never queued) */
  tm(k: Extract<TmKind, 'neuro_open' | 'neuro_goal'>, v: number) {
    if (this.linked && this.bus) this.bus.postMessage({ t: 'neuroTm', k, v } satisfies NeuroBus);
  }
  /** 🪰 Fly School message for the game tab (dropped when no game tab is linked: FlySchool keeps it and sends it again) */
  fly(m: Extract<NeuroBus, { t: 'neuroFly' | 'neuroFlyAct' }>) {
    if (this.linked && this.bus) this.bus.postMessage(m);
  }
  get pending() { return this.queue.length; }
  /** send the oldest waiting achievement when it is time (called on every change, on every ping, and by its own timer) */
  private flush() {
    if (this.wake) { clearTimeout(this.wake); this.wake = 0; }
    if (!this.linked || !this.bus || !this.queue.length) return;
    const now = this.clock();
    if (now >= this.nextAt) {
      while (this.queue.length && this.queue[0].tries >= LINK.tries) this.queue.shift(); // never answered: give up on it
      const q = this.queue[0]; if (!q) return;
      q.tries++; this.sentAt = now; this.nextAt = now + LINK.retryMs;
      this.bus.postMessage({ t: 'neuroAch', kind: q.kind, ts: q.ts } satisfies NeuroBus);
    }
    if (!this.o.clock && typeof setTimeout !== 'undefined') this.wake = setTimeout(() => { this.wake = 0; this.flush(); }, Math.max(50, this.nextAt - now)) as unknown as number;
  }
  /** the server answered about a kind: it is paid (or refused), the next one can go after the gap */
  private answered(kind: NeuroKind) {
    const q = this.queue[0];
    if (!q || q.kind !== kind || !q.tries) return;
    this.queue.shift(); this.nextAt = this.sentAt + LINK.gapMs;
    this.flush();
  }
  private setLinked(v: boolean | null) {
    if (v === this.linked) return;
    this.linked = v; this.o.onChange();
    if (v) this.o.onLinked?.();
    this.flush();
  }
  private onMessage(d: unknown) {
    const m = parseNeuroBus(d);
    if (m?.t === 'neuroPong') {
      if (m.little !== this.little) { this.little = m.little; this.o.onChange(); }
      if (m.ready) { this.lastPong = this.clock(); this.setLinked(true); this.o.onPet?.(m.pet); }
    }
    else if (m?.t === 'neuroFlyState') this.o.onPet?.(m.pet, m.why);
    else if (m?.t === 'neuroStars') { this.answered(m.kind); this.o.onStars(m); }
  }
}

// ------------------------------------------------------------------ words
export function achText(kind: NeuroKind, lang: 'en' | 'ru', linked: boolean | null) {
  const l = NEURO_LABEL[kind][lang];
  if (linked) return lang === 'ru' ? `🧪 ${l} — отправляю в Leo Planet…` : `🧪 ${l} — sending to Leo Planet…`;
  return lang === 'ru' ? `🧪 ${l}! Открой Leo Planet в другой вкладке, чтобы получить Molly Stars.` : `🧪 ${l}! Open Leo Planet in another tab to collect Molly Stars.`;
}
export function starsText(m: { kind: NeuroKind; stars: number; first: boolean; text: string }, lang: 'en' | 'ru') {
  if (lang === 'en') return m.text;
  const l = NEURO_LABEL[m.kind].ru;
  return m.stars > 0 ? `⭐ +${m.stars} Molly Stars${m.first ? ' — впервые!' : ''} ${l}` : `${labOf(m.kind)}: ${l}. Сегодня без звёзд: лимит или нужно исследование 🧠 «Как учится мушка» в лаборатории Molly.`;
}
export const linkHint = (lang: 'en' | 'ru') => (lang === 'ru' ? '⭐ Открой Leo Planet в другой вкладке, чтобы получать Molly Stars' : '⭐ Open Leo Planet in another tab to collect Molly Stars');
