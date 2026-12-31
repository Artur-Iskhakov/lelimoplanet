// 🎓 Fly School, lab-page side (docs/specs/fly-pet.md §8): FC-01 medallions, FP-16 wire pad (fake clock = model time),
// FC-03 ribbon lights only from model events, S2 glow rate, FC-04 hatch, S4 guilt words, S6/FC-09 no text box or
// off-origin link, S8 random nonces, S9 the saved fly is forgotten, and the bus protocol with the game tab.
// Slice 2 (§15.7): FS-01 seven medallions, FS-02 sugar, FS-03 danger, FS-04 groom, FS-05 brake, FS-06 ribbon, FS-07 words.
// Everything runs on model time passed in by the test (fake clock): no sleeps, no timers.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FLY_CORE, FLY_EXTRA, flyPetApply, flyView, newFlyGuard, newFlyPet, type FlyPetView, type FlyStage } from '../../shared/flypet';
import { SPACE_KEY, WORM_KEY, parseNeuroBus, type NeuroBus } from '../../shared/neuro';
import { parseClientMsg } from '../../shared/schema';
import { NeuroLink } from '../../client/src/neuro/achievements';
import {
  BEAD_HELP, BLUE_PASS, BrakeLesson, DANGER_PASS, EXTRA_HELP, FlySchool, KC_DOTS, KcDots, NO_FRAME, PET_SAVE_KEY, RIB, RIBBON, Ribbon, SCHOOL_KEY, SCHOOL_STAGES, SUGAR_MIN_MM, SugarLesson, WIRE_HZ, WIRE_MS, WirePad, YUCK_SIGNAL,
  avoidedCount, beadNeedsHelp, beadSpot, bluePassed, canStart, claimLabs, dangerPassed, firingWire, flyNonce, forgetFlySchool, groomNudge, hatchState, isWaitingFly, medallions, nextStage, pulseCount, ribbonEvents, stageLine, sugarSpot,
  type KeyStore, type RibbonFrame,
} from '../../client/src/neuro/flySchool';
import { FLY_LINES, FLY_NAMES, GUILT_EN, GUILT_RU, HARM_EN, HARM_RU, brakeRowLine, dangerResultLine } from '../../client/src/neuro/flySchoolText';
import { ExperimentRunner } from '../../client/src/neuro/experiments';
import { choiceOf, resultLine, resultPictures, type Choice } from '../../client/src/neuro/little';
import { MODEL, World } from '../../client/src/neuro/world';
import { mulberry32 } from '../../shared/rng';

const memStore = (): KeyStore & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) }; };
const view = (stages: string[], released = false, level = 0) => ({ stages: stages as FlyPetView['stages'], released, level });

describe('Fly School strip (FC-01, S5)', () => {
  const L4 = ['locked', 'locked', 'locked', 'locked'];
  it('seven medallions; the first three in order; exactly one thing pulses until the fly is out, then nothing', () => {
    expect(SCHOOL_STAGES).toEqual(['jump', 'drive', 'blue', 'sugar', 'danger', 'groom', 'brake']);
    expect(medallions(view([]))).toEqual(['next', 'todo', 'todo', ...L4]);
    expect(medallions(view(['jump']))).toEqual(['done', 'next', 'todo', ...L4]);
    expect(medallions(view(['jump', 'drive']))).toEqual(['done', 'done', 'next', ...L4]);
    expect(medallions(view(['jump', 'drive', 'blue']))).toEqual(['done', 'done', 'done', ...L4]);
    expect(nextStage(view(['jump', 'drive', 'blue']))).toBeNull();
    expect(hatchState(view(['jump', 'drive']))).toBe('closed');
    expect(hatchState(view(['jump', 'drive', 'blue']))).toBe('ready');
    expect(hatchState(view(['jump', 'drive', 'blue'], true, 1))).toBe('open');
    for (const v of [view([]), view(['jump']), view(['jump', 'drive']), view(['jump', 'drive', 'blue'])]) expect(pulseCount(v)).toBe(1);
    expect(pulseCount(view(['jump', 'drive', 'blue'], true, 1))).toBe(0); // after release nothing calls the child (S5)
    expect(pulseCount(view(['jump', 'drive', 'blue'], true, 2))).toBe(0);
  });
  it('FS-01: before the hatch stages 4-7 are grey and cannot be started; after it they are open outlines, in any order, and nothing pulses', () => {
    const core = ['jump', 'drive', 'blue'];
    for (const done of [[], ['jump'], core]) for (const s of FLY_EXTRA) expect(canStart(view(done), s), s).toBe(false);
    for (const s of FLY_CORE) expect(canStart(view([]), s)).toBe(true);
    const out = view(core, true, 1);
    expect(medallions(out)).toEqual(['done', 'done', 'done', 'open', 'open', 'open', 'open']);
    for (const s of FLY_EXTRA) expect(canStart(out, s), s).toBe(true);
    // every subset of stages 4-7, in any order: filled ones stay filled, the others stay open, and nothing ever pulses (S5, S14)
    for (let mask = 0; mask < 16; mask++) {
      const extra = FLY_EXTRA.filter((_, i) => mask & (1 << i));
      const v = view([...core, ...[...extra].reverse()], true, 2);
      expect(medallions(v).slice(3)).toEqual(FLY_EXTRA.map(s => (extra.includes(s) ? 'done' : 'open')));
      expect(medallions(v)).not.toContain('next');
      expect(pulseCount(v)).toBe(0);
      expect(nextStage(v)).toBeNull();
    }
  });
  it('GAME_RULE: 4 of 6 fills the Blue medallion', () => {
    expect(BLUE_PASS).toBe(4);
    expect([0, 3, 4, 6].map(bluePassed)).toEqual([false, false, true, true]);
  });
});

describe('stage drive: the wire pad (FP-16, fake clock = model time)', () => {
  // the body as the page sees it: motor Hz follow the drive (the real cells fire at about the drive rate)
  const motorOf = (w: World, back = 0) => { const d = w.drives(); return { mn9: 0, gf: 0, groom: 0, walkL: d.walkL, walkR: d.walkR, turnL: d.steerL, turnR: d.steerR, back }; };
  const rig = () => { const w = new World({ seed: 3 }); const pad = new WirePad(); w.setManual(pad.out); return { w, pad }; };
  const run = (w: World, pad: WirePad, ms: number, each?: (t: number) => void) => { for (let t = 33; t <= ms; t += 33) { pad.step(33); w.update(33, motorOf(w, pad.backHz())); each?.(t); } };

  it('no taps: the walk drive stays 0 for 30 s and the fly does not move', () => {
    const { w, pad } = rig();
    const x0 = w.fly.x, y0 = w.fly.y, th0 = w.fly.th;
    run(w, pad, 30_000, () => { const d = w.drives(); expect(d.walkL + d.walkR + d.steerL + d.steerR).toBe(0); });
    expect(w.fly.x).toBe(x0); expect(w.fly.y).toBe(y0); expect(w.fly.th).toBe(th0);
    expect(w.state).toBe('resting');
    expect(pad.backHz()).toBe(0);
  });
  it('one ▲ tap: P9 left and right together for 1 s of model time, then 0; the fly walked forward', () => {
    const { w, pad } = rig();
    run(w, pad, 2000);
    const y0 = w.fly.y;
    pad.tap('fwd');
    run(w, pad, 3000, t => {
      const d = w.drives();
      if (t <= WIRE_MS - 34) { expect(d.walkL, `t=${t}`).toBe(WIRE_HZ.fwd); expect(d.walkR).toBe(WIRE_HZ.fwd); }
      if (t >= WIRE_MS + 34) { expect(d.walkL, `t=${t}`).toBe(0); expect(d.walkR).toBe(0); }
      expect(d.steerL + d.steerR).toBe(0);
    });
    expect(y0 - w.fly.y).toBeGreaterThan(4); // the fly starts heading "up" (-y)
    expect(w.fly.speed).toBeCloseTo(0, 1);
  });
  it('◀ ▶ turn the whole body, ▼ backs it up; a second tap restarts the second, it does not add up', () => {
    const a = rig(); a.pad.tap('left'); run(a.w, a.pad, 1500);
    const b = rig(); b.pad.tap('right'); run(b.w, b.pad, 1500);
    expect(a.w.fly.th).toBeLessThan(-Math.PI / 2 - 0.3); expect(b.w.fly.th).toBeGreaterThan(-Math.PI / 2 + 0.3);
    expect(Math.hypot(a.w.fly.x, a.w.fly.y - 3)).toBeLessThan(0.5); // a turn on the spot
    const c = rig(); const y0 = c.w.fly.y; c.pad.tap('back');
    expect(c.pad.backHz()).toBe(WIRE_HZ.back);
    run(c.w, c.pad, 1500);
    expect(c.w.fly.y - y0).toBeGreaterThan(3); expect(c.pad.backHz()).toBe(0);
    const d = rig(); d.pad.tap('fwd'); run(d.w, d.pad, 500); d.pad.tap('fwd');
    let onMs = 0; run(d.w, d.pad, 3000, () => { if (d.pad.on('fwd')) onMs += 33; });
    expect(onMs).toBeGreaterThan(900); expect(onMs).toBeLessThanOrEqual(1000);
    expect(d.pad.taps).toBe(2);
  });
  it('without the pad the fly walks by itself again (the stage leaves no trace)', () => {
    const { w, pad } = rig(); run(w, pad, 1000);
    w.setManual(null); w.update(33, motorOf(w));
    expect(w.drives().walkL).toBeGreaterThan(0);
  });
  it('the bead starts within reach but not straight ahead; Molly helps after 90 s or 20 taps', () => {
    const fly = { x: 0, y: 3, th: -Math.PI / 2 };
    for (const n of [0, 1]) {
      const b = beadSpot(fly, n);
      expect(Math.hypot(b.x, b.y)).toBeLessThan(MODEL.arenaR - MODEL.wallMargin - 2);
      expect(Math.abs(b.x)).toBeGreaterThan(5);
    }
    expect(beadSpot(fly, 0).x).toBeCloseTo(-beadSpot(fly, 1).x, 5);
    expect(beadNeedsHelp(0, 0)).toBe(false); expect(beadNeedsHelp(BEAD_HELP.ms - 1, BEAD_HELP.taps - 1)).toBe(false);
    expect(beadNeedsHelp(BEAD_HELP.ms, 0)).toBe(true); expect(beadNeedsHelp(0, BEAD_HELP.taps)).toBe(true);
  });
  it('a child can reach the bead with taps only: ▶ then ▲ ▲', () => {
    const { w, pad } = rig(); w.resetFly({ x: 0, y: 3, th: -Math.PI / 2 });
    const b = beadSpot(w.fly, 0); w.addDrop(b.x, b.y, 'sugar');
    const cur = w.lastEventId; let tasted = false;
    const steer = () => { // what a child does by eye: turn toward the bead, else walk
      const want = Math.atan2(b.y - w.fly.y, b.x - w.fly.x); let d = want - w.fly.th; d = Math.atan2(Math.sin(d), Math.cos(d));
      pad.tap(Math.abs(d) > 0.5 ? (d > 0 ? 'right' : 'left') : 'fwd');
    };
    for (let i = 0; i < 20 && !tasted; i++) { steer(); run(w, pad, 1500); tasted = w.eventsSince(cur).events.some(e => e.name === 'tasted' && e.data?.kind === 'sugar'); }
    expect(tasted).toBe(true);
    expect(pad.taps).toBeLessThan(BEAD_HELP.taps);
  });
});

