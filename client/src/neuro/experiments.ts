// 🪰 Neuro Lab: goals, trials, success metrics and the auto-coach ("Molly trains the fly"). Pure logic, no DOM.
// The runner sets up the World for each trial, watches its events, scores the result and returns the dopamine
// the coach wants to give (the page merges it with the player's own 🍬 / ⚡ buttons).
//
// MODEL (not from the connectome): the protocols (timings), the reward shaping rule and the natural reward pulse.
// Protocol after Tully & Quinn 1985; reward by sugar activates PAM neurons: Liu et al. 2012, Huetteroth et al. 2015.

import { mulberry32 } from '../../../shared/rng';
import type { MBFrame, Reinforce } from './types';
import type { OdorId } from './odors';
import type { World } from './world';

export type GoalKind = 'findFood' | 'conditionOdor' | 'avoidOdor' | 'escape' | 'groom' | 'free';
export type Phase = 'idle' | 'baseline' | 'training' | 'test' | 'trial' | 'done';

export interface GoalCard { kind: GoalKind; emoji: string; name: { en: string; ru: string }; blurb: { en: string; ru: string }; learns: boolean }
export const GOALS: readonly GoalCard[] = [
  { kind: 'findFood', emoji: '🍬', name: { en: 'Find the sugar', ru: 'Найди сахар' }, blurb: { en: 'Follow the smell to a sugar drop. Eating sugar is a reward.', ru: 'Иди на запах к капле сахара. Сахар для мушки награда.' }, learns: true },
  { kind: 'conditionOdor', emoji: '🔵', name: { en: 'Teach: Blue = treat', ru: 'Научи: Синий = вкусно' }, blurb: { en: 'Pair Blue smell with a reward, then test it in a T-maze.', ru: 'Сочетай синий запах с наградой, потом проверь в Т-лабиринте.' }, learns: true },
  { kind: 'avoidOdor', emoji: '🟠', name: { en: 'Teach: Orange = danger', ru: 'Научи: Оранжевый = опасно' }, blurb: { en: 'Pair Orange smell with a zap, then test it in a T-maze.', ru: 'Сочетай оранжевый запах с ударом, потом проверь в Т-лабиринте.' }, learns: true },
  { kind: 'escape', emoji: '🦅', name: { en: 'Escape the shadow', ru: 'Убеги от тени' }, blurb: { en: 'A shadow grows and the Giant Fiber makes the fly jump. A reflex.', ru: 'Тень растёт, гигантское волокно заставляет мушку прыгнуть. Рефлекс.' }, learns: false },
  { kind: 'groom', emoji: '🧹', name: { en: 'Clean your antennae', ru: 'Почисти усики' }, blurb: { en: 'Air on the antenna starts grooming. Innate.', ru: 'Воздух на усик запускает чистку. Врождённое.' }, learns: false },
  { kind: 'free', emoji: '🌐', name: { en: 'Explore', ru: 'Исследуй' }, blurb: { en: 'No goal. The fly wanders and you play.', ru: 'Без цели. Мушка гуляет, а ты играешь.' }, learns: false },
];

export interface GoalParams {
  odor?: OdorId; control?: OdorId;
  /** number of trials (findFood, escape, groom) or test trials (conditioning) */
  trials?: number;
  /** conditioning: naive test before training (default true) */
  baseline?: boolean;
  seed?: number;
  /** auto-coach on/off for this run (default: defaultCoach(goal)) */
  coach?: boolean;
  /** conditioning, coach off: length of the child's dopamine window in ms (default 2500). The little path uses 8000 (U11). */
  windowMs?: number;
  /**
   * 🎓 Fly School (stages `sugar` and `groom`): the trial waits for the player. Nothing happens until tap(): findFood has
   * no bead (tap drops it where the player says), groom has no puff. A trial that runs out of time waits again (no fail
   * state). findFood then succeeds only on `ateSugar` (MN9 feeding), not on the first touch.
   */
  byTap?: boolean;
}

/**
 * Default of the auto-coach per goal. Conditioning goals start with the coach OFF: the child gives the dopamine at the
 * right moment (state().dopamineWindow), and Molly steps in only after two missed windows in a row. findFood: ON (shaping).
 */
export function defaultCoach(goal: GoalKind): boolean {
  return !(goal === 'conditionOdor' || goal === 'avoidOdor');
}

/** Conditioning with the coach off: the moment the child should press 🍬 / ⚡ (the CS odour is on). */
export interface DopamineWindow {
  /** true during the reinforcement window (show a big "🍬 NOW!" / "⚡ NOW!") */
  active: boolean;
  kind: 'reward' | 'punish';
  /** the odour that must be paired (CS) */
  odor: OdorId;
  /** ms left in the window (0 when not active) */
  msLeft: number;
  /** Molly is giving the dopamine herself right now (after two missed windows in a row) */
  coachHelping: boolean;
}

export interface CurvePoint {
  /** 1-based index of the point */
  n: number;
  /** findFood: seconds to food; conditioning: running PI; escape / groom: latency, s */
  value: number;
  phase: Phase;
  /** trial succeeded (found the food, escaped, groomed) */
  ok?: boolean;
}

