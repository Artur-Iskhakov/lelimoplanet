import { describe, expect, it } from 'vitest';
import { World, MODEL, type MBInput } from '../../client/src/neuro/world';
import { ExperimentRunner, NARRATION_EN, STATUS_EN, defaultCoach, type GoalKind } from '../../client/src/neuro/experiments';
import { ODORS, ODOR_IDS, innateValence, odorEncoder, odorVector } from '../../client/src/neuro/odors';
import type { OdorId } from '../../client/src/neuro/odors';
import { FLY_GOAL_ODORS } from '../../server/flygoal';

const sum = (a: Float32Array) => a.reduce((x, y) => x + y, 0);

/** A stand-in for the brain: motor Hz straight from the senses and drives (the real L1 does this through the connectome). */
function motorOf(w: World) {
  const s = w.sense(), d = w.drives();
  return {
    mn9: s.spiking.sugar * 0.6, gf: Math.max(s.spiking.loomL, s.spiking.loomR) > 60 ? 60 : 0, groom: Math.max(s.spiking.joL, s.spiking.joR) > 100 ? 20 : 0,
    walkL: d.walkL, walkR: d.walkR, turnL: d.steerL, turnR: d.steerR, back: 0,
  };
}

describe('odour library', () => {
  it('keeps ids in sync with the server list and gives saturating vectors', () => {
    expect([...ODOR_IDS].sort()).toEqual([...FLY_GOAL_ODORS].sort());
    const g = ['DM1', 'VA2', 'DM5', 'DL5'];
    const v1 = odorVector(g, { vinegar: 0.2 }), v2 = odorVector(g, { vinegar: 0.4, blue: 1 });
    expect(v1[0]).toBeGreaterThan(0); expect(v1[0]).toBeLessThan(0.5);
    expect(v2[0]).toBeGreaterThan(v1[0]); expect(v2[3]).toBeGreaterThan(0.4);
    for (const x of odorVector(g, { vinegar: 50 })) expect(x).toBeLessThan(1);
    expect(odorVector(g, { nope: 3 }).every(x => x === 0)).toBe(true);
  });
  it('the cached encoder writes into the given buffer and matches odorVector', () => {
    const g = ['DM1', 'VA2', 'DM5', 'DL5', 'DL2d'];
    const enc = odorEncoder(g);
    expect(odorEncoder(g)).toBe(enc);
    const buf = new Float32Array(g.length);
    const mix = { vinegar: 0.9, teal: 0.5, nope: 1 };
    expect(enc.encode(mix, buf)).toBe(buf);
    expect([...buf]).toEqual([...odorVector([...g], mix)]);
    enc.encode({}, buf);
    expect(buf.every(x => x === 0)).toBe(true);
  });
  it('vinegar: six glomeruli, DM5 and a lower innate valence when strong (Semmelhack & Wang 2009)', () => {
    expect(Object.keys(ODORS.find(o => o.id === 'vinegar')!.profile).sort()).toEqual(['DM1', 'DM2', 'DM4', 'DP1m', 'VA2', 'VM2']);
    const g = ['DM1', 'DM5'];
    expect(odorVector(g, { vinegar: 0.6 })[1]).toBe(0);
    expect(odorVector(g, { vinegar: 1 })[1]).toBeGreaterThan(0.5);
    expect(innateValence('vinegar', 0.3)).toBeCloseTo(0.3);
    expect(innateValence('vinegar', 1)).toBeCloseTo(-0.2);
    expect(innateValence('blue', 1)).toBe(0);
  });
});

