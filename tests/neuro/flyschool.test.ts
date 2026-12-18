// 🎓 Fly School, lab-page side (docs/specs/fly-pet.md §8): FC-01 medallions, FP-16 wire pad (fake clock = model time),
// FC-03 ribbon lights only from model events, S2 glow rate, FC-04 hatch, S4 guilt words, S6/FC-09 no text box or
// off-origin link, S8 random nonces, S9 the saved fly is forgotten, and the bus protocol with the game tab.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { flyPetApply, flyView, newFlyGuard, newFlyPet, type FlyPetView } from '../../shared/flypet';
import { parseNeuroBus, type NeuroBus } from '../../shared/neuro';
import { parseClientMsg } from '../../shared/schema';
import { NeuroLink } from '../../client/src/neuro/achievements';
import {
  BEAD_HELP, BLUE_PASS, FlySchool, NO_FRAME, PET_SAVE_KEY, RIBBON, Ribbon, SCHOOL_KEY, SCHOOL_STAGES, WIRE_HZ, WIRE_MS, WirePad,
  beadNeedsHelp, beadSpot, bluePassed, firingWire, flyNonce, forgetFlySchool, hatchState, medallions, nextStage, pulseCount, ribbonEvents, type KeyStore, type RibbonFrame,
} from '../../client/src/neuro/flySchool';
import { FLY_LINES, FLY_NAMES, GUILT_EN, GUILT_RU } from '../../client/src/neuro/flySchoolText';
import { resultLine } from '../../client/src/neuro/little';
import { MODEL, World } from '../../client/src/neuro/world';
import { mulberry32 } from '../../shared/rng';

const memStore = (): KeyStore & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) }; };
const view = (stages: string[], released = false, level = 0) => ({ stages: stages as FlyPetView['stages'], released, level });

describe('Fly School strip (FC-01, S5)', () => {
  it('three medallions in order; exactly one thing pulses until the fly is out, then nothing', () => {
    expect(SCHOOL_STAGES).toEqual(['jump', 'drive', 'blue']);
    expect(medallions(view([]))).toEqual(['next', 'todo', 'todo']);
    expect(medallions(view(['jump']))).toEqual(['done', 'next', 'todo']);
    expect(medallions(view(['jump', 'drive']))).toEqual(['done', 'done', 'next']);
    expect(medallions(view(['jump', 'drive', 'blue']))).toEqual(['done', 'done', 'done']);
    expect(nextStage(view(['jump', 'drive', 'blue']))).toBeNull();
    expect(hatchState(view(['jump', 'drive']))).toBe('closed');
    expect(hatchState(view(['jump', 'drive', 'blue']))).toBe('ready');
    expect(hatchState(view(['jump', 'drive', 'blue'], true, 1))).toBe('open');
    for (const v of [view([]), view(['jump']), view(['jump', 'drive']), view(['jump', 'drive', 'blue'])]) expect(pulseCount(v)).toBe(1);
    expect(pulseCount(view(['jump', 'drive', 'blue'], true, 1))).toBe(0); // after release nothing calls the child (S5)
    expect(pulseCount(view(['jump', 'drive', 'blue'], true, 2))).toBe(0);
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
    for (const steps of Object.values(RIBBON)) { expect(steps[steps.length - 1].badge).toBe('model'); for (const s of steps.slice(0, -1)) expect(s.badge).toBe('real'); }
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
    expect(medallions(again.school.view)).toEqual(['done', 'done', 'next']);
    expect(r.store.m.get(SCHOOL_KEY)).not.toMatch(/name|callsign/i);
  });
  it('a broken or hand-edited store never gives a medallion out of order or an early release', () => {
    const st = memStore(); st.setItem(SCHOOL_KEY, JSON.stringify({ stages: ['blue', 'jump', 'nope'], released: true, level: 9, practice: [{ stage: 'x', ts: 1 }] }));
    expect(rig(st).school.view).toEqual({ stages: ['jump'], released: false, level: 0 });
    st.setItem(SCHOOL_KEY, '{oops'); expect(rig(st).school.view.stages).toEqual([]);
  });
  it('on link the kept stages go to the server one at a time, in order, ≥ 1 s apart (the server refuses faster)', () => {
    const r = rig(); for (const s of SCHOOL_STAGES) r.school.finish(s);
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
    for (const s of SCHOOL_STAGES) { r.tick(2000); r.school.finish(s); r.deliver(); }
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
    const r = rig(); for (const s of SCHOOL_STAGES) r.school.finish(s);
    expect(r.school.release()).toBe(true); expect(r.school.view.level).toBe(1);
    r.pong();
    for (let i = 0; i < 6; i++) { r.deliver(); r.wait(FlySchool.SEND_GAP_MS); }
    r.deliver();
    expect(r.S.stages).toEqual(['jump', 'drive', 'blue']); expect(r.S.released).toBe(true);
  });
  it('after release a finished stage done again is a practice lesson: the pet reaches level 2 (and no further)', () => {
    const r = rig(); r.pong();
    for (const s of SCHOOL_STAGES) { r.tick(2000); r.school.finish(s); r.deliver(); }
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
    for (const s of SCHOOL_STAGES) { r.tick(2000); r.school.finish(s); r.deliver(); }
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
      if (l.where === 'spoken') expect(l.en.split(/\s+/).length, k).toBeLessThanOrEqual(14);
    }
  });
  it('the hatch line and the science-gate wording are exact', () => {
    expect(FLY_LINES.hatch.en).toBe('Your fly is ready. Go back to the game!');
    expect(FLY_LINES.wireTurn.en).toBe('DNa02 cells help a real fly steer left or right.');
    for (const [k, l] of lines) expect(l.en, k).not.toMatch(/make(s)? (it|the fly) turn|legs on that side/i);
    expect(FLY_LINES.blueMemory.labels).toEqual(['MODEL']);
    expect(FLY_LINES.result.en.replace('{n}', '4')).toBe(resultLine('en', 'Blue', 4));
    expect(FLY_LINES.result.ru.replace('{n}', '4')).toBe(resultLine('ru', 'Синий', 4));
    for (const [, l] of lines) for (const lang of ['en', 'ru'] as const) expect(l[lang]).not.toMatch(/robot|робот/i); // no pet lore in the lab
  });
  it('no text box and no link on any Fly School screen (the little path view has neither in its source)', () => {
    const src = readFileSync('client/src/neuro/littleView.tsx', 'utf8');
    expect(src).not.toMatch(/<input|<textarea|<select|contenteditable|<a[\s>]|href=|window\.open|location\.(href|assign)/i);
    // the full lab's text box is not rendered in the little path (ui.tsx returns null before the form)
    const ui = readFileSync('client/src/neuro/ui.tsx', 'utf8');
    expect(ui.indexOf('if (s.little) return null; // U10')).toBeGreaterThan(0);
    expect(ui.indexOf('if (s.little) return null; // U10')).toBeLessThan(ui.indexOf('<form class="tell"'));
  });
  it('nothing in Fly School pays stars or coins: the page sends only neuroFly / neuroFlyAct for it', () => {
    const src = readFileSync('client/src/neuro/flySchool.ts', 'utf8');
    expect(src).not.toMatch(/neuroAch|stars|coins/i);
  });
});