export interface Narration { key: string; vars: Record<string, string | number>; t: number }

export interface ExperimentState {
  goal: GoalKind | null;
  params: GoalParams;
  phase: Phase;
  /** 1-based number of the current trial within the phase (0 = none) */
  trial: number;
  /** trials planned in this phase */
  trials: number;
  /** 0..1 over the whole experiment */
  progress: number;
  curve: CurvePoint[];
  /** what the y axis means: 'seconds' | 'PI' */
  curveKind: 'seconds' | 'PI';
  /** dashed line (PI: 0), null if none */
  chance: number | null;
  /** latest metric (s or PI) */
  value: number | null;
  /** performance index so far (conditioning only) */
  pi: number | null;
  /** for conditioning: +1 want positive PI (approach), -1 want negative PI (avoid) */
  target: 1 | -1 | 0;
  /** 0..1 how well the goal is reached right now */
  success: number;
  /** i18n key of the status line and its variables */
  status: string;
  statusVars: Record<string, string | number>;
  coach: boolean;
  done: boolean;
  /** sim time inside the experiment, ms */
  t: number;
  /** (conditioning training, coach OFF only) the dopamine window of the current CS presentation; null otherwise */
  dopamineWindow: DopamineWindow | null;
  /** reinforcement windows missed in a row by the child (manual mode); 2 → Molly steps in */
  missed: number;
  /** all windows missed in this run / all windows hit (manual dopamine during the window) */
  missedTotal: number;
  hits: number;
}

// ------------------------------------------------------------ MODEL protocol constants
const P = {
  /** findFood: give up after this, ms */
  foodTimeout: 25_000,
  /** 🎓 byTap (Fly School `sugar`): a longer try. With the real brain 65 % of flies eat within 25 s, more within 40 s (tests/neuro/sugarreach.test.ts) */
  foodTimeoutTap: 40_000,
  foodGap: 2000,
  /** findFood: shaping reward when the distance shrinks by more than this, mm */
  shapeStep: 3, shapePulse: 700, shapeLevel: 0.5,
  /** natural reward when eating sugar: pulse length (renewed while eating), ms */
  naturalPulse: 1500,
  /** vinegar strength at the food: below the DM5 switch (0.7) so it stays attractive */
  foodOdor: 0.6,
  /** conditioning round = clean air → CS odour (dopamine in its last part) → clean air → control odour, ms.
   *  The clean-air gaps must be several times the KC eligibility trace (τ = 1.5 s, mushroom.ts): otherwise the
   *  dopamine also reaches the trace of the PREVIOUS odour (trace conditioning) and the control odour gets learned too.
   *  Real T-maze protocols also separate the odours by clean air (Tully & Quinn 1985). 1 s of dopamine per pairing. */
  csOn: 4000, reinforceFrom: 2000, reinforceTo: 3000, gap: 6000, rounds: 3,
  /** coach off: after this many missed windows in a row Molly gives the dopamine herself, right after the window (CS still on) */
  helpAfterMisses: 2,
  /** coach off: the child's window is child-sized (2.5 s of the 4 s CS); a hit = at least manualHitMs of the right dopamine in it */
  manualFrom: 1000, manualTo: 3500, manualHitMs: 300,
  /** Molly's help after the missed window: 1 s of dopamine with the CS still on (the CS is held 0.5 s longer in that round) */
  helpFrom: 3500, helpTo: 4500,
  /** ambient odour concentration during training */
  ambient: 0.8,
  /** kid-length protocol: 2 naive + 6 test T-maze trials (about 3 min of sim time in all) */
  baselineTrials: 2, testTrials: 6,
  /** T-maze: no choice after this, ms; time between trials, ms */
  tmazeTimeout: 14_000, tmazeGap: 1200,
  escapeTrials: 5, escapeWaitMin: 1500, escapeWaitMax: 3000, escapeTimeout: 6000, escapeGap: 2500,
  groomTrials: 4, groomPuffEvery: 450, groomTimeout: 5000, groomGap: 2000,
};

export function mergeReinforce(a: Reinforce, b: Reinforce): Reinforce { return { pam: Math.max(a.pam, b.pam), ppl1: Math.max(a.ppl1, b.ppl1) }; }
const NO_DA: Reinforce = { pam: 0, ppl1: 0 };

type Stage =
  | { k: 'setup' }
  | { k: 'trial'; t0: number }       // a trial is running
  | { k: 'gap'; t0: number; len: number }  // pause after a trial
  | { k: 'round'; t0: number; step: number }; // conditioning training: step 0 clean air, 1 CS on, 2 clean air, 3 control on