describe('chain ribbon (FC-03, S2)', () => {
  const F = (p: Partial<RibbonFrame>): RibbonFrame => ({ ...NO_FRAME, ...p });
  it('no model event → no light, in every stage, however long we wait', () => {
    for (const stage of SCHOOL_STAGES) {
      expect(ribbonEvents(stage, NO_FRAME).some(Boolean)).toBe(false);
      const r = new Ribbon();
      for (let t = 0; t < 60_000; t += 33) expect(r.step(33, stage, NO_FRAME)).toBe(false);
      expect(r.lit.some(Boolean)).toBe(false); expect(r.wire).toBeNull();
      expect(r.lit).toHaveLength(RIBBON[stage as 'jump'].length);
    }
    expect(ribbonEvents(null, F({ flying: true }))).toEqual([]);
  });
  it('jump: eye → optic lobe → Giant Fiber → body, each from its own model signal', () => {
    expect(ribbonEvents('jump', F({ loomHz: 80 }))).toEqual([true, false, false, false]);
    expect(ribbonEvents('jump', F({ loomCellHz: 40 }))).toEqual([false, true, false, false]);
    expect(ribbonEvents('jump', F({ motor: { gf: 60 } }))).toEqual([false, false, true, false]);
    expect(ribbonEvents('jump', F({ flying: true }))).toEqual([false, false, false, true]);
  });
  it('drive: light → the cells that fire → the model body; the wire shown comes from the motor readout', () => {
    expect(ribbonEvents('drive', F({ wireHz: 40 }))).toEqual([true, false, false]); // light on, cells not firing yet
    expect(ribbonEvents('drive', F({ motor: { walkL: 40, walkR: 40 } }))).toEqual([false, true, false]);
    expect(ribbonEvents('drive', F({ speed: 9 }))).toEqual([false, false, true]);
    expect(ribbonEvents('drive', F({ omega: -0.6 }))).toEqual([false, false, true]);
    expect(firingWire({ walkL: 43, walkR: 44, turnR: 9, turnL: 2 })).toBe('fwd'); // P9 itself adds a little DNa02: still ▲
    expect(firingWire({ turnL: 14 })).toBe('left'); expect(firingWire({ turnR: 14 })).toBe('right'); expect(firingWire({ back: 23 })).toBe('back');
    expect(firingWire({})).toBeNull(); expect(firingWire({ walkL: 2, walkR: 1 })).toBeNull();
    const r = new Ribbon(); r.step(33, 'drive', F({ wireHz: 12, motor: { turnL: 13 }, omega: -0.5 }));
    expect(r.lit).toEqual([true, true, true]); expect(r.wire).toBe('left');
  });
  it('blue: antenna → mushroom body → treat (dopamine) → the walk to Blue', () => {
    expect(ribbonEvents('blue', F({ smell: 0.4 }))).toEqual([true, false, false, false]);
    expect(ribbonEvents('blue', F({ smell: 0.4, kc: 90 }))).toEqual([true, true, false, false]);
    expect(ribbonEvents('blue', F({ kc: 90 }))).toEqual([false, false, false, false]); // Kenyon cells without the smell do not count
    expect(ribbonEvents('blue', F({ da: 0.9 }))).toEqual([false, false, true, false]);
    expect(ribbonEvents('blue', F({ choseCs: true }))).toEqual([false, false, false, true]);
  });
  it('one badge per step: cells are 🔬 real, the body is 🧮 model', () => {
    for (const st of FLY_CORE) { const steps = RIBBON[st]; expect(steps[steps.length - 1].badge).toBe('model'); for (const s of steps.slice(0, -1)) expect(s.badge).toBe('real'); }
    // stages 4-7 (§15.3, §15.8): walking to a smell is our model; the "danger" step and the dot count are 🧮 only (A3, C4)
    const badges = (st: FlyStage) => RIBBON[st].map(x => `${x.icon}:${x.badge}`);
    expect(badges('sugar')).toEqual(['antenna:real', 'walk:model', 'mouth:real', 'tongue:real']);
    expect(badges('danger')).toEqual(['antenna:real', 'mb:real', 'yuck:model', 'walkAway:model']);
    expect(badges('groom')).toEqual(['puff:real', 'groomCells:real', 'wipe:model']);
    expect(badges('brake')).toEqual(['kc:model']);
    for (const steps of Object.values(RIBBON)) expect(new Set(steps.map(x => x.icon)).size).toBe(steps.length);
  });
  it('FS-06 sugar: smell → walk and turn → the mouth touches sugar → MN9, each from its own model signal', () => {
    expect(ribbonEvents('sugar', F({ smell: 0.4 }))).toEqual([true, false, false, false]);
    expect(ribbonEvents('sugar', F({ speed: 3 }))).toEqual([false, true, false, false]);
    expect(ribbonEvents('sugar', F({ omega: 0.6 }))).toEqual([false, true, false, false]);
    expect(ribbonEvents('sugar', F({ sugarHz: 60 }))).toEqual([false, false, true, false]);
    expect(ribbonEvents('sugar', F({ motor: { mn9: 30 } }))).toEqual([false, false, false, true]);
    expect(ribbonEvents('sugar', F({ motor: { mn9: RIB.mn9Hz } }))).toEqual([false, false, false, false]); // at the threshold: not yet
  });
  it('FS-06 danger: smell → mushroom body → the "danger" signal (not the treat one) → the walk into the other arm', () => {
    expect(ribbonEvents('danger', F({ smell: 0.4 }))).toEqual([true, false, false, false]);
    expect(ribbonEvents('danger', F({ smell: 0.4, kc: 90 }))).toEqual([true, true, false, false]);
    expect(ribbonEvents('danger', F({ ppl1: 1 }))).toEqual([false, false, true, false]);
    expect(ribbonEvents('danger', F({ da: 1 }))).toEqual([false, false, false, false]); // a treat signal lights nothing here
    expect(ribbonEvents('danger', F({ choseOther: true }))).toEqual([false, false, false, true]);
    expect(ribbonEvents('danger', F({ choseCs: true }))).toEqual([false, false, false, false]);
  });
  it('FS-06 groom: air on the antennae → the grooming cells → the front legs wipe', () => {
    expect(ribbonEvents('groom', F({ joHz: 160 }))).toEqual([true, false, false]);
    expect(ribbonEvents('groom', F({ motor: { groom: 12 } }))).toEqual([false, true, false]);
    expect(ribbonEvents('groom', F({ groomBody: 0.8 }))).toEqual([false, false, true]);
    expect(ribbonEvents('groom', F({ groomBody: 0.4 }))).toEqual([false, false, false]);
  });
  it('FS-06 brake: the dots step lights only while the fly smells something and Kenyon cells are active', () => {
    expect(ribbonEvents('brake', F({ kc: 300 }))).toEqual([false]);
    expect(ribbonEvents('brake', F({ smell: 0.5 }))).toEqual([false]);
    expect(ribbonEvents('brake', F({ smell: 0.5, kc: 300 }))).toEqual([true]);
  });
  it('S16: the "danger" glow lights at most 3 times a second even if the signal flickers every frame', () => {
    const r = new Ribbon(); let ons = 0;
    for (let i = 0; i < 300; i++) { const was = r.lit[2]; r.step(33, 'danger', F({ ppl1: i % 2 ? 1 : 0 })); if (!was && r.lit[2]) ons++; }
    expect(ons).toBeGreaterThan(0); expect(ons / (300 * 0.033)).toBeLessThanOrEqual(3);
  });
  it('a light is a soft glow: it stays on a moment, then goes out; never more than 3 lights a second even if the signal flickers', () => {
    const r = new Ribbon();
    r.step(33, 'jump', F({ motor: { gf: 80 } }));
    expect(r.lit[2]).toBe(true);
    let t = 0; while (r.lit[2] && t < 5000) { r.step(33, 'jump', NO_FRAME); t += 33; }
    expect(t).toBeGreaterThanOrEqual(Ribbon.HOLD_MS - 33); expect(t).toBeLessThan(Ribbon.HOLD_MS + 67);
    // a signal that flips every frame for 10 s
    const q = new Ribbon(); let rises = 0, was = false;
    for (let i = 0; i < 303; i++) { q.step(33, 'jump', i % 2 ? F({ motor: { gf: 80 } }) : NO_FRAME); if (q.lit[2] && !was) rises++; was = q.lit[2]; }
    expect(rises).toBeLessThanOrEqual(3 * 10); expect(rises).toBeLessThanOrEqual(10); // in fact about once: the glow holds
    // on for one frame, off for a long time, again and again: the dark gap is kept
    const g = new Ribbon(); rises = 0; was = false;
    for (let i = 0; i < 3030; i++) { g.step(3.3, 'jump', i % 3 === 0 ? F({ motor: { gf: 80 } }) : NO_FRAME); if (g.lit[2] && !was) rises++; was = g.lit[2]; }
    expect(rises).toBeLessThanOrEqual(3 * 10);
    expect((Ribbon.HOLD_MS + Ribbon.GAP_MS) / 1000 * 3).toBeGreaterThan(1); // on + dark > 1/3 s
  });
});

