// ⭐ Neuro Lab achievements: the detector (pure logic) and the BroadcastChannel link to the game tab.
import { describe, expect, it } from 'vitest';
import { ACH, AchievementDetector, LINK, NeuroLink, achText, starsText, type DetectorFrame, type ExperimentSnap } from '../../client/src/neuro/achievements';
import { startNeuroBridge } from '../../client/src/neuroBridge';
import type { ClientMsg } from '../../shared/protocol';
import { NEURO_MIN_GAP_S, type NeuroBus, type NeuroKind } from '../../shared/neuro';

const motor0 = () => ({ mn9: 0, gf: 0, groom: 0, walkL: 40, walkR: 40, turnL: 5, turnR: 5, back: 0 });
const frame = (now: number, p: Partial<DetectorFrame> = {}): DetectorFrame => ({ now, motor: motor0(), manual: { pam: 0, ppl1: 0 }, reinforce: { pam: 0, ppl1: 0 }, wDrop: 0, valence: 0, probes: [0, 0], opto: 0, ...p });
const exp = (p: Partial<ExperimentSnap>): ExperimentSnap => ({ goal: 'conditionOdor', done: false, pi: null, target: 1, t: 0, ...p });

describe('AchievementDetector', () => {
  it('reflex: the first Giant Fiber escape (repeats only after a long pause)', () => {
    const d = new AchievementDetector();
    expect(d.worldEvent('state', 0)).toEqual([]);
    expect(d.worldEvent('escape', 1000)).toEqual(['reflex']);
    expect(d.worldEvent('escape', 2000)).toEqual([]);
    expect(d.worldEvent('escape', 1000 + ACH.repeatMs.reflex)).toEqual(['reflex']);
  });

  it('memory: only after the PLAYER\'s dopamine wrote a memory and the valence is clear', () => {
    const d = new AchievementDetector();
    // a strong valence without the player's dopamine (a loaded fly, the coach) is not the player's memory
    expect(d.frame(frame(0, { valence: 0.9, reinforce: { pam: 1, ppl1: 0 }, wDrop: 0.2 }))).toEqual([]);
    // the player presses 🍬 while the synapses weaken, but the memory is still weak
    expect(d.frame(frame(100, { manual: { pam: 1, ppl1: 0 }, reinforce: { pam: 1, ppl1: 0 }, wDrop: 0.05, valence: 0.2 }))).toEqual([]);
    // a few seconds later the smell's learned valence passes 0.5
    expect(d.frame(frame(4000, { valence: 0.62 }))).toEqual(['memory']);
    expect(d.frame(frame(4100, { valence: 0.7 }))).toEqual([]);
  });

  it('memory: a punishment memory counts too (negative valence), but not after the window', () => {
    const d = new AchievementDetector();
    d.frame(frame(0, { manual: { pam: 0, ppl1: 1 }, wDrop: 0.03 }));
    expect(d.frame(frame(ACH.memoryWindow + 50, { probes: [-0.8] }))).toEqual([]);
    d.frame(frame(20_000, { manual: { pam: 0, ppl1: 1 }, wDrop: 0.03 }));
    expect(d.frame(frame(21_000, { probes: [0.1, -0.8] }))).toEqual(['memory']);
  });

  it('tmaze: a conditioning run that ends with PI ≥ 0.5 in the trained direction', () => {
    const d = new AchievementDetector();
    expect(d.experiment(exp({ t: 100 }), true, 0)).toEqual([]);
    expect(d.experiment(exp({ t: 90_000, done: true, pi: 0.33 }), true, 1)).toEqual([]); // finished, but too weak
    expect(d.experiment(exp({ t: 90_100, done: true, pi: 0.33 }), true, 2)).toEqual([]); // once per run
    expect(d.experiment(exp({ goal: 'avoidOdor', target: -1, t: 50 }), true, 3)).toEqual([]);
    expect(d.experiment(exp({ goal: 'avoidOdor', target: -1, t: 80_000, done: true, pi: 0.6 }), true, 4)).toEqual([]); // wrong direction
    d.experiment(exp({ t: 10 }), true, 5);
    const out = d.experiment(exp({ t: 85_000, done: true, pi: 0.67 }), true, 6);
    expect(out).toContain('tmaze');
    expect(d.experiment(exp({ goal: 'findFood', target: 0, t: 1 }), true, 7)).toEqual([]);
    expect(d.experiment(exp({ goal: 'findFood', target: 0, t: 30_000, done: true, pi: null }), true, 8)).toEqual([]);
  });

  it('apl: one whole conditioning run with APL on and one with APL off (toggling mid-run does not count)', () => {
    const d = new AchievementDetector();
    const run = (apl: boolean, flip = false) => {
      d.experiment(exp({ t: 5 }), apl, 0);
      if (flip) d.experiment(exp({ t: 40_000 }), !apl, 1);
      return d.experiment(exp({ t: 90_000, done: true, pi: 0.1 }), flip ? !apl : apl, 2);
    };
    expect(run(true)).toEqual([]);
    expect(run(false, true)).toEqual([]); // switched during the run
    expect(run(true)).toEqual([]);
    expect(run(false)).toEqual(['apl']);
    expect(d.seen.has('apl')).toBe(true);
  });

  it('opto: a rule that makes a reflex fire, stops walking, or changes learned values without dopamine', () => {
    // behaviour: the Giant Fiber starts firing after Giant Fiber neurons are switched on with light
    let d = new AchievementDetector();
    for (let t = 0; t <= 3000; t += 33) d.frame(frame(t));
    d.optoChanged(1, 3000);
    let got: string[] = [];
    for (let t = 3033; t <= 6000; t += 33) got = got.concat(d.frame(frame(t, { opto: 1, motor: { ...motor0(), gf: 80 } })));
    expect(got).toEqual(['opto']);
    // nothing happens → nothing is paid
    d = new AchievementDetector();
    for (let t = 0; t <= 3000; t += 33) d.frame(frame(t));
    d.optoChanged(1, 3000);
    got = [];
    for (let t = 3033; t <= 15_000; t += 33) got = got.concat(d.frame(frame(t, { opto: 1 })));
    expect(got).toEqual([]);
    // walking stops (walking neurons silenced)
    d = new AchievementDetector();
    for (let t = 0; t <= 3000; t += 33) d.frame(frame(t));
    d.optoChanged(1, 3000);
    got = [];
    for (let t = 3033; t <= 7000; t += 33) got = got.concat(d.frame(frame(t, { opto: 1, motor: { ...motor0(), walkL: 2, walkR: 2 } })));
    expect(got).toEqual(['opto']);
    // learning by light: PAM switched on → a probed smell gets a learned value with NO button dopamine
    d = new AchievementDetector();
    d.frame(frame(0, { probes: [0, 0] }));
    d.optoChanged(1, 100);
    d.frame(frame(200, { opto: 1, probes: [0, 0] }));
    got = d.frame(frame(1500, { opto: 1, probes: [0.5, 0] }));
    expect(got).toEqual(['opto']);
    // … but the same change WITH the player's dopamine is ordinary learning, not optogenetics
    d = new AchievementDetector();
    d.optoChanged(1, 0);
    d.frame(frame(100, { opto: 1, probes: [0] }));
    expect(d.frame(frame(1500, { opto: 1, probes: [0.6], reinforce: { pam: 1, ppl1: 0 } }))).toEqual([]);
  });
});