export class ExperimentRunner {
  private goal: GoalKind | null = null;
  private params: GoalParams = {};
  private phase: Phase = 'idle';
  private stage: Stage = { k: 'setup' };
  private t = 0;
  private trialN = 0;
  private trialsInPhase = 0;
  private round = 0;
  private curve: CurvePoint[] = [];
  private nCS = 0; private nCtrl = 0;
  private rng = mulberry32(1);
  private cursor = -1;
  private narr: Narration[] = [];
  private coachOn = true;
  private pending = false;
  private rewardUntil = 0;
  private shapeUntil = 0;
  private bestDist = Infinity;
  private target: { x: number; y: number } | null = null;
  private status = 'status.idle';
  private statusVars: Record<string, string | number> = {};
  private lastValue: number | null = null;
  private lastSuccess = 0;
  private csLeft = true;
  private threatAt = 0;
  private threatOn = false;
  private lastPuff = 0;
  private puffs = 0;
  private memoryNoted = false;
  private cs: OdorId = 'blue'; private ctrl: OdorId = 'orange';
  private punish = false;
  /** byTap: the trial is waiting for tap() */
  private waitTap = false;
  private manual: Reinforce = NO_DA;
  // manual (coach off) dopamine windows
  private missedRow = 0; private missedTotal = 0; private hits = 0;
  private windowHit = false; private windowJudged = false; private helping = false; private pressMs = 0;
  private win: DopamineWindow | null = null;
  /** end of the child's dopamine window (ms into the CS) and the 1 s of Molly's help right after it */
  private mTo() { return P.manualFrom + (this.params.windowMs ?? P.manualTo - P.manualFrom); }

  /** Auto-coach on/off ("Molly trains the fly"). */
  setCoach(on: boolean) { this.coachOn = on; }
  get coach() { return this.coachOn; }

  /** Start a goal. The world is set up on the next tick(). */
  start(goal: GoalKind, params: GoalParams = {}) {
    this.goal = goal; this.params = { ...params };
    this.coachOn = params.coach ?? defaultCoach(goal);
    this.missedRow = 0; this.missedTotal = 0; this.hits = 0; this.windowHit = false; this.windowJudged = false; this.helping = false; this.win = null;
    this.rng = mulberry32(params.seed ?? 1);
    this.phase = 'idle'; this.stage = { k: 'setup' }; this.t = 0; this.trialN = 0; this.round = 0;
    this.curve = []; this.nCS = 0; this.nCtrl = 0; this.narr = []; this.pending = true; this.cursor = -1;
    this.rewardUntil = 0; this.shapeUntil = 0; this.lastValue = null; this.lastSuccess = 0; this.memoryNoted = false;
    this.punish = goal === 'avoidOdor'; this.waitTap = false;
    const o = params.odor ?? (goal === 'avoidOdor' ? 'orange' : 'blue');
    this.cs = o; this.ctrl = params.control ?? (o === 'orange' ? 'blue' : 'orange');
    this.status = 'status.starting'; this.statusVars = {};
  }
  /** byTap trials: true while the runner waits for the player's tap */
  get waiting() { return this.waitTap; }
  /**
   * 🎓 byTap: the player's tap starts the trial. findFood: a sugar bead with its vinegar cloud drops at `at` (mm);
   * groom: the air puffs begin. Returns false when no trial is waiting (the tap did nothing).
   */
  tap(world: World, at?: { x: number; y: number }): boolean {
    if (!this.params.byTap || !this.waitTap || this.stage.k !== 'trial') return false;
    if (this.goal === 'findFood') {
      if (!at) return false;
      world.addDrop(at.x, at.y, 'sugar'); world.addOdor('vinegar', at.x, at.y, P.foodOdor, 6);
      this.target = { x: at.x, y: at.y }; this.bestDist = Math.hypot(world.fly.x - at.x, world.fly.y - at.y);
    } else if (this.goal !== 'groom') return false;
    this.waitTap = false; this.stage = { k: 'trial', t0: this.t };
    return true;
  }
  stop() { this.goal = null; this.phase = 'idle'; this.status = 'status.idle'; this.pending = false; this.win = null; }

  /** Pending narration lines (the page translates `key`, fills `vars`). */
  drainNarration(): Narration[] { const n = this.narr; this.narr = []; return n; }
  private say(key: string, vars: Record<string, string | number> = {}) { this.narr.push({ key, vars, t: this.t }); }
  private setStatus(key: string, vars: Record<string, string | number> = {}) { this.status = key; this.statusVars = vars; }

  state(): ExperimentState {
    const g = this.goal;
    const cond = g === 'conditionOdor' || g === 'avoidOdor';
    const total = this.totalSteps();
    const done = this.phase === 'done';
    let progress = done ? 1 : total > 0 ? Math.min(1, this.doneSteps() / total) : 0;
    if (g === 'free' || !g) progress = g === 'free' ? 1 : 0;
    const pi = cond ? this.currentPI() : null;
    const target = g === 'conditionOdor' ? 1 : g === 'avoidOdor' ? -1 : 0;
    return {
      goal: g, params: this.params, phase: this.phase, trial: this.trialN, trials: this.trialsInPhase, progress, curve: this.curve,
      curveKind: cond ? 'PI' : 'seconds', chance: cond ? 0 : null, value: this.lastValue, pi, target,
      success: cond && pi !== null ? Math.max(0, Math.min(1, target * pi)) : this.lastSuccess,
      status: this.status, statusVars: this.statusVars, coach: this.coachOn, done, t: this.t,
      dopamineWindow: this.win && !this.coachOn ? { ...this.win } : null, missed: this.missedRow, missedTotal: this.missedTotal, hits: this.hits,
    };
  }