describe('Fly School in this browser + the game tab (FC-01, FC-04, S8, S9)', () => {
  /** a fake game tab + server: applies shared/flypet rules the way server/world/flypet.ts does and answers like neuroBridge */
  function rig(store = memStore(), seed = 7) {
    let now = 0;
    const sent: NeuroBus[] = [];
    const S = newFlyPet(), G = newFlyGuard();
    let foreign = 0, changes = 0;
    const school: FlySchool = new FlySchool({ store, post: m => { sent.push(m); }, clock: () => now, rand: mulberry32(seed), onChange: () => { changes++; }, onForeign: () => { foreign++; } });
    /** deliver everything the lab sent to the "server", send each reply back */
    const deliver = () => {
      for (const m of sent.splice(0)) {
        expect(parseNeuroBus(JSON.parse(JSON.stringify(m)))).toEqual(m); // what we post passes the bus validator
        const c = m.t === 'neuroFly' ? { t: 'flypet' as const, act: 'stage' as const, stage: m.stage, ts: m.ts } : { t: 'flypet' as const, act: 'release' as const };
        expect(parseClientMsg(JSON.stringify(c))).toEqual(c); // … and what the game tab forwards passes the server's zod schema
        const r = flyPetApply(S, G, c, now);
        school.onServer(flyView(S), r.why);
      }
    };
    const pong = () => school.onServer(flyView(S));
    const wait = (ms: number) => { now += ms; school.pump(); };
    return { school, store, sent, S, deliver, pong, wait, get foreign() { return foreign; }, get changes() { return changes; }, tick: (ms: number) => { now += ms; } };
  }

  it('stages count only in order; finishing one out of order or again before release is just play', () => {
    const r = rig();
    expect(r.school.finish('drive')).toBe('play'); expect(r.school.finish('blue')).toBe('play');
    expect(r.school.view.stages).toEqual([]);
    expect(r.school.finish('jump')).toBe('stage'); expect(r.school.finish('jump')).toBe('play');
    expect(r.school.finish('drive')).toBe('stage'); expect(r.school.finish('blue')).toBe('stage');
    expect(r.school.view.stages).toEqual(['jump', 'drive', 'blue']);
    expect(r.sent).toEqual([]); // no game tab: nothing is posted
  });
  it('no game tab: progress is kept in localStorage and survives a reload (FC-01)', () => {
    const r = rig(); r.school.finish('jump'); r.school.finish('drive');
    const again = rig(r.store);
    expect(again.school.view).toEqual({ stages: ['jump', 'drive'], released: false, level: 0 });
    expect(medallions(again.school.view).slice(0, 3)).toEqual(['done', 'done', 'next']);
    expect(r.store.m.get(SCHOOL_KEY)).not.toMatch(/name|callsign/i);
  });
  it('a broken or hand-edited store never gives a medallion out of order or an early release', () => {
    const st = memStore(); st.setItem(SCHOOL_KEY, JSON.stringify({ stages: ['blue', 'jump', 'nope'], released: true, level: 9, practice: [{ stage: 'x', ts: 1 }] }));
    expect(rig(st).school.view).toEqual({ stages: ['jump'], released: false, level: 0 });
    st.setItem(SCHOOL_KEY, '{oops'); expect(rig(st).school.view.stages).toEqual([]);
  });
  it('on link the kept stages go to the server one at a time, in order, ≥ 1 s apart (the server refuses faster)', () => {
    const r = rig(); for (const s of FLY_CORE) r.school.finish(s);
    r.pong();
    expect(r.sent.map(m => m.t === 'neuroFly' && m.stage)).toEqual(['jump']);
    r.deliver(); expect(r.sent).toEqual([]); // the answer came, but it is too soon for the next one
    r.wait(500); expect(r.sent).toEqual([]);
    r.wait(900); expect(r.sent.map(m => m.t === 'neuroFly' && m.stage)).toEqual(['drive']);
    r.deliver(); r.wait(FlySchool.SEND_GAP_MS); r.deliver();
    expect(r.S.stages).toEqual(['jump', 'drive', 'blue']);
    r.wait(FlySchool.SEND_GAP_MS); expect(r.sent).toEqual([]); // nothing left: the hatch was not tapped
    expect(r.S.released).toBe(false);
  });
  it('linked: each finished stage is sent with a random nonce (not a time); a repeat of the same message is a dup, not a second stage', () => {
    const r = rig(); r.pong();
    r.tick(5000); r.school.finish('jump');
    const m = r.sent[0] as Extract<NeuroBus, { t: 'neuroFly' }>;
    expect(m).toMatchObject({ t: 'neuroFly', stage: 'jump' });
    expect(Number.isInteger(m.ts)).toBe(true); expect(m.ts).toBeGreaterThanOrEqual(0); expect(m.ts).toBeLessThanOrEqual(1e15);
    expect(Math.abs(m.ts - Date.now())).toBeGreaterThan(1e6); // not a wall-clock time
    // the answer is lost: after the back-off the SAME nonce goes again
    r.sent.length = 0; r.tick(FlySchool.SEND_GAP_MS * 2 + 1); r.school.pump();
    expect(r.sent[0]).toEqual(m);
    const seen = new Set<number>(); for (let i = 0; i < 200; i++) seen.add(flyNonce());
    expect(seen.size).toBe(200);
    for (const n of seen) { expect(Number.isInteger(n)).toBe(true); expect(n).toBeLessThanOrEqual(1e15); }
  });
  it('hatch: closed until the three stages are done; a tap releases once and sends neuroFlyAct release (FC-04)', () => {
    const r = rig(); r.pong();
    expect(r.school.release()).toBe(false);
    for (const s of FLY_CORE) { r.tick(2000); r.school.finish(s); r.deliver(); }
    expect(hatchState(r.school.view)).toBe('ready');
    r.tick(2000); expect(r.school.release()).toBe(true);
    expect(r.sent).toEqual([{ t: 'neuroFlyAct', act: 'release' }]);
    r.deliver();
    expect(r.S.released).toBe(true); expect(r.S.out).toBe(true);
    expect(r.school.view).toEqual({ stages: ['jump', 'drive', 'blue'], released: true, level: 1 });
    expect(r.school.release()).toBe(false); // nothing starts again by itself (S5)
    r.wait(10_000); expect(r.sent).toEqual([]);
  });
  it('hatch tapped with no game tab: the fly is out here, and the release is sent when a game tab links', () => {
    const r = rig(); for (const s of FLY_CORE) r.school.finish(s);
    expect(r.school.release()).toBe(true); expect(r.school.view.level).toBe(1);
    r.pong();
    for (let i = 0; i < 6; i++) { r.deliver(); r.wait(FlySchool.SEND_GAP_MS); }
    r.deliver();
    expect(r.S.stages).toEqual(['jump', 'drive', 'blue']); expect(r.S.released).toBe(true);
  });
  it('after release a finished stage done again is a practice lesson: the pet reaches level 2 (and no further)', () => {
    const r = rig(); r.pong();
    for (const s of FLY_CORE) { r.tick(2000); r.school.finish(s); r.deliver(); }
    r.tick(2000); r.school.release(); r.deliver();
    r.tick(2000); expect(r.school.finish('blue')).toBe('practice');
    expect(r.sent[0]).toMatchObject({ t: 'neuroFly', stage: 'blue' });
    r.deliver();
    expect(r.S.practice).toBe(1); expect(r.school.view.level).toBe(2); expect(r.school.pending).toBe(0);
    r.tick(2000); r.school.finish('jump'); r.deliver();
    expect(r.S.practice).toBe(2); expect(r.school.view.level).toBe(2);
    r.wait(60_000); expect(r.sent).toEqual([]);
  });
  it('the medallions follow the server on a new computer (filled there, nothing local)', () => {
    const r = rig(); Object.assign(r.S, { stages: ['jump', 'drive', 'blue'], released: true, out: true, practice: 1 });
    r.pong();
    expect(r.school.view).toEqual({ stages: ['jump', 'drive', 'blue'], released: true, level: 2 });
    expect(r.sent).toEqual([]);
  });
  it('a different (or deleted) player links: the saved fly and the progress here are forgotten (S9)', () => {
    const r = rig(); r.pong();
    for (const s of FLY_CORE) { r.tick(2000); r.school.finish(s); r.deliver(); }
    r.store.setItem(PET_SAVE_KEY, '{"v":1,"weights":"AAAA"}');
    // another player's game tab answers: the server knows less than before
    Object.assign(r.S, newFlyPet());
    r.pong();
    expect(r.foreign).toBe(0); expect(r.sent).toEqual([]); // one odd answer is not enough (it could be stale)
    r.tick(3000); r.pong();
    expect(r.foreign).toBe(1);
    expect(r.store.m.has(PET_SAVE_KEY)).toBe(false);
    expect(r.school.view).toEqual({ stages: [], released: false, level: 0 });
    r.wait(60_000); expect(r.sent).toEqual([]); // the old player's stages are NOT pushed to the new player
  });
  it('two children, one browser: the second one never gets the lessons of the first, and each keeps their own on the server', () => {
    const store = memStore(), ann = rig(store);
    claimLabs('ann', store);
    ann.pong(); for (const s of FLY_CORE) { ann.tick(2000); ann.school.finish(s); ann.deliver(); }
    store.setItem(PET_SAVE_KEY, 'ann'); store.setItem('neuro.saves', '[]');
    claimLabs('ann', store); // the same child again (a reload, a reconnect): nothing is lost
    expect(rig(store).school.view.stages).toEqual([...FLY_CORE]);
    claimLabs('ben', store);
    expect(store.m.has(PET_SAVE_KEY)).toBe(false); expect(store.m.has('neuro.saves')).toBe(true);
    // Ben already knows MORE than Ann did, so the "server knows less" rule could not tell them apart
    const ben = rig(store); Object.assign(ben.S, { stages: [...FLY_CORE, 'danger', 'groom'], released: true });
    ben.school.finish('jump');
    for (let i = 0; i < 8; i++) { ben.pong(); ben.deliver(); ben.wait(5000); }
    expect(ben.S.stages).toEqual([...FLY_CORE, 'danger', 'groom']);
    claimLabs('ann', store);
    expect(store.getItem(PET_SAVE_KEY)).toBe('ann'); // her trained fly is back, and nobody else's copy stays under her name
    expect(store.m.has(`${PET_SAVE_KEY}.ann`)).toBe(false);
    const back = rig(store); Object.assign(back.S, ann.S); back.pong();
    expect(back.school.view.stages).toEqual([...FLY_CORE]);
  });
  it('lessons done before the first login go to the child who logs in', () => {
    const store = memStore(); rig(store).school.finish('jump');
    claimLabs('ann', store);
    expect(rig(store).school.view.stages).toEqual(['jump']);
  });
  it('Worm Lab and Space Map medals belong to the child too; medals from before stay with the first who logs in', () => {
    const store = memStore(); store.setItem(WORM_KEY, '["laser"]'); store.setItem(SPACE_KEY, '["visit"]');
    claimLabs('ann', store);
    expect(store.getItem(WORM_KEY)).toBe('["laser"]'); expect(store.getItem(SPACE_KEY)).toBe('["visit"]');
    claimLabs('ben', store);
    expect(store.getItem(WORM_KEY)).toBeNull(); expect(store.getItem(SPACE_KEY)).toBeNull();
    store.setItem(WORM_KEY, '["map"]');
    claimLabs('ann', store);
    expect(store.getItem(WORM_KEY)).toBe('["laser"]'); expect(store.getItem(SPACE_KEY)).toBe('["visit"]');
    claimLabs('ben', store);
    expect(store.getItem(WORM_KEY)).toBe('["map"]'); expect(store.getItem(SPACE_KEY)).toBeNull();
  });
  it('a full browser store loses the big trained fly, never the medals', () => {
    const store = memStore(), set = store.setItem.bind(store);
    store.setItem = (k: string, v: string) => { if (v.length > 100) throw new Error('quota'); set(k, v); };
    claimLabs('ann', store); store.setItem(WORM_KEY, '["laser"]'); store.setItem(SPACE_KEY, '["visit"]'); set(PET_SAVE_KEY, 'x'.repeat(500));
    claimLabs('ben', store); claimLabs('ann', store);
    expect(store.getItem(WORM_KEY)).toBe('["laser"]'); expect(store.getItem(SPACE_KEY)).toBe('["visit"]');
  });
  it('a trained fly waiting for its child is not an orphan for the Neuro Lab', () => {
    expect(isWaitingFly(`${PET_SAVE_KEY}.ann`)).toBe(true); expect(isWaitingFly('neuro.save.1767000000000')).toBe(false);
  });
  it('a lab page still open when another child logs in: it starts fresh and sends nothing of the first child', () => {
    const r = rig(); claimLabs('ann', r.store);
    r.school.finish('jump'); r.school.finish('drive');
    claimLabs('ben', r.store);
    r.pong();
    expect(r.foreign).toBe(1); expect(r.school.view.stages).toEqual([]);
    r.wait(60_000); expect(r.sent).toEqual([]);
  });
  it('"Delete my player" in this browser clears both keys; nothing else', () => {
    const st = memStore(); st.setItem(PET_SAVE_KEY, 'x'); st.setItem(SCHOOL_KEY, 'y'); st.setItem('neuro.saves', '[]'); st.setItem('neuro.save.123', 'z');
    forgetFlySchool(st);
    expect([...st.m.keys()].sort()).toEqual(['neuro.save.123', 'neuro.saves']);
    expect(PET_SAVE_KEY).toBe('neuro.save.pet');
  });
  it('NeuroLink passes the pet state from a pong and from neuroFlyState, and posts Fly School messages only when linked', () => {
    const posted: unknown[] = []; const got: unknown[] = [];
    const bus = { postMessage: (m: unknown) => void posted.push(m), onmessage: null as ((e: { data: unknown }) => void) | null, close() {} };
    let now = 0;
    const link = new NeuroLink({ channel: () => bus, clock: () => now, onChange() {}, onStars() {}, onPet: (pet, why) => void got.push([pet, why]) });
    link.fly({ t: 'neuroFly', stage: 'jump', ts: 5 });
    expect(posted).toEqual([]);
    const pet = flyView(newFlyPet());
    bus.onmessage!({ data: { t: 'neuroPong', ready: false, little: false, pet } });
    expect(got).toEqual([]); // a game tab that is not logged in does not count
    bus.onmessage!({ data: { t: 'neuroPong', ready: true, little: false, pet } });
    bus.onmessage!({ data: { t: 'neuroPong', ready: true, little: false } });
    bus.onmessage!({ data: { t: 'neuroFlyState', pet, why: 'dup' } });
    bus.onmessage!({ data: { t: 'neuroFlyState', pet: { stages: ['nope'] } } });
    expect(got).toEqual([[pet, undefined], [undefined, undefined], [pet, 'dup']]);
    link.fly({ t: 'neuroFlyAct', act: 'release' });
    expect(posted).toEqual([{ t: 'neuroFlyAct', act: 'release' }]);
    now = 1;
  });

  // ---- slice 2: stages 4-7 (spec §15.2, FS-01)
  const released = (store = memStore()) => {
    const r = rig(store); r.pong();
    for (const s of FLY_CORE) { r.tick(2000); r.school.finish(s); r.deliver(); }
    r.tick(2000); r.school.release(); r.deliver();
    return r;
  };
  it('FS-01: before the hatch a stage 4-7 is only play: nothing is kept, nothing is sent', () => {
    const r = rig(); r.pong();
    for (const s of FLY_EXTRA) { r.tick(2000); expect(r.school.finish(s), s).toBe('play'); }
    for (const s of FLY_CORE) { r.tick(2000); r.school.finish(s); r.deliver(); }
    for (const s of FLY_EXTRA) { r.tick(2000); expect(r.school.finish(s), s).toBe('play'); } // all three done, hatch still closed
    expect(r.school.view.stages).toEqual(['jump', 'drive', 'blue']);
    r.wait(60_000); expect(r.sent).toEqual([]);
    expect(r.S.stages).toEqual(['jump', 'drive', 'blue']);
  });
  it('FS-01: after the hatch stages 4-7 fill in any order, each goes to the server once, and a filled one stays filled after a reload', () => {
    const r = released();
    for (const s of ['brake', 'sugar'] as const) {
      r.tick(2000); expect(r.school.finish(s)).toBe('stage');
      expect(r.sent).toHaveLength(1); expect(r.sent[0]).toMatchObject({ t: 'neuroFly', stage: s });
      r.deliver();
    }
    expect(r.S.stages).toEqual(['jump', 'drive', 'blue', 'brake', 'sugar']); // the server keeps the order they were done in
    expect(r.school.view.stages).toEqual(['jump', 'drive', 'blue', 'sugar', 'brake']);
    expect(medallions(r.school.view)).toEqual(['done', 'done', 'done', 'done', 'open', 'open', 'done']);
    expect(r.school.view.level).toBe(3); expect(r.school.pending).toBe(0);
    const again = rig(r.store);
    expect(medallions(again.school.view)).toEqual(['done', 'done', 'done', 'done', 'open', 'open', 'done']);
    expect(again.school.view.level).toBe(3);
    // a filled stage 4-7 done again is a practice lesson, as before
    r.tick(2000); expect(r.school.finish('sugar')).toBe('practice'); r.deliver();
    expect(r.S.practice).toBe(1); expect(r.S.stages).toHaveLength(5);
    r.wait(60_000); expect(r.sent).toEqual([]);
  });
  it('stages 4-7 done with no game tab are kept and sent after the release, one at a time (the server refuses them before it)', () => {
    const r = rig(); for (const s of FLY_CORE) r.school.finish(s);
    r.school.release();
    expect(r.school.finish('groom')).toBe('stage'); expect(r.school.finish('danger')).toBe('stage');
    expect(r.sent).toEqual([]);
    r.pong();
    const order: string[] = [];
    for (let i = 0; i < 10; i++) { for (const m of r.sent) order.push(m.t === 'neuroFly' ? m.stage : m.act); r.deliver(); r.wait(FlySchool.SEND_GAP_MS); }
    expect(order).toEqual(['jump', 'drive', 'blue', 'release', 'danger', 'groom']);
    expect(r.S.stages).toEqual(['jump', 'drive', 'blue', 'danger', 'groom']); expect(r.S.released).toBe(true);
    expect(r.school.pending).toBe(0);
    r.wait(60_000); expect(r.sent).toEqual([]);
  });
  it('levels 3 and 4 follow the shared rule; the level line is told once, only for a level reached here (S14)', () => {
    const r = released();
    expect(r.school.levelLine()).toBeNull();
    r.tick(2000); r.school.finish('sugar'); r.deliver();
    expect(r.school.view.level).toBe(2); expect(r.school.levelLine()).toBeNull();
    r.tick(2000); r.school.finish('groom'); r.deliver();
    expect(r.school.view.level).toBe(3); expect(r.S.stages).toHaveLength(5);
    expect(r.school.levelLine()).toBe('lvl3'); expect(r.school.levelLine()).toBeNull(); // once
    expect(rig(r.store).school.levelLine()).toBeNull(); // not again after a reload
    r.tick(2000); r.school.finish('danger'); r.deliver();
    expect(r.school.levelLine()).toBeNull(); // 6 stages: still level 3
    r.tick(2000); r.school.finish('brake'); r.deliver();
    expect(r.school.view.level).toBe(4); expect(flyView(r.S).level).toBe(4);
    expect(r.school.levelLine()).toBe('lvl4'); expect(r.school.levelLine()).toBeNull();
    r.tick(2000); r.school.finish('brake'); r.deliver(); // practice: no new line, the level never passes 4
    expect(r.school.view.level).toBe(4); expect(r.school.levelLine()).toBeNull();
    // a new computer: the server already has level 4, nothing was reached here, so nothing is told
    const other = rig(); Object.assign(other.S, r.S); other.pong();
    expect(other.school.view.level).toBe(4); expect(other.school.levelLine()).toBeNull();
    expect(medallions(other.school.view)).toEqual(Array(7).fill('done'));
  });
  it('a hand-edited store cannot give a stage 4-7 before the hatch; an older server that refuses one is not asked again', () => {
    const st = memStore(); st.setItem(SCHOOL_KEY, JSON.stringify({ stages: ['jump', 'drive', 'sugar', 'brake'], released: true, level: 4, tell: 4 }));
    const v = rig(st).school;
    expect(v.view).toEqual({ stages: ['jump', 'drive'], released: false, level: 0 }); expect(v.levelLine()).toBeNull();
    // S18: only stage ids and nonces are kept and sent
    const r = released(); r.tick(2000); r.school.finish('sugar');
    expect(Object.keys(r.sent[0]).sort()).toEqual(['stage', 't', 'ts']);
    expect(r.store.m.get(SCHOOL_KEY)).not.toMatch(/name|callsign|choice|count|tap|"x"|"y"/i);
    // an old server: `order` for a stage 4-7 → kept here, not sent in a loop
    r.sent.length = 0; r.school.onServer(flyView(r.S), 'order');
    r.wait(60_000); r.wait(60_000);
    expect(r.sent).toEqual([]);
    expect(medallions(r.school.view)[3]).toBe('done');
  });
});