/** two in-memory "tabs" on one channel */
function fakeChannel() {
  const ends: { onmessage: ((e: { data: unknown }) => void) | null; postMessage(m: unknown): void; close(): void }[] = [];
  const make = () => {
    const me = { onmessage: null as ((e: { data: unknown }) => void) | null, postMessage(m: unknown) { for (const o of ends) if (o !== me) o.onmessage?.({ data: structuredClone(m) }); }, close() { ends.splice(ends.indexOf(me), 1); } };
    ends.push(me); return me;
  };
  return make;
}

describe('NeuroLink (the Neuro Lab tab)', () => {
  it('no game tab → "open Leo Planet", achievements wait; a game tab appears → they are sent', () => {
    let now = 0;
    const make = fakeChannel(), game = make();
    const got: NeuroBus[] = [];
    let changes = 0;
    const link = new NeuroLink({ channel: make, clock: () => now, onChange: () => changes++, onStars: () => {} });
    link.start();
    expect(link.linked).toBeNull();
    now = 2000; link.ping();
    expect(link.linked).toBe(false);
    link.achieve('reflex', 111); link.achieve('reflex', 112); link.achieve('memory', 113);
    expect(link.pending).toBe(2); // one per kind
    // the game tab answers pings from now on (logged in) and records achievements
    game.onmessage = e => { const m = e.data as NeuroBus; if (m.t === 'neuroPing') game.postMessage({ t: 'neuroPong', ready: true }); else got.push(m); };
    now = 3000; link.ping();
    expect(link.linked).toBe(true);
    // one at a time, oldest first (the first reflex keeps its place and its ts); the next one only after the server's answer and its spam gap
    expect(got).toEqual([{ t: 'neuroAch', kind: 'reflex', ts: 111 }]);
    game.postMessage({ t: 'neuroStars', kind: 'reflex', stars: 3, first: true, text: 'x' });
    expect(got.length).toBe(1);
    now = 3000 + LINK.gapMs; link.ping();
    expect(got).toEqual([{ t: 'neuroAch', kind: 'reflex', ts: 111 }, { t: 'neuroAch', kind: 'memory', ts: 113 }]);
    game.postMessage({ t: 'neuroStars', kind: 'memory', stars: 3, first: true, text: 'x' });
    expect(link.pending).toBe(0);
    // the game tab closes → after a few seconds the hint comes back
    game.onmessage = null;
    now = 20_000; link.ping();
    expect(link.linked).toBe(false);
    expect(changes).toBe(3);
  });
  /** A game tab + server with the server's spam guard: anything sooner than NEURO_MIN_GAP_S after the last accepted one is dropped
   *  without an answer; a ts it has seen is ignored. `lose` = answers that get lost on the way back. */
  function fakeServer(make: () => ReturnType<ReturnType<typeof fakeChannel>>, clock: () => number, lose = 0) {
    const game = make(), sent: { kind: NeuroKind; ts: number; at: number }[] = [], paid: NeuroKind[] = [], seen = new Set<number>();
    let at = -Infinity;
    game.onmessage = e => {
      const m = e.data as NeuroBus;
      if (m.t === 'neuroPing') return game.postMessage({ t: 'neuroPong', ready: true });
      if (m.t !== 'neuroAch') return;
      sent.push({ kind: m.kind, ts: m.ts, at: clock() });
      if (seen.has(m.ts) || clock() - at < NEURO_MIN_GAP_S * 1000) return;
      at = clock(); seen.add(m.ts); paid.push(m.kind);
      if (lose-- > 0) return;
      game.postMessage({ t: 'neuroStars', kind: m.kind, stars: 3, first: true, text: 'x' });
    };
    return { sent, paid };
  }
  it('several rewards at once: each one is paid exactly once (the server drops what comes within its spam gap)', () => {
    let now = 0;
    const make = fakeChannel(), srv = fakeServer(make, () => now);
    const stars: NeuroKind[] = [];
    const link = new NeuroLink({ channel: make, clock: () => now, onChange: () => {}, onStars: m => stars.push(m.kind) });
    link.start();
    expect(link.linked).toBe(true);
    // the Worm Lab case: the laser medal and the mystery medal in the same second, and a third one right after
    link.achieve('wormlaser', 1); link.achieve('wormcase', 2);
    now = 400; link.achieve('wormsmell', 3); link.achieve('wormcase', 4);
    expect(link.pending).toBe(2); // the first was answered at once
    for (; now < 30_000; now += 250) link.ping();
    expect(srv.paid).toEqual(['wormlaser', 'wormcase', 'wormsmell']);
    expect(stars).toEqual(['wormlaser', 'wormcase', 'wormsmell']);
    expect(srv.sent.map(s => s.ts)).toEqual([1, 2, 3]); // nothing sent into the gap, nothing sent twice
    expect(link.pending).toBe(0);
  });
  it('another lab tab used the server\'s gap, or the answer got lost: sent again, then given up (never twice paid)', () => {
    let now = 0;
    const make = fakeChannel(), srv = fakeServer(make, () => now, 1);
    const other = make();
    const link = new NeuroLink({ channel: make, clock: () => now, onChange: () => {}, onStars: () => {} });
    link.start();
    link.achieve('spacemars', 7); // paid, but the answer is lost
    now = 1000; other.postMessage({ t: 'neuroAch', kind: 'tmaze', ts: 8 }); // the Neuro Lab tab: dropped by the gap (its own link sends it again)
    link.achieve('wormlaser', 9);
    for (; now < 60_000; now += 250) link.ping();
    expect(srv.paid).toEqual(['spacemars', 'wormlaser']);
    expect(srv.sent.filter(s => s.ts === 7).length).toBe(LINK.tries);
    expect(link.pending).toBe(0);
  });
  it('a game tab that is not logged in does not count', () => {
    let now = 0;
    const make = fakeChannel(), game = make();
    game.onmessage = e => { if ((e.data as NeuroBus).t === 'neuroPing') game.postMessage({ t: 'neuroPong', ready: false }); };
    const link = new NeuroLink({ channel: make, clock: () => now, onChange: () => {}, onStars: () => {} });
    link.start(); now = 2000; link.ping();
    expect(link.linked).toBe(false);
  });
  it('words for the toasts, EN and RU', () => {
    expect(achText('tmaze', 'en', false)).toMatch(/Open Leo Planet in another tab to collect Molly Stars/);
    expect(achText('tmaze', 'ru', true)).toMatch(/Leo Planet/);
    expect(starsText({ kind: 'apl', stars: 3, first: true, text: 'server words' }, 'en')).toBe('server words');
    expect(starsText({ kind: 'apl', stars: 3, first: true, text: 'x' }, 'ru')).toMatch(/\+3 Molly Stars — впервые/);
  });
});