  // ------------------------------------------------------------ progress bookkeeping
  private nTest() { return this.params.trials ?? P.testTrials; }
  private nBase() { return this.params.baseline === false ? 0 : P.baselineTrials; }
  private totalSteps() {
    switch (this.goal) {
      case 'findFood': return this.params.trials ?? 8;
      case 'escape': return this.params.trials ?? P.escapeTrials;
      case 'groom': return this.params.trials ?? P.groomTrials;
      case 'conditionOdor': case 'avoidOdor': return this.nBase() + P.rounds + this.nTest();
      default: return 0;
    }
  }
  private doneSteps() {
    switch (this.goal) {
      case 'conditionOdor': case 'avoidOdor': {
        if (this.phase === 'baseline') return this.trialN - 1 + 0;
        if (this.phase === 'training') return this.nBase() + this.round;
        if (this.phase === 'test') return this.nBase() + P.rounds + this.trialN - 1;
        return 0;
      }
      default: return Math.max(0, this.trialN - 1);
    }
  }
  private currentPI(): number | null {
    const n = this.nCS + this.nCtrl;
    return n > 0 ? (this.nCS - this.nCtrl) / n : null;
  }

  // ------------------------------------------------------------ main loop
  /**
   * One tick of sim time. Returns the reinforcement the coach (and natural reward) wants to give.
   * mb may be null before the brain is ready. `manual` = the dopamine the player gives right now (🍬 / ⚡ buttons):
   * the runner only watches it (to score the dopamine windows when the coach is off); the page still merges it.
   */
  tick(dtMs: number, world: World, mb: MBFrame | null, manual?: Reinforce): Reinforce {
    const out: Reinforce = { pam: 0, ppl1: 0 };
    if (!this.goal) return out;
    this.manual = manual ?? NO_DA;
    if (this.pending) { this.pending = false; this.cursor = world.lastEventId; this.begin(world); }
    this.t += dtMs;
    const ev = world.eventsSince(this.cursor); this.cursor = ev.last;
    for (const e of ev.events) if (e.name === 'vinegarTooStrong') this.say('odor.vinegarTooStrong');

    switch (this.goal) {
      case 'findFood': this.tickFood(world, ev.events, out); break;
      case 'conditionOdor': case 'avoidOdor': this.tickCond(world, ev.events, out, dtMs); break;
      case 'escape': this.tickEscape(world, ev.events); break;
      case 'groom': this.tickGroom(world, ev.events); break;
      default: break;
    }
    // memory formed: first time the learned valence of the current smell passes 0.3
    if (mb && !this.memoryNoted && Math.abs(mb.valence) > 0.3 && (this.goal === 'conditionOdor' || this.goal === 'avoidOdor' || this.goal === 'findFood')) {
      this.memoryNoted = true; this.say('mem.formed', { valence: Math.round(mb.valence * 100) / 100 });
    }
    if (this.t < this.rewardUntil) out.pam = Math.max(out.pam, 1);
    if (this.t < this.shapeUntil) out.pam = Math.max(out.pam, P.shapeLevel);

    return out;
  }

  private begin(world: World) {
    world.clearObjects(); world.setHunger(1);
    switch (this.goal) {
      case 'free':
        world.setLayout('arena'); world.demoDrops(); this.phase = 'trial'; this.setStatus('status.free'); this.say('goal.free.start'); break;
      case 'findFood':
        world.setLayout('arena'); this.phase = 'trial'; this.trialsInPhase = this.params.trials ?? 8;
        this.say('goal.findFood.start'); this.beginFoodTrial(world); break;
      case 'escape':
        world.setLayout('arena'); this.phase = 'trial'; this.trialsInPhase = this.params.trials ?? P.escapeTrials;
        this.say('goal.escape.start'); this.beginEscapeTrial(world); break;
      case 'groom':
        world.setLayout('arena'); this.phase = 'trial'; this.trialsInPhase = this.params.trials ?? P.groomTrials;
        this.say('goal.groom.start'); this.beginGroomTrial(world); break;
      case 'conditionOdor': case 'avoidOdor':
        this.say(this.punish ? 'goal.avoid.start' : 'goal.condition.start', { odor: this.cs, control: this.ctrl });
        if (this.nBase() > 0) this.enterPhase('baseline', world); else this.enterPhase('training', world);
        break;
      default: break;
    }
  }

  private finish() { this.phase = 'done'; this.setStatus('status.done'); this.say('goal.done'); }