describe('stage sugar (FS-02): the floor tap, 15 mm, and the medallion only when the model fly eats', () => {
  const fly0 = { x: 0, y: 3, th: -Math.PI / 2 };
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  it('the bead lands on the tap, or is pushed out to 15 mm from the fly; always inside the arena', () => {
    expect(SUGAR_MIN_MM).toBe(15);
    expect(sugarSpot(fly0, { x: 0, y: -17 })).toEqual({ x: 0, y: -17 }); // far enough: exactly where the child tapped
    const near = sugarSpot(fly0, { x: 3, y: 3 });
    expect(dist(near, fly0)).toBeCloseTo(15, 6); expect(near.y).toBeCloseTo(3, 6); expect(near.x).toBeGreaterThan(0); // same direction
    expect(dist(sugarSpot(fly0, { x: 0, y: 3 }), fly0)).toBeCloseTo(15, 6); // a tap on the fly itself
    const rnd = mulberry32(11);
    for (let i = 0; i < 2000; i++) {
      const fr = rnd() * 23, fa = rnd() * 7, tr = rnd() * 24, ta = rnd() * 7;
      const f = { x: Math.cos(fa) * fr, y: Math.sin(fa) * fr, th: rnd() * 7 }, p = sugarSpot(f, { x: Math.cos(ta) * tr, y: Math.sin(ta) * tr }, MODEL.arenaR);
      expect(dist(p, f)).toBeGreaterThanOrEqual(SUGAR_MIN_MM - 1e-6);
      expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(MODEL.arenaR - 2 + 1e-6);
    }
  });
  it('the lesson fills only from the eating event, only with a bead on the floor, and only once', () => {
    const L = new SugarLesson();
    expect(L.ask).toBe(true);
    expect(L.ateSugar()).toBe(false); expect(L.filled).toBe(false); // no bead yet: an eating event from somewhere else fills nothing
    for (let t = 0; t < 30_000; t += 33) expect(L.frame(33, true)).toBe(false); // MN9 alone, time alone: nothing
    expect(L.filled).toBe(false);
    expect(L.place()).toBe(true); expect(L.ask).toBe(false); expect(L.place()).toBe(false);
    expect(L.ateSugar()).toBe(true); expect(L.filled).toBe(true);
    expect(L.ateSugar()).toBe(false);
  });
  it('B1: the taste line waits for the MN9 event and is said once', () => {
    const L = new SugarLesson(); L.place();
    expect(L.frame(33, false)).toBe(false);
    L.ateSugar();
    expect(L.frame(33, false)).toBe(false); // eaten, but no MN9 event seen yet: silence
    expect(L.frame(33, true)).toBe(true);
    expect(L.frame(33, true)).toBe(false);
  });
  it('no fail state: a try that ran out asks for the floor again; Molly helps once after 2 tries or 90 s of model time', () => {
    expect(EXTRA_HELP).toEqual({ ms: 90_000, misses: 2 });
    const L = new SugarLesson(); L.place();
    expect(L.help()).toBe(false);
    expect(L.timeout()).toBe('again'); expect(L.ask).toBe(true); expect(L.help()).toBe(false);
    L.place(); expect(L.timeout()).toBe('help');
    expect(L.help()).toBe(true); expect(L.help()).toBe(false);
    const slow = new SugarLesson();
    for (let t = 0; t < 89_900; t += 100) slow.frame(100, false);
    expect(slow.help()).toBe(false);
    slow.frame(200, false); expect(slow.help()).toBe(true);
    const out = new SugarLesson(); out.place(); for (let t = 0; t < 100_000; t += 100) out.frame(100, false);
    expect(out.help()).toBe(false); // a bead is on the floor: Molly does not drop a second one
  });
  // the real runner and world, model time stepped by the test; the body follows the motor readout like the page does
  const motorOf = (w: World) => { const sn = w.sense(), d = w.drives(); return { mn9: sn.spiking.sugar * 0.6, gf: 0, groom: 0, walkL: d.walkL, walkR: d.walkR, turnL: d.steerL, turnR: d.steerR, back: 0 }; };
  it('the findFood trial waits for the tap; the bead and its vinegar cloud drop on the spot; success is the eating event, not the first touch', () => {
    const w = new World({ seed: 5 }), r = new ExperimentRunner();
    r.start('findFood', { trials: 1, byTap: true });
    const L = new SugarLesson(); const keys: string[] = []; const names: string[] = [];
    let cur = w.lastEventId, touchedAt = -1, ateAt = -1, t = 0;
    const step = () => {
      w.update(33, motorOf(w)); r.tick(33, w, null); t += 33;
      keys.push(...r.drainNarration().map(n => n.key));
      const ev = w.eventsSince(cur); cur = ev.last;
      for (const e of ev.events) {
        names.push(e.name);
        if (e.name === 'tasted' && touchedAt < 0) { touchedAt = t; expect(L.filled).toBe(false); expect(keys).not.toContain('trial.success'); }
        if (e.name === 'ateSugar' && L.ateSugar()) ateAt = t;
      }
    };
    for (let i = 0; i < 60 * 30; i++) step(); // 60 s with no tap: no bead, no smell, no time-out, nothing fills
    expect(r.waiting).toBe(true); expect(w.drops).toHaveLength(0); expect(w.odors).toHaveLength(0);
    expect(keys).not.toContain('trial.timeout'); expect(r.state().done).toBe(false); expect(L.filled).toBe(false);
    expect(r.tap(w)).toBe(false); // a tap with no spot does nothing
    const spot = sugarSpot(w.fly, { x: w.fly.x + 1, y: w.fly.y });
    expect(r.tap(w, spot)).toBe(true); L.place();
    expect(r.tap(w, spot)).toBe(false); // one bead at a time
    expect(w.drops).toHaveLength(1); expect(w.drops[0]).toMatchObject({ x: spot.x, y: spot.y, kind: 'sugar' });
    expect(w.odors).toHaveLength(1); expect(w.odors[0]).toMatchObject({ odor: 'vinegar', x: spot.x, y: spot.y });
    expect(Math.hypot(spot.x - w.fly.x, spot.y - w.fly.y)).toBeGreaterThanOrEqual(15 - 1e-6);
    // play it like a child would: when a try runs out, tap again; after two tries Molly drops the bead in front of the fly
    let helped = 0;
    for (let i = 0; i < 200 * 30 && !r.state().done; i++) {
      const before = keys.length; step();
      if (keys.slice(before).includes('trial.timeout')) L.timeout();
      if (r.waiting && L.ask) {
        const f = w.fly, help = L.help();
        if (help) helped++;
        expect(r.tap(w, help ? { x: f.x + Math.cos(f.th) * 1.6, y: f.y + Math.sin(f.th) * 1.6 } : sugarSpot(f, { x: 0, y: 0 }))).toBe(true); L.place();
      }
    }
    expect(helped).toBeLessThanOrEqual(1);
    expect(keys.filter(k => k === 'trial.timeout').length).toBeLessThanOrEqual(2); // never more than two tries before Molly helps
    expect(touchedAt).toBeGreaterThan(0); expect(ateAt).toBeGreaterThanOrEqual(touchedAt);
    expect(L.filled).toBe(true); expect(keys).toContain('trial.success'); expect(r.state().done).toBe(true);
  });
  it('a try that runs out of time waits for the next tap (no fail state, nothing ends)', () => {
    const w = new World({ seed: 5 }), r = new ExperimentRunner();
    r.start('findFood', { trials: 1, byTap: true });
    const still = { mn9: 0, gf: 0, groom: 0, walkL: 0, walkR: 0, turnL: 0, turnR: 0, back: 0 }; // a fly that never walks
    const keys: string[] = [];
    const run = (ms: number) => { for (let t = 0; t < ms; t += 33) { w.update(33, still); r.tick(33, w, null); keys.push(...r.drainNarration().map(n => n.key)); } };
    run(100); expect(r.tap(w, { x: 0, y: -15 })).toBe(true);
    run(41_000);
    expect(keys.filter(k => k === 'trial.timeout')).toHaveLength(1);
    expect(r.waiting).toBe(true); expect(r.state().done).toBe(false); expect(w.drops).toHaveLength(0);
    expect(stageLine('sugar', 'trial.success')).toBeNull(); // the little card's "eat" line is not used here
    expect(r.tap(w, { x: 0, y: -15 })).toBe(true); // the child may try again
  });
});