describe('world sensors', () => {
  it('plume gradient points to the source', () => {
    const w = new World({ seed: 3 });
    w.resetFly({ x: 0, y: 0, th: -Math.PI / 2 }); // facing up, right = +x
    w.addOdor('blue', 9, -4, 1);
    let s = w.sense();
    expect(sum(s.odorR)).toBeGreaterThan(sum(s.odorL));
    expect(s.conc.blue).toBeGreaterThan(0);
    w.clearObjects(); w.addOdor('blue', -9, -4, 1);
    s = w.sense();
    expect(sum(s.odorL)).toBeGreaterThan(sum(s.odorR));
    expect(sum(s.odorMean)).toBeGreaterThan(0);
  });
  it('sugar under the head gives sugar Hz; a fed fly tastes it less', () => {
    const w = new World();
    w.resetFly({ x: 0, y: 0, th: 0 });
    w.addDrop(MODEL.headReach, 0, 'sugar');
    expect(w.sense().spiking.sugar).toBe(110);
    w.setHunger(0);
    expect(w.sense().spiking.sugar).toBeLessThan(60);
    w.clearObjects(); w.addDrop(MODEL.headReach, 0, 'bitter');
    expect(w.sense().spiking.bitter).toBe(160);
  });
  it('looming from the left drives the left eye', () => {
    const w = new World();
    w.resetFly({ x: 0, y: 0, th: 0 });
    w.loomFrom('L');
    for (let i = 0; i < 10; i++) w.update(33, {});
    const s = w.sense().spiking;
    expect(s.loomL).toBeGreaterThan(s.loomR);
    w.clearObjects(); w.loomFrom('R');
    for (let i = 0; i < 10; i++) w.update(33, {});
    expect(w.sense().spiking.loomR).toBeGreaterThan(w.sense().spiking.loomL);
  });
  it('a puff on one side drives that Johnston organ', () => {
    const w = new World();
    w.resetFly({ x: 0, y: 0, th: 0 });
    w.touchAntenna('R');
    const s = w.sense().spiking;
    expect(s.joR).toBe(160); expect(s.joL).toBe(0);
  });
});