  // ------------------------------------------------------------ findFood
  private beginFoodTrial(world: World) {
    this.trialN++;
    world.clearObjects(); world.setLayout('arena'); world.setHunger(1);
    if (this.params.byTap) {
      // 🎓 no bead yet: the fly starts in the middle and the player's tap drops the sugar (tap())
      world.resetFly({ x: 0, y: 3, th: -Math.PI / 2 });
      this.target = null; this.bestDist = Infinity; this.waitTap = true;
      this.stage = { k: 'trial', t0: this.t };
      this.setStatus('status.food.search', { n: this.trialN, total: this.trialsInPhase });
      return;
    }
    const a = this.rng() * Math.PI * 2, r = 9 + this.rng() * 6;
    const fx = Math.cos(a) * r, fy = Math.sin(a) * r;
    // fly starts on the far side, at least 14 mm from the food
    const b = a + Math.PI + (this.rng() - 0.5) * 1.2, rs = 6 + this.rng() * 8;
    const sx = Math.cos(b) * rs, sy = Math.sin(b) * rs;
    world.addDrop(fx, fy, 'sugar'); world.addOdor('vinegar', fx, fy, P.foodOdor, 6);
    world.resetFly({ x: sx, y: sy, th: this.rng() * Math.PI * 2 });
    this.target = { x: fx, y: fy }; this.bestDist = Math.hypot(sx - fx, sy - fy);
    this.stage = { k: 'trial', t0: this.t };
    this.setStatus('status.food.search', { n: this.trialN, total: this.trialsInPhase });
    this.say('trial.start', { n: this.trialN, total: this.trialsInPhase });
  }
  private tickFood(world: World, events: { name: string; data?: Record<string, unknown> }[], out: Reinforce) {
    const s = this.stage;
    if (s.k === 'trial') {
      if (this.waitTap) { s.t0 = this.t; return; }
      const el = this.t - s.t0, byTap = this.params.byTap === true, limit = byTap ? P.foodTimeoutTap : P.foodTimeout;
      let found = false;
      for (const e of events) {
        if (e.name === 'ateSugar') this.rewardUntil = Math.max(this.rewardUntil, this.t + P.naturalPulse); // natural reward
        if ((!byTap && e.name === 'tasted' && e.data?.kind === 'sugar') || e.name === 'ateSugar') found = true;
      }
      if (found) {
        const sec = el / 1000;
        this.rewardUntil = Math.max(this.rewardUntil, this.t + P.naturalPulse);
        this.curve.push({ n: this.curve.length + 1, value: sec, phase: 'trial', ok: true });
        this.lastValue = sec; this.lastSuccess = Math.max(0, 1 - el / limit);
        this.say('trial.success', { n: this.trialN, seconds: Math.round(sec * 10) / 10 });
        this.say('coach.reward', { why: 'natural' });
        this.stage = { k: 'gap', t0: this.t, len: P.foodGap }; this.setStatus('status.food.eating', { seconds: Math.round(sec * 10) / 10 });
        return;
      }
      // coach: shaping, a short reward when the fly got more than 3 mm closer to the food
      if (this.coachOn && this.target && world.fly.fly <= 0) {
        const d = Math.hypot(world.fly.x - this.target.x, world.fly.y - this.target.y);
        // (the goal odour is present within about 3 sigma = 18 mm of the food; the fly can only be rewarded for what it can smell)
        if (d < 20 && d < this.bestDist - P.shapeStep) { this.bestDist = d; this.shapeUntil = this.t + P.shapePulse; this.say('coach.reward', { why: 'shaping' }); }
      }
      if (el > limit) {
        this.curve.push({ n: this.curve.length + 1, value: limit / 1000, phase: 'trial', ok: false });
        this.lastValue = limit / 1000; this.lastSuccess = 0;
        this.say('trial.timeout', { n: this.trialN });
        if (byTap) { world.clearObjects(); this.target = null; this.waitTap = true; s.t0 = this.t; } // 🎓 no fail state: wait for the next tap
        else this.stage = { k: 'gap', t0: this.t, len: 1000 };
      }
    } else if (s.k === 'gap' && this.t - s.t0 >= s.len) {
      if (this.trialN >= this.trialsInPhase) this.finish(); else this.beginFoodTrial(world);
    }
    void out;
  }