describe('stage danger (FS-03): the yuck drop, 4 of 6 avoid, the honest count', () => {
  const still = { mn9: 0, gf: 0, groom: 0, walkL: 0, walkR: 0, turnL: 0, turnR: 0, back: 0 };
  /** run the training of avoidOdor(Orange); `press` = what the child's button gives while the NOW window is open */
  const train = (press: { pam: number; ppl1: number }) => {
    const w = new World({ seed: 2 }), r = new ExperimentRunner();
    r.start('avoidOdor', { odor: 'orange', control: 'blue', trials: 6, baseline: false, windowMs: 8000 });
    const keys: string[] = []; let kind = '', odor = '';
    for (let i = 0; i < 70 * 90 && r.state().phase !== 'test'; i++) {
      w.update(33, still);
      const win = r.state().dopamineWindow;
      if (win?.active) { kind = win.kind; odor = win.odor; }
      r.tick(33, w, null, win?.active ? press : { pam: 0, ppl1: 0 });
      keys.push(...r.drainNarration().map(n => n.key));
    }
    return { keys, kind, odor, st: r.state() };
  };
  it('the yuck drop gives the "danger" signal: three hits, no help needed; the treat signal there would count for nothing', () => {
    expect(YUCK_SIGNAL).toBe('ppl1');
    const yuck = train({ pam: 0, ppl1: 1 });
    expect(yuck.kind).toBe('punish'); expect(yuck.odor).toBe('orange');
    expect(yuck.st.hits).toBe(3); expect(yuck.st.missedTotal).toBe(0);
    expect(yuck.keys.filter(k => k === 'train.hit')).toHaveLength(3);
    const treat = train({ pam: 1, ppl1: 0 });
    expect(treat.st.hits).toBe(0); expect(treat.st.missedTotal).toBe(3);
    // the lines a child hears for those keys: NOW!, the yuck line, the nudge; Molly's help says the same true line
    expect(yuck.keys.filter(k => k === 'train.now.punish')).toHaveLength(3);
    expect(stageLine('danger', 'train.now.punish')).toEqual({ l: 'now' });
    expect(stageLine('danger', 'train.hit')).toEqual({ f: 'dangerHit' });
    expect(stageLine('danger', 'coach.helps')).toEqual({ f: 'dangerHit' });
    expect(stageLine('danger', 'train.missed')).toEqual({ l: 'nudge' });
    expect(treat.keys.filter(k => k === 'coach.helps')).toHaveLength(2); // a child who never finds the drop still gets the lesson
    for (const k of ['coach.punish', 'goal.avoid.start', 'phase.training.manual', 'viz.punish', 'phase.test', 'goal.done']) expect(stageLine('danger', k), k).toBeNull();
  });
  it('pass = 4 of 6 choices into the other arm; no choice is not a pass; the spoken count is the pictures', () => {
    expect(DANGER_PASS).toBe(4);
    const C = (s: string): Choice[] => [...s].map(c => (c === 'o' ? 'other' : c === 'c' ? 'cs' : 'none'));
    expect(choiceOf('blue', 'orange')).toBe('other'); expect(choiceOf('orange', 'orange')).toBe('cs'); expect(choiceOf('none', 'orange')).toBe('none');
    for (const [seq, n] of [['oooooo', 6], ['oooocc', 4], ['ooo-cc', 3], ['------', 0], ['cccccc', 0], ['ooo', 3]] as const) {
      const ch = C(seq);
      expect(avoidedCount(ch), seq).toBe(n);
      expect(resultPictures(ch, 6, 'other').filter(p => p === 'filled'), seq).toHaveLength(n);
      expect(dangerPassed(avoidedCount(ch)), seq).toBe(n >= 4);
      expect(dangerResultLine('en', avoidedCount(ch))).toBe(`Our model fly stayed away from Orange ${n} times out of 6.`);
    }
    expect(dangerResultLine('ru', 5)).toBe('Наша модель мушки обошла оранжевый запах 5 из 6 раз.');
    expect(avoidedCount(C('ooooooo'))).toBe(6); // never more than the 6 pictures
  });
  it('S12 string test: no ⚡ and no "shock", "hurt", "pain", "punish", "zap", «больно», «наказ» anywhere a child sees or hears; "shock" only under the grown-ups fold', () => {
    for (const w of ['shock', 'hurt', 'pain', 'punish', 'zap']) expect(w).toMatch(HARM_EN);
    for (const w of ['больно', 'наказание', 'удар током']) expect(w).toMatch(HARM_RU);
    const fold: string[] = [];
    for (const [k, l] of [...Object.entries(FLY_LINES), ...Object.entries(FLY_NAMES)] as [string, { en: string; ru: string; where?: string }][]) {
      expect(l.en + l.ru, k).not.toContain('⚡');
      if (l.where === 'fold') { if (HARM_EN.test(l.en)) fold.push(k); continue; }
      expect(l.en, k).not.toMatch(HARM_EN); expect(l.ru, k).not.toMatch(HARM_RU);
    }
    expect(fold).toEqual(['dangerFold']); // named once, with its source
    expect(FLY_LINES.dangerFold.en).toContain('Tully & Quinn 1985'); expect(FLY_LINES.dangerFold.en).toContain('Das et al. 2014');
    expect(FLY_LINES.dangerFold.en).not.toMatch(/DEET|mild/i);
    // the view: the picture is a drop with a face; no lightning bolt, no harm word in any class, label or comment
    const src = readFileSync('client/src/neuro/littleView.tsx', 'utf8');
    expect(src).not.toContain('⚡'); expect(src).not.toMatch(HARM_EN); expect(src).not.toMatch(HARM_RU);
    expect(src).toContain('<YuckDrop'); expect(src).toContain('YUCK_SIGNAL');
    // the styles of the little path: nothing named after harm, no red flash on the yuck button or its ribbon step
    const css = readFileSync('client/src/neuro/neuro.css', 'utf8');
    const lt = css.split('\n').filter(l => /\.lt-(now|step-yuck)/.test(l)).join('\n');
    expect(lt).not.toMatch(HARM_EN); expect(lt).not.toMatch(/#f00|#ff0000|\bred\b|rgba?\(255, ?0, ?0/i);
  });
});

describe('stage groom (FS-04): the puff begins the trial, the wipe fills the medallion', () => {
  // the body as the page sees it: the grooming cells fire while Johnston's organ is driven (innate, no learning)
  const motorOf = (w: World) => { const sn = w.sense(); return { mn9: 0, gf: 0, groom: Math.max(sn.spiking.joL, sn.spiking.joR) > 0 ? 30 : 0, walkL: 0, walkR: 0, turnL: 0, turnR: 0, back: 0 }; };
  const rig = () => {
    const w = new World({ seed: 9 }), r = new ExperimentRunner(); r.start('groom', { trials: 1, byTap: true });
    const keys: string[] = []; const names: string[] = []; let cur = w.lastEventId;
    const run = (ms: number, motor = motorOf) => { for (let t = 0; t < ms; t += 33) { w.update(33, motor(w)); r.tick(33, w, null); keys.push(...r.drainNarration().map(n => n.key)); const ev = w.eventsSince(cur); cur = ev.last; names.push(...ev.events.map(e => e.name)); } };
    return { w, r, keys, names, run };
  };
  it('no tap: no air, no wipe, no time-out, however long we wait', () => {
    const g = rig(); g.run(60_000);
    expect(g.r.waiting).toBe(true); expect(g.names).not.toContain('puff'); expect(g.names).not.toContain('groomed');
    expect(g.keys).not.toContain('groom.miss'); expect(g.keys).not.toContain('groom.done'); expect(g.r.state().done).toBe(false);
  });
  it('the tap begins the air puffs; the wipe is the success event; then the trial ends by itself (one trial, nothing follows)', () => {
    const g = rig(); g.run(500);
    expect(g.r.tap(g.w)).toBe(true); expect(g.r.tap(g.w)).toBe(false);
    g.run(8000);
    expect(g.names).toContain('puff'); expect(g.names.indexOf('puff')).toBeLessThan(g.names.indexOf('groomed'));
    expect(g.keys.filter(k => k === 'groom.done')).toHaveLength(1);
    expect(stageLine('groom', 'groom.done')).toEqual({ f: 'groomReal' });
    expect(g.r.state().done).toBe(true); expect(g.r.state().curve.at(-1)?.ok).toBe(true);
    for (const k of ['groom.puff', 'trial.start', 'goal.groom.start', 'goal.done']) expect(stageLine('groom', k), k).toBeNull();
  });
  it('no wipe this time: the puff asks again (no fail state); after two tries it asks a little louder', () => {
    const g = rig(); g.run(300);
    const deaf = () => ({ mn9: 0, gf: 0, groom: 0, walkL: 0, walkR: 0, turnL: 0, turnR: 0, back: 0 });
    g.r.tap(g.w); g.run(6000, deaf);
    expect(g.keys.filter(k => k === 'groom.miss')).toHaveLength(1);
    expect(g.r.waiting).toBe(true); expect(g.r.state().done).toBe(false);
    expect([0, 1, 2, 3].map(groomNudge)).toEqual([false, false, true, true]);
    expect(g.r.tap(g.w)).toBe(true); g.run(8000);
    expect(g.keys).toContain('groom.done');
  });
});

describe('stage brake (FS-05): two finished runs with different switch states fill the medallion, whatever the counts', () => {
  it('the first flip turns the brake off, the second on; the switch rests while a run is going', () => {
    const b = new BrakeLesson();
    expect(b.ask).toBe(true); expect(b.done).toBe(false);
    expect(b.finishRun(6)).toBe(false); // no run is going: nothing counts
    expect(b.flip()).toBe(false); expect(b.ask).toBe(false);
    expect(b.flip()).toBeNull(); // a tap during the run does nothing
    expect(b.finishRun(2)).toBe(false); expect(b.done).toBe(false); // one run is not enough
    expect(b.runs).toEqual([{ on: false, n: 2 }]);
    expect(b.flip()).toBe(true);
    expect(b.finishRun(5)).toBe(true); expect(b.done).toBe(true);
    expect(b.runs).toEqual([{ on: false, n: 2 }, { on: true, n: 5 }]);
    expect(b.flip()).toBeNull(); expect(b.ask).toBe(false); // finished: nothing asks for more (S14)
  });
  it('the medallion never depends on the numbers: every pair of counts fills it; "about the same" is a difference below 2', () => {
    for (let a = 0; a <= 6; a++) for (let c = 0; c <= 6; c++) {
      const b = new BrakeLesson();
      b.flip(); expect(b.finishRun(a)).toBe(false);
      b.flip(); expect(b.finishRun(c), `${a} vs ${c}`).toBe(true);
      expect(b.same, `${a} vs ${c}`).toBe(Math.abs(a - c) < 2);
    }
    expect(new BrakeLesson().same).toBe(false);
  });
  it('two honest rows; no line says the brake helped or caused the result (C3)', () => {
    expect(brakeRowLine('en', true, 5)).toBe('Brake on: our model fly went to Blue 5 times out of 6.');
    expect(brakeRowLine('en', false, 2)).toBe('Brake off: our model fly went to Blue 2 times out of 6.');
    expect(brakeRowLine('ru', true, 5)).toBe('Тормоз вкл: наша модель мушки пошла к Синему 5 из 6 раз.');
    expect(brakeRowLine('ru', false, 0)).toBe('Тормоз выкл: наша модель мушки пошла к Синему 0 из 6 раз.');
    for (const [k, l] of Object.entries(FLY_LINES)) if (k.startsWith('brake')) {
      expect(l.en, k).not.toMatch(/help|caus|because|thanks to|made (it|the fly)|better|worse|look alike/i);
      expect(l.ru, k).not.toMatch(/помог|благодаря|из-за|потому что|лучше|хуже|одинаково выгляд/i);
    }
    expect(FLY_LINES.brakeSame.en).toBe('This time our model fly did about the same both ways. Six tries are not many: real labs test about 100 flies at once.');
    expect(FLY_LINES.brakeOff.en).toContain('harder for the fly to tell apart');
    // Molly gives the treats in this stage; the maze line is the little path's
    expect(stageLine('brake', 'coach.reward')).toEqual({ l: 'help' }); expect(stageLine('brake', 'phase.test')).toEqual({ l: 'test' });
    expect(stageLine('brake', 'train.now.reward')).toBeNull();
  });
  it('the runs use the real conditioning goal with Molly as coach: three treats with no button, then 6 choices Blue vs Teal', () => {
    const w = new World({ seed: 6 }), r = new ExperimentRunner();
    r.start('conditionOdor', { odor: 'blue', control: 'teal', trials: 6, baseline: false, coach: true });
    const still = { mn9: 0, gf: 0, groom: 0, walkL: 0, walkR: 0, turnL: 0, turnR: 0, back: 0 };
    let treatMs = 0, windows = 0; const keys: string[] = [];
    for (let i = 0; i < 70 * 90 && r.state().phase !== 'test'; i++) {
      w.update(33, still);
      if (r.state().dopamineWindow) windows++;
      if (r.tick(33, w, null, { pam: 0, ppl1: 0 }).pam > 0) treatMs += 33;
      keys.push(...r.drainNarration().map(n => n.key));
    }
    expect(r.state().phase).toBe('test'); expect(r.state().trials).toBe(6);
    expect(windows).toBe(0); // no NOW button in this stage
    expect(treatMs).toBeGreaterThan(2500); expect(treatMs).toBeLessThan(3500); // 3 × 1 s
    expect(keys).toContain('coach.reward');
    expect(w.odorIdsInPlay().sort()).toEqual(['blue', 'teal']);
  });
  it('S16 Kenyon-cell dots: few with the brake on, many with it off; never faster than 3 Hz, never the whole field at once', () => {
    const d = new KcDots(); let changes = 0, biggest = 0, last = 0;
    const run = (ms: number, frac: () => number) => { for (let t = 0; t < ms; t += 33) { if (d.step(33, frac())) { changes++; biggest = Math.max(biggest, Math.abs(d.lit - last)); last = d.lit; } } };
    run(60_000, () => 0); expect(d.lit).toBe(0); expect(changes).toBe(0); // no active cells → no dots, however long
    run(5000, () => 0.05); const on = d.lit;
    run(5000, () => 0.16); const off = d.lit;
    expect(on).toBe(Math.round(0.05 * KC_DOTS)); expect(off).toBe(Math.round(0.16 * KC_DOTS)); expect(off).toBeGreaterThan(on * 2);
    // a signal that flips between nothing and everything on every frame
    changes = 0; let i = 0; run(10_000, () => (i++ % 2 ? 1 : 0));
    expect(changes / 10).toBeLessThanOrEqual(3);
    expect(biggest).toBeLessThanOrEqual(KcDots.MAX_STEP); expect(KcDots.MAX_STEP).toBeLessThan(KC_DOTS / 10);
    expect(d.lit).toBeGreaterThanOrEqual(0); expect(d.lit).toBeLessThanOrEqual(KC_DOTS);
    d.step(1000, Number.NaN); expect(Number.isFinite(d.lit)).toBe(true);
  });
});

describe('Fly School words and screens (S4, S6, FC-09)', () => {
  const lines = Object.entries(FLY_LINES);
  it('no guilt, waiting or need in any EN / RU line or control name', () => {
    for (const [k, l] of [...lines, ...Object.entries(FLY_NAMES)]) { expect(l.en, k).not.toMatch(GUILT_EN); expect(l.ru, k).not.toMatch(GUILT_RU); }
    // the words the safety review names
    for (const w of ['waiting', 'misses', 'lonely', 'forgot', 'hungry']) expect(w).toMatch(GUILT_EN);
    for (const w of ['ждёт', 'скучает', 'одиноко', 'забыл', 'голодная']) expect(w).toMatch(GUILT_RU);
  });
  it('no line says "missed", "wrong", "fail" or blames the child; spoken lines are short', () => {
    for (const [k, l] of lines) {
      for (const lang of ['en', 'ru'] as const) expect(l[lang], k).not.toMatch(/\bmissed\b|wrong|fail|ошиб|промах|неправ/i);
      expect(l.en.length, k).toBeGreaterThan(0); expect(l.ru.length, k).toBeGreaterThan(0);
      // (brakeOff and brakeSame are longer: their wording is fixed by the science-gate, spec §15.5)
      if (l.where === 'spoken' && k !== 'brakeOff' && k !== 'brakeSame') expect(l.en.split(/\s+/).length, k).toBeLessThanOrEqual(14);
    }
  });
  it('the hatch line and the science-gate wording are exact', () => {
    expect(FLY_LINES.hatch.en).toBe('Your fly is ready. Go back to the game!');
    expect(FLY_LINES.wireTurn.en).toBe('DNa02 cells help a real fly steer left or right.');
    for (const [k, l] of lines) expect(l.en, k).not.toMatch(/make(s)? (it|the fly) turn|legs on that side/i);
    expect(FLY_LINES.blueMemory.labels).toEqual(['MODEL']);
    expect(FLY_LINES.result.en.replace('{n}', '4')).toBe(resultLine('en', 'Blue', 4));
    expect(FLY_LINES.result.ru.replace('{n}', '4')).toBe(resultLine('ru', 'Синий', 4));
    // no pet lore in the lab: only the level 4 line (said once, spec §15.5) and the field lines (game tab) name the robot
    for (const [k, l] of lines) if (k !== 'lvl4' && l.where !== 'field') for (const lang of ['en', 'ru'] as const) expect(l[lang], k).not.toMatch(/robot|робот/i);
  });
  it('no text box and no link on any Fly School screen (the little path view has neither in its source)', () => {
    const src = readFileSync('client/src/neuro/littleView.tsx', 'utf8');
    expect(src).not.toMatch(/<input|<textarea|<select|contenteditable|<a[\s>]|href=|window\.open|location\.(href|assign)/i);
    // the full lab's text box is not rendered in the little path (ui.tsx returns null before the form)
    const ui = readFileSync('client/src/neuro/ui.tsx', 'utf8');
    expect(ui.indexOf('if (s.little) return null; // U10')).toBeGreaterThan(0);
    expect(ui.indexOf('if (s.little) return null; // U10')).toBeLessThan(ui.indexOf('<form class="tell"'));
  });
  it('S14 natural stop: no line or control name calls for a next lesson, counts down or marks something as new', () => {
    for (const [k, l] of [...lines, ...Object.entries(FLY_NAMES)]) {
      expect(l.en, k).not.toMatch(/next lesson|next one|now try|keep going|hurry|\bnew!|unlock|\d+ ?(s|sec|seconds) left/i);
      expect(l.ru, k).not.toMatch(/следующий урок|дальше!|скорее|быстрее|новое!|осталось \d/i);
    }
    // the level lines are said from the strip only, through FlySchool.levelLine() (once); the page has no other caller
    const main = readFileSync('client/src/neuro/main.ts', 'utf8');
    expect(main.match(/levelLine\(\)/g)).toHaveLength(1);
    expect(main).not.toMatch(/flySay\('lvl[34]'\)/);
  });
  it('FS-07: all 20 lines of spec §15.5 are in the table, EN + RU, word for word', () => {
    const want: Record<string, string> = {
      sugarStart: 'Tap the floor. Sugar and a vinegar smell drop there.', sugarSmell: 'Vinegar smell pulls a real fly in.',
      sugarTaste: 'Flies taste with their feet and their mouth. Sweet! Out comes the tongue.', sugarModel: 'Our model fly finds the way. How it steers to a smell is our model.',
      dangerStart: 'Orange is a made-up smell. Tap the yuck drop when it comes!', dangerHit: 'A yucky taste with a smell teaches a fly: stay away from that smell!',
      dangerCells: 'Another dopamine group says "danger".', dangerResult: 'Our model fly stayed away from Orange {n} times out of 6.',
      dangerFold: 'Real labs often use an electric shock for "danger" lessons (Tully & Quinn 1985). A bitter taste works too (Das et al. 2014). In Fly School it is a yucky taste.',
      groomStart: 'Tap the puff. Air blows on the antennae.', groomReal: 'Air on the antennae makes a real fly clean them. Nobody taught it.',
      brakeStart: 'This switch turns the brake cell on and off. Try the lesson both ways.', brakeReal: 'A brake cell keeps only a few smell cells busy, so smells stay apart.',
      brakeOff: 'Brake off: many more cells light up, so Blue and Teal are harder for the fly to tell apart.',
      brakeRow: 'Brake {state}: our model fly went to Blue {n} times out of 6.',
      brakeSame: 'This time our model fly did about the same both ways. Six tries are not many: real labs test about 100 flies at once.',
      lvl3: 'Five different lessons! New wing colours.', lvl4: "All seven lessons! A scientist's coat for your robot fly.",
      sniffWhy: 'Your robot points to your goal. That is a game rule. Real flies follow smells to food.', carefulWhy: 'Monster near: your robot stays close to your helmet. A game rule.',
    };
    expect(Object.keys(want)).toHaveLength(20);
    const T = FLY_LINES as Record<string, { en: string; ru: string; labels: readonly string[] }>;
    for (const [k, en] of Object.entries(want)) { expect(T[k]?.en, k).toBe(en); expect(T[k].ru.length, k).toBeGreaterThan(10); expect(T[k].ru, k).toMatch(/[а-яё]/i); expect(T[k].labels.length, k).toBeGreaterThan(0); }
    expect(FLY_LINES.sugarTaste.ru).toBe('Мухи пробуют вкус лапками и ртом. Сладко! Хоботок-язычок выдвигается.');
    expect(FLY_LINES.dangerHit.ru).toBe('Противный вкус вместе с запахом учит мушку: держись подальше от этого запаха!');
    expect(FLY_LINES.brakeOff.ru).toBe('Тормоз выключен: светится гораздо больше клеток, и мушке труднее отличить Синий от Бирюзового.');
    // labels as in the spec table
    expect(FLY_LINES.sugarModel.labels).toEqual(['MODEL']); expect(FLY_LINES.dangerStart.labels).toEqual(['FICTION', 'GAME_RULE']);
    expect(FLY_LINES.dangerHit.labels).toEqual(['REAL']); expect(FLY_LINES.dangerCells.labels).toEqual(['REAL', 'MODEL']);
    expect(FLY_LINES.brakeRow.labels).toEqual(['MODEL']); expect(FLY_LINES.brakeSame.labels).toEqual(['MODEL']);
    expect(FLY_LINES.sniffWhy.where).toBe('field'); expect(FLY_LINES.carefulWhy.where).toBe('field');
    // field skills are game rules: never "smells better", never a reflex (science-gate (d))
    for (const k of ['sniffWhy', 'carefulWhy', 'lvl3', 'lvl4'] as const) expect(FLY_LINES[k].en, k).not.toMatch(/smells? better|reflex/i);
  });
  it('nothing in Fly School pays stars or coins: the page sends only neuroFly / neuroFlyAct for it', () => {
    const src = readFileSync('client/src/neuro/flySchool.ts', 'utf8');
    expect(src).not.toMatch(/neuroAch|stars|coins/i);
  });
});