describe('navigation glue', () => {
  const meanSteer = (valence: number, side: 1 | -1) => {
    const w = new World({ seed: 5 });
    w.resetFly({ x: 0, y: 0, th: -Math.PI / 2 });
    w.addOdor('blue', 9 * side, -4, 1);
    let acc = 0; const n = 300;
    for (let i = 0; i < n; i++) { w.resetFly({ x: 0, y: 0, th: -Math.PI / 2 }); w.update(33, {}, { valence }); const d = w.drives(); acc += d.steerR - d.steerL; }
    return acc / n;
  };
  it('positive valence + more smell on the right turns right, negative turns away', () => {
    expect(meanSteer(0.8, 1)).toBeGreaterThan(3);
    expect(meanSteer(-0.8, 1)).toBeLessThan(-3);
    expect(meanSteer(0.8, -1)).toBeLessThan(-3);
  });
  it('per-odour valence decides between two odours', () => {
    const w = new World({ seed: 6 });
    w.resetFly({ x: 0, y: 0, th: -Math.PI / 2 });
    w.addOdor('blue', 8, -4, 1); w.addOdor('orange', -8, -4, 1);
    const mb: MBInput = { valence: 0, byOdor: { blue: 0.9, orange: 0 } };
    let acc = 0;
    for (let i = 0; i < 300; i++) { w.resetFly({ x: 0, y: 0, th: -Math.PI / 2 }); w.update(33, {}, mb); acc += w.drives().steerR - w.drives().steerL; }
    expect(acc / 300).toBeGreaterThan(3);
  });
  it('stays inside the arena and is deterministic for a seed', () => {
    const run = (seed: number) => {
      const w = new World({ seed });
      let maxR = 0;
      for (let i = 0; i < 60 * 30; i++) { w.update(33, motorOf(w), { valence: 0 }); maxR = Math.max(maxR, Math.hypot(w.fly.x, w.fly.y)); }
      return { maxR, x: w.fly.x, y: w.fly.y, th: w.fly.th };
    };
    const a = run(11), b = run(11), c = run(12);
    expect(a.maxR).toBeLessThan(MODEL.arenaR);
    expect(a).toEqual(b);
    expect(a.x).not.toBe(c.x);
  });
  it('the fly walks (a few mm/s to 20 mm/s)', () => {
    const w = new World({ seed: 2 });
    let dist = 0, px = w.fly.x, py = w.fly.y;
    for (let i = 0; i < 20 * 30; i++) { w.update(33, motorOf(w), { valence: 0 }); dist += Math.hypot(w.fly.x - px, w.fly.y - py); px = w.fly.x; py = w.fly.y; }
    expect(dist / 20).toBeGreaterThan(3); expect(dist / 20).toBeLessThan(20);
  });
  it('eating sugar makes the fly fed and emits events', () => {
    const w = new World({ seed: 2 });
    w.resetFly({ x: 0, y: 0, th: 0 });
    w.addDrop(MODEL.headReach, 0, 'sugar', 1);
    const names = new Set<string>();
    for (let i = 0; i < 6 * 30; i++) { w.update(33, { ...motorOf(w), walkL: 0, walkR: 0, turnL: 0, turnR: 0 }); for (const e of w.eventsSince(0).events) names.add(e.name); }
    expect(names.has('tasted')).toBe(true); expect(names.has('ateSugar')).toBe(true); expect(names.has('fed')).toBe(true);
    expect(w.hunger).toBeLessThan(0.3);
  });
  it('the giant fiber makes the fly escape and land', () => {
    const w = new World({ seed: 2 });
    w.resetFly({ x: 0, y: 0, th: 0 });
    w.loomFrom('L');
    const names: string[] = [];
    for (let i = 0; i < 4 * 30; i++) { w.update(33, motorOf(w)); }
    for (const e of w.eventsSince(0).events) names.push(e.name);
    expect(names).toContain('escape'); expect(names).toContain('landed');
    expect(Math.hypot(w.fly.x, w.fly.y)).toBeLessThan(MODEL.arenaR);
  });
  it('behaviour does not depend on the frame time: 16 ms vs 33 ms steps give the same path statistics', () => {
    const stats = (dt: number) => {
      let dist = 0, turn = 0, T = 0, diff = 0, nDiff = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const w = new World({ seed });
        w.addOdor('vinegar', 8, -6, 0.6);
        let px = w.fly.x, py = w.fly.y, pth = w.fly.th, th1 = w.fly.th, t1 = 0;
        for (let t = 0; t < 60_000; t += dt) {
          w.update(dt, motorOf(w), { valence: 0 });
          dist += Math.hypot(w.fly.x - px, w.fly.y - py); turn += Math.abs(w.fly.th - pth);
          px = w.fly.x; py = w.fly.y; pth = w.fly.th;
          // heading diffusion: squared heading change over 1 s windows (sensitive to the noise time constants)
          if (t - t1 >= 1000) { diff += (w.fly.th - th1) ** 2; nDiff++; th1 = w.fly.th; t1 = t; }
        }
        T += 60;
      }
      return { speed: dist / T, turnRate: turn / T, diffusion: diff / nDiff };
    };
    const a = stats(16), b = stats(33);
    console.log(`path stats: 16 ms ${a.speed.toFixed(2)} mm/s, ${a.turnRate.toFixed(2)} rad/s, ${a.diffusion.toFixed(2)} rad²/s | 33 ms ${b.speed.toFixed(2)} mm/s, ${b.turnRate.toFixed(2)} rad/s, ${b.diffusion.toFixed(2)} rad²/s`);
    expect(Math.abs(a.speed / b.speed - 1)).toBeLessThan(0.2);
    expect(Math.abs(a.turnRate / b.turnRate - 1)).toBeLessThan(0.3);
    expect(Math.abs(a.diffusion / b.diffusion - 1)).toBeLessThan(0.15); // the old fixed dt = 1/30 s gave 0.85 vs 1.20
  });
  it('strong vinegar raises the DM5 narration event', () => {
    const w = new World({ seed: 2 });
    w.resetFly({ x: 0, y: 0, th: 0 });
    w.addOdor('vinegar', 1.5, 0, 1.2);
    w.update(33, {});
    expect(w.eventsSince(0).events.some(e => e.name === 'vinegarTooStrong')).toBe(true);
  });
});