  // ------------------------------------------------------------ conditioning
  private enterPhase(p: Phase, world: World) {
    this.phase = p; this.trialN = 0; this.nCS = 0; this.nCtrl = 0;
    if (p === 'baseline') { this.trialsInPhase = this.nBase(); this.say('phase.baseline', this.ov()); this.beginTmazeTrial(world); }
    else if (p === 'training') { this.trialsInPhase = P.rounds; this.round = 0; this.say(this.coachOn ? 'phase.training' : 'phase.training.manual', { ...this.ov(), button: this.punish ? '⚡' : '🍬' }); this.beginRound(world); }
    else if (p === 'test') { this.trialsInPhase = this.nTest(); this.win = null; this.say('phase.test', this.ov()); this.beginTmazeTrial(world); }
  }
  private beginRound(world: World) {
    this.round++;
    world.clearObjects(); world.setLayout('arena'); world.setHunger(1); world.resetFly();
    this.stage = { k: 'round', t0: this.t, step: 0 };
    this.applyRoundStep(world, 0);
    this.say('train.round', { ...this.ov(), round: this.round, rounds: P.rounds });
  }
  private applyRoundStep(world: World, step: number) {
    world.ambient = {};
    const v = { ...this.ov(), round: this.round };
    if (step === 1) {
      world.ambient = { [this.cs]: P.ambient }; this.say('train.cs', v);
      this.setStatus(this.coachOn ? 'status.train.cs' : 'status.train.cs.manual', { ...v, button: this.punish ? '⚡' : '🍬' });
      this.windowHit = false; this.windowJudged = false; this.helping = false; this.pressMs = 0;
      this.win = this.coachOn ? null : { active: false, kind: this.punish ? 'punish' : 'reward', odor: this.cs, msLeft: 0, coachHelping: false };
    } else if (step === 3) { world.ambient = { [this.ctrl]: P.ambient }; this.win = null; this.say('train.control', v); this.setStatus('status.train.control', v); }
    else { this.win = null; this.setStatus('status.train.gap', v); }
  }
  private beginTmazeTrial(world: World) {
    this.trialN++;
    world.clearObjects(); world.setLayout('tmaze'); world.setHunger(1);
    this.csLeft = this.trialN === 1 ? this.rng() < 0.5 : !this.csLeft; // sides alternate: no side bias
    world.setTMaze(this.csLeft ? this.cs : this.ctrl, this.csLeft ? this.ctrl : this.cs);
    world.resetFly();
    this.stage = { k: 'trial', t0: this.t };
    this.setStatus('status.tmaze', { ...this.ov(), n: this.trialN, total: this.trialsInPhase });
  }
  private tickCond(world: World, events: { name: string; data?: Record<string, unknown> }[], out: Reinforce, dtMs: number) {
    const s = this.stage;
    if (s.k === 'round') {
      const el = this.t - s.t0;
      // the CS is held until Molly's help is over (helpTo > csOn); the clean-air gap after it stays 6 s
      // coach: reinforcement by the protocol, only while the CS odour is on
      if (s.step === 1 && el >= P.reinforceFrom && el < P.reinforceTo) {
        if (this.coachOn) {
          if (this.punish) out.ppl1 = 1; else out.pam = 1;
          if (el - P.reinforceFrom < 60) this.say(this.punish ? 'coach.punish' : 'coach.reward', { ...this.ov(), why: 'protocol' });
        }
      }
      if (s.step === 1 && !this.coachOn) this.manualWindow(el, dtMs, out);
      // (after manualWindow: it may start Molly's help on this very tick, and the CS must stay on for it)
      const dur = s.step % 2 === 1 ? Math.max(P.csOn, this.helping ? this.mTo() + (P.helpTo - P.helpFrom) : this.mTo()) : P.gap;
      if (el >= dur) {
        const next = s.step + 1;
        if (next >= 4) {
          if (this.round >= P.rounds) { world.ambient = {}; this.enterPhase('test', world); } else this.beginRound(world);
        } else { this.stage = { k: 'round', t0: this.t, step: next }; this.applyRoundStep(world, next); }
      }
      return;
    }
    if (s.k === 'trial') {
      const el = this.t - s.t0;
      const ch = events.find(e => e.name === 'choice');
      if (ch) {
        const odor = ch.data?.odor as OdorId | null;
        if (odor === this.cs) this.nCS++; else if (odor === this.ctrl) this.nCtrl++;
        const pi = this.currentPI() ?? 0;
        const wanted = this.punish ? odor === this.ctrl : odor === this.cs;
        this.curve.push({ n: this.curve.length + 1, value: pi, phase: this.phase });
        this.lastValue = pi;
        this.say('test.choice', { ...this.ov(), n: this.trialN, chosen: odor ?? 'none', side: String(ch.data?.side ?? ''), good: wanted ? 1 : 0 });
        this.say('test.pi', { ...this.ov(), pi: Math.round(pi * 100) / 100, n: this.nCS + this.nCtrl, k: this.nCS });
        this.stage = { k: 'gap', t0: this.t, len: P.tmazeGap };
      } else if (el > P.tmazeTimeout) {
        this.say('test.nochoice', { ...this.ov(), n: this.trialN });
        this.stage = { k: 'gap', t0: this.t, len: 200 };
      }
      return;
    }
    if (s.k === 'gap' && this.t - s.t0 >= s.len) {
      if (this.trialN >= this.trialsInPhase) {
        if (this.phase === 'baseline') this.enterPhase('training', world);
        else {
          const pi = this.currentPI() ?? 0;
          this.say('result.pi', { ...this.ov(), pi: Math.round(pi * 100) / 100, n: this.nCS + this.nCtrl, k: this.nCS, good: this.target_() * pi > 0.3 ? 1 : 0 });
          this.finish();
        }
      } else this.beginTmazeTrial(world);
    }
    void out;
  }
  private target_() { return this.punish ? -1 : 1; }
  /** narration variables of a conditioning run: {odor} = the trained (CS) odour, {control} = the other one */
  private ov(): Record<string, string> { return { odor: this.cs, control: this.ctrl }; }