describe('the game tab bridge + the Neuro Lab link over a real BroadcastChannel', () => {
  it('ping → pong, achievement → server message, server answer → stars toast', async () => {
    const sent: ClientMsg[] = [];
    let inGame = true;
    const bridge = startNeuroBridge(m => sent.push(m), () => inGame);
    const stars: unknown[] = [];
    const link = new NeuroLink({ onChange: () => {}, onStars: m => stars.push(m) });
    link.start();
    const tick = () => new Promise(r => setTimeout(r, 30));
    for (let i = 0; i < 20 && !link.linked; i++) { await tick(); link.ping(); }
    expect(link.linked).toBe(true);
    link.achieve('opto', 42);
    for (let i = 0; i < 20 && !sent.length; i++) await tick();
    expect(sent).toEqual([{ t: 'neuro', kind: 'opto', ts: 42 }]);
    bridge.reply({ t: 'neuro', kind: 'opto', stars: 3, first: true, text: 'yay' });
    for (let i = 0; i < 20 && !stars.length; i++) await tick();
    expect(stars).toEqual([{ t: 'neuroStars', kind: 'opto', stars: 3, first: true, text: 'yay' }]);
    // logged out: achievements are not forwarded
    inGame = false;
    sent.length = 0;
    (link as unknown as { linked: boolean }).linked = true; // pretend the link has not noticed yet
    link.achieve('reflex', 43);
    await tick(); await tick();
    expect(sent).toEqual([]);
    link.stop();
  });
});