/** Closed loop with the stand-in brain + a toy memory: dopamine while a smell is on moves that smell's valence. */
function closedLoop(goal: GoalKind, seed: number, secs: number, params: Record<string, unknown> = {}, child?: (st: ReturnType<ExperimentRunner['state']>) => { pam: number; ppl1: number }) {
  const w = new World({ seed });
  const r = new ExperimentRunner();
  const byOdor: Partial<Record<OdorId, number>> = {};
  r.start(goal, { seed, ...params });
  const dt = 33, narr: string[] = [];
  for (let i = 0; i < secs * 1000 / dt && !r.state().done; i++) {
    const smell = w.sense();
    const here = Object.keys(smell.conc).concat(Object.keys(w.ambient)) as OdorId[];
    const valence = here.length ? (byOdor[here[0]] ?? 0) : 0;
    w.update(dt, motorOf(w), { valence, byOdor });
    const manual = child ? child(r.state()) : undefined;
    const coach = r.tick(dt, w, { valence } as any, manual);
    const re = manual ? { pam: Math.max(coach.pam, manual.pam), ppl1: Math.max(coach.ppl1, manual.ppl1) } : coach;
    for (const o of w.odorIdsInPlay()) {
      if (re.pam > 0) byOdor[o] = Math.min(1, (byOdor[o] ?? 0) + re.pam * 0.4 * dt / 1000);
      if (re.ppl1 > 0) byOdor[o] = Math.max(-1, (byOdor[o] ?? 0) - re.ppl1 * 0.4 * dt / 1000);
    }
    for (const n of r.drainNarration()) narr.push(n.key);
  }
  return { w, r, narr, byOdor, state: r.state() };
}

describe('experiments', () => {
  it('findFood: finds the sugar in most trials and gives natural reward', () => {
    const { state, narr } = closedLoop('findFood', 4, 400);
    expect(state.done).toBe(true);
    expect(state.curve.length).toBe(8);
    expect(state.curve.filter(p => p.ok).length).toBeGreaterThanOrEqual(5);
    expect(narr).toContain('coach.reward');
    expect(narr).toContain('trial.success');
  });
  it('conditionOdor: naive PI near 0, trained PI clearly positive', () => {
    // 2 naive trials per fly is too few for one fly's PI (it is -1, 0 or +1), so pool the naive choices of 8 flies
    let good = 0, naive = 0, nNaive = 0;
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    for (const seed of seeds) {
      const { state } = closedLoop('conditionOdor', seed, 400, { coach: true });
      expect(state.done).toBe(true);
      const base = state.curve.filter(p => p.phase === 'baseline'), test = state.curve.filter(p => p.phase === 'test');
      expect(base.length).toBeGreaterThan(0); expect(test.length).toBeGreaterThan(4);
      naive += base[base.length - 1].value * base.length; nNaive += base.length; // running PI × n = n_blue − n_orange
      if ((state.pi ?? 0) > 0.4) good++;
    }
    console.log(`stand-in brain: pooled naive PI ${(naive / nNaive).toFixed(2)} over ${nNaive} choices, trained PI > 0.4 in ${good}/${seeds.length}`);
    expect(good).toBeGreaterThanOrEqual(6);
    expect(Math.abs(naive / nNaive)).toBeLessThan(0.5);
  });
  it('avoidOdor: trained PI negative', () => {
    const { state } = closedLoop('avoidOdor', 7, 400, { coach: true });
    expect(state.target).toBe(-1);
    expect(state.pi ?? 0).toBeLessThan(-0.3);
  });
  it('without the coach no dopamine is given in training (manual mode)', () => {
    const w = new World({ seed: 1 });
    const r = new ExperimentRunner(); r.setCoach(false); r.start('conditionOdor', { baseline: false });
    let maxPam = 0;
    for (let i = 0; i < 20 * 30; i++) { w.update(33, motorOf(w)); maxPam = Math.max(maxPam, r.tick(33, w, null).pam); }
    expect(r.state().phase).toBe('training');
    expect(maxPam).toBe(0);
  });
  it('escape and groom reflex goals measure latency', () => {
    const e = closedLoop('escape', 2, 120);
    expect(e.state.done).toBe(true);
    expect(e.state.curve.filter(p => p.ok).length).toBeGreaterThanOrEqual(4);
    expect(e.state.curve[0].value).toBeLessThan(1.5);
    const g = closedLoop('groom', 2, 120);
    expect(g.state.done).toBe(true);
    expect(g.state.curve.filter(p => p.ok).length).toBeGreaterThanOrEqual(3);
  });
});