  /**
   * Coach OFF: the child gives the dopamine. Window = [manualFrom, manualTo) of the CS presentation (2.5 s, child-sized;
   * the coach's own protocol stays 1 s); a hit = at least manualHitMs of manual dopamine of the right kind inside it. Two misses in a row → Molly gives it right after the window, while the
   * CS is still on (helpFrom..helpTo), and keeps helping until the child hits a window again.
   */
  private manualWindow(el: number, dtMs: number, out: Reinforce) {
    const w = this.win;
    if (!w) return;
    const mTo = this.mTo(), inWin = el >= P.manualFrom && el < mTo;
    const pressed = this.punish ? this.manual.ppl1 > 0 : this.manual.pam > 0;
    if (inWin) {
      if (!w.active) this.say(this.punish ? 'train.now.punish' : 'train.now.reward', this.ov());
      w.active = true; w.msLeft = mTo - el;
      if (pressed) this.pressMs += dtMs;
      if (this.pressMs >= P.manualHitMs && !this.windowHit) { this.windowHit = true; this.hits++; this.missedRow = 0; this.say('train.hit', this.ov()); }
      return;
    }
    w.active = false; w.msLeft = 0;
    if (el >= mTo && !this.windowJudged) {
      this.windowJudged = true;
      if (!this.windowHit) {
        this.missedRow++; this.missedTotal++;
        if (this.missedRow >= P.helpAfterMisses) { this.helping = true; this.say('coach.helps', this.ov()); }
        else this.say('train.missed', this.ov());
      }
    }
    if (this.helping && el >= mTo && el < mTo + (P.helpTo - P.helpFrom)) {
      if (this.punish) out.ppl1 = 1; else out.pam = 1;
      w.coachHelping = true;
    } else w.coachHelping = false;
  }

  // ------------------------------------------------------------ escape (innate reflex, no learning)
  private beginEscapeTrial(world: World) {
    this.trialN++;
    world.clearObjects(); world.setLayout('arena'); world.resetFly({ x: 0, y: 2, th: this.rng() * Math.PI * 2 });
    this.stage = { k: 'trial', t0: this.t }; this.threatAt = P.escapeWaitMin + this.rng() * (P.escapeWaitMax - P.escapeWaitMin);
    this.threatOn = false;
    this.setStatus('status.escape.wait', { n: this.trialN, total: this.trialsInPhase });
    this.say('trial.start', { n: this.trialN, total: this.trialsInPhase });
  }
  private tickEscape(world: World, events: { name: string; data?: Record<string, unknown> }[]) {
    const s = this.stage;
    if (s.k === 'trial') {
      const el = this.t - s.t0;
      if (!this.threatOn && el >= this.threatAt) { this.threatOn = true; world.loomFrom(this.rng() < 0.5 ? 'L' : 'R'); this.say('escape.shadow'); this.setStatus('status.escape.shadow', {}); }
      const esc = events.find(e => e.name === 'escape');
      if (esc && this.threatOn) {
        const lat = typeof esc.data?.latencyMs === 'number' ? esc.data.latencyMs / 1000 : (el - this.threatAt) / 1000;
        this.curve.push({ n: this.curve.length + 1, value: lat, phase: 'trial', ok: true });
        this.lastValue = lat; this.lastSuccess = Math.max(0, 1 - lat / 1.5);
        this.say('escape.jump', { seconds: Math.round(lat * 100) / 100 });
        this.stage = { k: 'gap', t0: this.t, len: P.escapeGap }; this.setStatus('status.escape.jumped', { seconds: Math.round(lat * 100) / 100 });
      } else if (this.threatOn && el - this.threatAt > P.escapeTimeout) {
        this.curve.push({ n: this.curve.length + 1, value: P.escapeTimeout / 1000, phase: 'trial', ok: false });
        this.lastValue = P.escapeTimeout / 1000; this.lastSuccess = 0; this.say('escape.miss');
        this.stage = { k: 'gap', t0: this.t, len: 500 };
      }
    } else if (s.k === 'gap' && this.t - s.t0 >= s.len && world.fly.fly <= 0) {
      if (this.trialN >= this.trialsInPhase) this.finish(); else this.beginEscapeTrial(world);
    }
  }

  // ------------------------------------------------------------ groom (innate)
  private beginGroomTrial(world: World) {
    this.trialN++;
    world.clearObjects(); world.setLayout('arena'); world.resetFly({ x: 0, y: 2, th: this.rng() * Math.PI * 2 });
    this.stage = { k: 'trial', t0: this.t }; this.lastPuff = -1e9; this.puffs = 0; this.waitTap = this.params.byTap === true;
    this.setStatus('status.groom.puff', { n: this.trialN, total: this.trialsInPhase });
    this.say('trial.start', { n: this.trialN, total: this.trialsInPhase });
  }
  private tickGroom(world: World, events: { name: string; data?: Record<string, unknown> }[]) {
    const s = this.stage;
    if (s.k === 'trial') {
      if (this.waitTap) { s.t0 = this.t; return; }
      // (byTap: the player's tap moved t0, so the first puff comes 0.6 s after the tap)
      const el = this.t - s.t0;
      if (el > 600 && el < 3600 && this.t - this.lastPuff >= P.groomPuffEvery) {
        this.lastPuff = this.t; world.touchAntenna(this.puffs % 2 === 0 ? 'L' : 'R'); this.puffs++;
        if (this.puffs === 1) this.say('groom.puff');
      }
      if (events.some(e => e.name === 'groomed')) {
        const lat = (el - 600) / 1000;
        this.curve.push({ n: this.curve.length + 1, value: Math.max(0, lat), phase: 'trial', ok: true });
        this.lastValue = Math.max(0, lat); this.lastSuccess = Math.max(0, 1 - lat / 3);
        this.say('groom.done', { seconds: Math.round(Math.max(0, lat) * 10) / 10 });
        this.stage = { k: 'gap', t0: this.t, len: P.groomGap }; this.setStatus('status.groom.done', {});
      } else if (el > P.groomTimeout) {
        this.curve.push({ n: this.curve.length + 1, value: P.groomTimeout / 1000, phase: 'trial', ok: false });
        this.lastValue = P.groomTimeout / 1000; this.lastSuccess = 0; this.say('groom.miss');
        if (this.params.byTap) { this.waitTap = true; this.lastPuff = -1e9; this.puffs = 0; s.t0 = this.t; } // 🎓 wait for the next tap
        else this.stage = { k: 'gap', t0: this.t, len: 500 };
      }
    } else if (s.k === 'gap' && this.t - s.t0 >= s.len) {
      if (this.trialN >= this.trialsInPhase) this.finish(); else this.beginGroomTrial(world);
    }
  }
}