describe('kid flow: conditioning with the coach off', () => {
  it('coach defaults: off for conditioning, on for findFood; the protocol is 2 naive + 3 rounds + 6 test trials', () => {
    expect(defaultCoach('conditionOdor')).toBe(false);
    expect(defaultCoach('avoidOdor')).toBe(false);
    expect(defaultCoach('findFood')).toBe(true);
    const r = new ExperimentRunner(); r.start('conditionOdor');
    expect(r.state().coach).toBe(false);
    r.start('findFood'); expect(r.state().coach).toBe(true);
    r.start('conditionOdor', { coach: true }); expect(r.state().coach).toBe(true);
    const { state } = closedLoop('conditionOdor', 1, 400, { coach: true });
    expect(state.curve.filter(p => p.phase === 'baseline').length).toBe(2);
    expect(state.curve.filter(p => p.phase === 'test').length).toBe(6);
  });
  it('a child who presses 🍬 in the window trains the fly; the window is exposed; no help is needed', () => {
    let sawWindow = false;
    const { state, narr, byOdor } = closedLoop('conditionOdor', 2, 400, {}, st => {
      const win = st.dopamineWindow;
      if (win?.active) { sawWindow = true; expect(win.kind).toBe('reward'); expect(win.odor).toBe('blue'); }
      return { pam: win?.active && win.msLeft < 700 ? 1 : 0, ppl1: 0 }; // presses a little late, still inside the window
    });
    expect(sawWindow).toBe(true);
    expect(state.hits).toBe(3); expect(state.missedTotal).toBe(0);
    expect(narr).toContain('train.now.reward'); expect(narr).toContain('train.hit'); expect(narr).not.toContain('coach.helps');
    expect(byOdor.blue ?? 0).toBeGreaterThan(byOdor.orange ?? 0);
    expect(state.pi ?? 0).toBeGreaterThan(0.3);
  });
  it('the manual window is child-sized (2.5 s); a tap shorter than 0.3 s does not count, 0.3 s does', () => {
    const run = (pressMs: number) => {
      const w = new World({ seed: 4 });
      const r = new ExperimentRunner(); r.start('conditionOdor', { baseline: false });
      let winMs = 0, since = -1;
      for (let i = 0; i < 70 * 30 && r.state().phase !== 'test'; i++) {
        w.update(33, motorOf(w));
        const st = r.state(), win = st.dopamineWindow;
        if (win?.active) { winMs += 33; if (since < 0) since = st.t; } else since = -1;
        const press = win?.active && st.t - since < pressMs ? 1 : 0;
        r.tick(33, w, null, { pam: press, ppl1: 0 });
      }
      return { st: r.state(), winMs: winMs / 3 };
    };
    const tap = run(200), hold = run(400);
    expect(tap.winMs).toBeGreaterThan(2300); expect(tap.winMs).toBeLessThan(2700);
    expect(tap.st.hits).toBe(0); expect(tap.st.missedTotal).toBe(3);
    expect(hold.st.hits).toBe(3); expect(hold.st.missedTotal).toBe(0);
  });
  it('two missed windows in a row: Molly steps in (coach.helps) and gives the dopamine while the odour is still on', () => {
    const w = new World({ seed: 1 });
    const r = new ExperimentRunner(); r.start('avoidOdor', { baseline: false });
    const narr: string[] = []; const helpT: number[] = []; let windows = 0, wasActive = false;
    for (let i = 0; i < 70 * 30 && r.state().phase !== 'test'; i++) {
      w.update(33, motorOf(w));
      const out = r.tick(33, w, null, { pam: 0, ppl1: 0 });
      const st = r.state();
      if (st.dopamineWindow?.active && !wasActive) windows++;
      wasActive = !!st.dopamineWindow?.active;
      if (out.ppl1 > 0) { helpT.push(st.t); expect(w.ambient.orange ?? 0).toBeGreaterThan(0); expect(st.dopamineWindow?.coachHelping).toBe(true); }
      expect(out.pam).toBe(0);
      narr.push(...r.drainNarration().map(n => n.key));
    }
    expect(windows).toBe(3);
    expect(narr.filter(k => k === 'train.missed').length).toBe(1);
    expect(narr.filter(k => k === 'coach.helps').length).toBe(2); // rounds 2 and 3
    expect(r.state().missedTotal).toBe(3);
    expect(helpT.length).toBeGreaterThan(50); // about 2 × 1 s at 33 ms
    expect(NARRATION_EN['coach.helps']).toContain('Molly helps');
  });
  it('narration and status texts name the odours only through {odor} / {control}', () => {
    for (const t of [...Object.values(NARRATION_EN), ...Object.values(STATUS_EN)]) expect(t).not.toMatch(/\b(Blue|Orange|blue|orange|Teal)\b/);
    expect(NARRATION_EN['phase.test']).toContain('{odor}'); expect(NARRATION_EN['phase.test']).toContain('{control}');
    const r = new ExperimentRunner(); const w = new World({ seed: 3 });
    r.start('conditionOdor', { odor: 'teal', baseline: false, coach: true });
    const all: { key: string; vars: Record<string, string | number> }[] = [];
    for (let i = 0; i < 70 * 30 && !r.state().done; i++) { w.update(33, motorOf(w)); r.tick(33, w, null); all.push(...r.drainNarration()); }
    for (const n of all.filter(n => /^(phase|train|test|result)\./.test(n.key))) { expect(n.vars.odor).toBe('teal'); expect(n.vars.control).toBe('orange'); }
    expect(all.some(n => n.key === 'phase.test')).toBe(true);
  });
});

describe('T-maze', () => {
  const choose = (byOdor: Partial<Record<OdorId, number>>, n: number) => {
    let blue = 0, orange = 0;
    for (let k = 0; k < n; k++) {
      const w = new World({ seed: 100 + k, layout: 'tmaze' });
      w.setTMaze(k % 2 ? 'blue' : 'orange', k % 2 ? 'orange' : 'blue'); w.resetFly();
      let c: string | null = null;
      for (let i = 0; i < 20 * 30 && !c; i++) {
        w.update(33, motorOf(w), { valence: 0, byOdor });
        const ch = w.eventsSince(0).events.find(e => e.name === 'choice');
        if (ch) c = String(ch.data?.odor);
      }
      if (c === 'blue') blue++; else if (c === 'orange') orange++;
    }
    return { blue, orange };
  };
  it('a naive fly chooses about 50/50, a trained one goes to its odour', () => {
    const naive = choose({}, 24);
    expect(naive.blue + naive.orange).toBeGreaterThanOrEqual(20);
    expect(Math.abs(naive.blue - naive.orange)).toBeLessThan(naive.blue + naive.orange - 6);
    const trained = choose({ blue: 0.9, orange: 0 }, 24);
    expect(trained.blue).toBeGreaterThanOrEqual(trained.orange * 3);
    expect(trained.blue).toBeGreaterThanOrEqual(18);
  });
  it('the fly stays in the corridors', () => {
    const w = new World({ seed: 9, layout: 'tmaze' });
    w.setTMaze('blue', 'orange');
    for (let i = 0; i < 30 * 30; i++) {
      w.update(33, motorOf(w), { valence: 0 });
      expect(w.isFree(w.fly.x, w.fly.y, 0)).toBe(true);
    }
  });
});