/** All narration keys with suggested English texts (VIZ copies these into i18n; {vars} in braces). */
export const NARRATION_EN: Record<string, string> = {
  'goal.free.start': 'Free play: the fly wanders. Drop food, smells, a shadow or a puff of air and watch the brain.',
  'goal.findFood.start': 'Goal: find the sugar. The fly smells vinegar and follows it; eating sugar is a reward.',
  'goal.condition.start': 'Goal: teach the fly that {odor} means a treat. First a test, then training, then a T-maze test.',
  'goal.avoid.start': 'Goal: teach the fly that {odor} means danger. First a test, then training, then a T-maze test.',
  'goal.done': 'Experiment finished! Look at the curve.',
  'trial.start': 'Trial {n} of {total}.',
  'trial.success': 'Found the sugar in {seconds} s!',
  'trial.timeout': 'Time is up: no sugar found this time.',
  'coach.reward': 'Dopamine! Molly gives a reward.',
  'coach.punish': 'Zap! Molly gives a punishment signal (PPL1 dopamine neurons).',
  'phase.baseline': 'First a naive test: {odor} or {control}, which smell does the untrained fly choose in the T-maze?',
  'phase.training': 'Training: the smell {odor} and the dopamine come together. {control} comes alone.',
  'phase.training.manual': 'Training: you give the dopamine! Press {button} when Molly says NOW, while the fly smells {odor}.',
  'phase.test': 'Test: {odor} in one arm, {control} in the other. Where will the fly go?',
  'train.round': 'Training round {round} of {rounds}.',
  'train.cs': 'Smell on: {odor}.',
  'train.control': 'Other smell on: {control}, with no dopamine.',
  'train.now.reward': '🍬 NOW! Give the reward while the fly smells {odor}!',
  'train.now.punish': '⚡ NOW! Give the zap while the fly smells {odor}!',
  'train.hit': 'Perfect timing! Dopamine and {odor} arrived together.',
  'train.missed': 'Missed! No dopamine came while the fly smelled {odor}, so nothing was learned this time.',
  'coach.helps': 'Molly helps: dopamine right while the fly smells it — that is the trick!',
  'test.choice': 'The fly went to the {chosen} arm.',
  'test.pi': 'Performance index so far: {pi} after {n} choices.',
  'test.nochoice': 'The fly did not choose this time.',
  'result.pi': 'Result: PI = {pi} after {n} choices.',
  'mem.formed': 'A memory! The learning centre now has a clear opinion about this smell.',
  'escape.shadow': 'A shadow is growing!',
  'escape.jump': 'Giant Fiber fired, jump! {seconds} s. This is a reflex, no learning needed.',
  'escape.miss': 'The fly did not jump this time.',
  'groom.puff': 'Air on the antenna: the Johnston organ tells the brain.',
  'groom.done': 'Grooming started after {seconds} s: antennae cleaning is innate.',
  'groom.miss': 'The fly did not groom this time.',
  'odor.vinegarTooStrong': 'Too much vinegar! Another glomerulus (DM5) switches on and the fly backs off. Scientists found this in 2009.',
};
/** Status keys (the one-line state shown in the goal card). */
export const STATUS_EN: Record<string, string> = {
  'status.idle': 'No goal. Pick a card.', 'status.starting': 'Starting...', 'status.free': 'Exploring.', 'status.done': 'Done.',
  'status.food.search': 'Trial {n} of {total}: searching for sugar.', 'status.food.eating': 'Eating! Found in {seconds} s.',
  'status.train.cs': 'Round {round}: smell {odor} with dopamine.', 'status.train.cs.manual': 'Round {round}: smell {odor}. Get ready to press {button}!',
  'status.train.control': 'Round {round}: smell {control}, no dopamine.', 'status.train.gap': 'Round {round}: fresh air.',
  'status.tmaze': 'T-maze trial {n} of {total}: {odor} or {control}?',
  'status.escape.wait': 'Trial {n} of {total}: waiting for the shadow.', 'status.escape.shadow': 'Shadow coming.', 'status.escape.jumped': 'Jumped after {seconds} s.',
  'status.groom.puff': 'Trial {n} of {total}: air on the antenna.', 'status.groom.done': 'Grooming.',
};
