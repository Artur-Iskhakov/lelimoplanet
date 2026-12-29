// 🪰 Fly School → pet fly: the pure rules (docs/specs/fly-pet.md §8 FP-01 … FP-14 and §15.6 FP-17 … FP-23 at the rule level).
// The clock is injected (`now` in ms), so nothing here waits or reads the real time.
import { describe, expect, it } from 'vitest';
import {
  FLY_ACTS, FLY_CORE, FLY_DANCE_GAP_S, FLY_EXTRA, FLY_MAX_LEVEL, FLY_MIN_GAP_S, FLY_SKILL_BIT, FLY_STAGES, FLY_TRICK_GAP_S, FLY_TS_KEEP,
  bandAllowed, flyLevel, flyPetApply, flySkills, flyView, newFlyGuard, newFlyPet, packPet, shellAllowed, tintAllowed, unpackPet,
  type FlyGuard, type FlyMsg, type FlyPetState, type FlyPetView, type FlyStage,
} from '../../shared/flypet';
import { parseNeuroBus } from '../../shared/neuro';
import { parseClientMsg } from '../../shared/schema';

const GAP = FLY_MIN_GAP_S * 1000, TRICK_GAP = FLY_TRICK_GAP_S * 1000;

/** A pet with its own clock: every `go` is one message, `gap` ms after the one before (default: just past the gap). */
function pet() {
  const S: FlyPetState = newFlyPet(), G: FlyGuard = newFlyGuard();
  let now = 1_000_000;
  return {
    S, G,
    go(m: FlyMsg, gap = GAP) { now += gap; return flyPetApply(S, G, m, now); },
    snap: () => JSON.stringify(S),
  };
}
/** stages done and the hatch opened: level 1, out */
function released() {
  const f = pet();
  for (const stage of FLY_CORE) expect(f.go({ act: 'stage', stage })).toEqual({ ok: true, up: 'stage' });
  expect(f.go({ act: 'release' })).toEqual({ ok: true, up: 'release' });
  return f;
}
/** no looks, no lessons 4-7: what unpackPet adds to { level, band } */
const PLAIN = { tint: 0, shell: 0, sugar: false, danger: false, groom: false, brake: false };
/** every order of the four later stages (24) and every subset (16) */
const perms = <T>(a: readonly T[]): T[][] => (a.length <= 1 ? [[...a]] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(r => [x, ...r])));
const subsets = <T>(a: readonly T[]): T[][] => Array.from({ length: 1 << a.length }, (_, m) => a.filter((_x, i) => m & (1 << i)));
/** released + one practice lesson: level 2 */
function level2() {
  const f = released();
  expect(f.go({ act: 'stage', stage: 'jump' })).toEqual({ ok: true, up: 'level' });
  return f;
}

describe('FP-01 flypet client message (zod, strict)', () => {
  const parse = (m: object) => parseClientMsg(JSON.stringify({ t: 'flypet', ...m }));
  it('accepts each valid act', () => {
    for (const act of FLY_ACTS) expect(parse({ act }), act).toEqual({ t: 'flypet', act });
    for (const stage of FLY_STAGES) expect(parse({ act: 'stage', stage, ts: 12345 })).toEqual({ t: 'flypet', act: 'stage', stage, ts: 12345 });
    for (const band of [0, 1, 7]) expect(parse({ act: 'band', band })).toEqual({ t: 'flypet', act: 'band', band });
    for (const tint of [0, 1, 2, 3]) expect(parse({ act: 'tint', tint })).toEqual({ t: 'flypet', act: 'tint', tint });
    for (const shell of [0, 1]) expect(parse({ act: 'shell', shell })).toEqual({ t: 'flypet', act: 'shell', shell });
  });
  it('refuses an unknown act or stage, a band outside 0-7, a ts that is not a finite number, and any extra key', () => {
    const bad: object[] = [
      {}, { act: 'fly' }, { act: 'Stage' }, { act: 7 },
      { act: 'stage', stage: 'swim' }, { act: 'stage', stage: 3 }, { act: 'stage', stage: null },
      { act: 'band', band: -1 }, { act: 'band', band: 8 }, { act: 'band', band: 1.5 }, { act: 'band', band: '1' },
      { act: 'stage', stage: 'jump', ts: -1 }, { act: 'stage', stage: 'jump', ts: 1e16 }, { act: 'stage', stage: 'jump', ts: '5' }, { act: 'stage', stage: 'jump', ts: null },
      // FP-20: tint outside 0-3, shell outside 0-1
      { act: 'tint', tint: -1 }, { act: 'tint', tint: 4 }, { act: 'tint', tint: 1.5 }, { act: 'tint', tint: '1' }, { act: 'tint', tint: null },
      { act: 'shell', shell: -1 }, { act: 'shell', shell: 2 }, { act: 'shell', shell: 0.5 }, { act: 'shell', shell: true }, { act: 'shell', shell: null },
      // S18: only stage ids travel: a tap spot, T-maze choices, counts or a brake result make the whole message invalid
      { act: 'stage', stage: 'sugar', x: 3, y: 4 }, { act: 'stage', stage: 'danger', choices: [1, 0, 1] }, { act: 'stage', stage: 'danger', n: 5 },
      { act: 'stage', stage: 'brake', on: 4, off: 2 }, { act: 'stage', stage: 'brake', brake: true }, { act: 'stage', stage: 'groom', count: 1 },
      { act: 'trick', name: 'Buzz' }, { act: 'trick', id: 3 }, { act: 'release', text: 'hi' }, { act: 'out', level: 2 }, { act: 'stage', stage: 'jump', practice: 99 },
    ];
    for (const m of bad) expect(parse(m), JSON.stringify(m)).toBeNull();
    // JSON has no NaN / Infinity: they arrive as null or as a number past the range
    expect(parseClientMsg('{"t":"flypet","act":"stage","stage":"jump","ts":1e999}')).toBeNull();
    expect(parseClientMsg('{"t":"flypet","act":"stage","stage":"jump","ts":NaN}')).toBeNull();
  });
});

describe('fly pet rules', () => {
  it('FP-02 a new pet is empty: no stages, not released, not out, level 0', () => {
    expect(flyView(undefined)).toEqual({ stages: [], released: false, out: false, level: 0, practice: 0, band: 0, tint: 0, shell: 0 });
    expect(flyView(newFlyPet())).toEqual(flyView(undefined));
    expect(packPet(flyView(undefined))).toBe(0);
    expect('ts' in flyView({ ...newFlyPet(), ts: [1, 2] })).toBe(false); // the nonces are never shown (S8)
  });

  it('FP-03 stages only in order: jump → drive → blue, each appended once', () => {
    const f = pet();
    const empty = f.snap();
    expect(f.go({ act: 'stage', stage: 'drive' })).toEqual({ ok: false, why: 'order' });
    expect(f.go({ act: 'stage', stage: 'blue' })).toEqual({ ok: false, why: 'order' });
    expect(f.go({ act: 'stage', stage: 'sugar' })).toEqual({ ok: false, why: 'order' }); // stages 4-7: only after release (FP-17)
    expect(f.go({ act: 'stage' })).toEqual({ ok: false, why: 'order' });
    expect(f.snap()).toBe(empty);
    expect(f.go({ act: 'stage', stage: 'jump' })).toEqual({ ok: true, up: 'stage' });
    expect(f.go({ act: 'stage', stage: 'blue' })).toEqual({ ok: false, why: 'order' });
    expect(f.go({ act: 'stage', stage: 'drive' })).toEqual({ ok: true, up: 'stage' });
    expect(f.go({ act: 'stage', stage: 'blue' })).toEqual({ ok: true, up: 'stage' });
    expect(f.S.stages).toEqual(['jump', 'drive', 'blue']);
    expect(f.go({ act: 'stage', stage: 'sugar' })).toEqual({ ok: false, why: 'order' });
    expect(flyView(f.S)).toMatchObject({ released: false, out: false, level: 0, practice: 0 });
  });

  it('FP-04 the same stage again before release, or the same ts twice → dup, state unchanged', () => {
    const f = pet();
    expect(f.go({ act: 'stage', stage: 'jump', ts: 11 })).toEqual({ ok: true, up: 'stage' });
    const one = f.snap();
    expect(f.go({ act: 'stage', stage: 'jump', ts: 12 })).toEqual({ ok: false, why: 'dup' }); // same stage, new nonce
    expect(f.go({ act: 'stage', stage: 'jump' })).toEqual({ ok: false, why: 'dup' });
    expect(f.go({ act: 'stage', stage: 'drive', ts: 11 })).toEqual({ ok: false, why: 'dup' }); // next stage, used nonce (a second game tab)
    expect(f.snap()).toBe(one);
    expect(f.S.ts).toEqual([11]); // a refused nonce is not remembered
    // after release a used nonce still does not count as practice
    expect(f.go({ act: 'stage', stage: 'drive', ts: 13 }).ok).toBe(true);
    expect(f.go({ act: 'stage', stage: 'blue', ts: 14 }).ok).toBe(true);
    expect(f.go({ act: 'release' }).ok).toBe(true);
    const rel = f.snap();
    expect(f.go({ act: 'stage', stage: 'jump', ts: 14 })).toEqual({ ok: false, why: 'dup' });
    expect(f.snap()).toBe(rel);
  });

  it('S8 only the last 20 nonces are kept', () => {
    const f = released();
    for (let ts = 1; ts <= FLY_TS_KEEP + 5; ts++) expect(f.go({ act: 'stage', stage: 'jump', ts }).ok).toBe(true);
    expect(f.S.ts).toHaveLength(FLY_TS_KEEP);
    expect(f.S.ts[0]).toBe(6); expect(f.S.ts.at(-1)).toBe(FLY_TS_KEEP + 5);
  });

  it('FP-05 release needs the 3 core stages; then released, out, level 1; a second release → dup', () => {
    const f = pet();
    for (let n = 0; n < FLY_CORE.length; n++) {
      const before = f.snap();
      expect(f.go({ act: 'release' }), `${n} stages`).toEqual({ ok: false, why: 'early' });
      expect(f.snap()).toBe(before);
      expect(f.go({ act: 'stage', stage: FLY_CORE[n] }).ok).toBe(true);
    }
    expect(f.go({ act: 'release' })).toEqual({ ok: true, up: 'release' });
    expect(flyView(f.S)).toEqual({ stages: ['jump', 'drive', 'blue'], released: true, out: true, level: 1, practice: 0, band: 0, tint: 0, shell: 0 });
    const rel = f.snap();
    expect(f.go({ act: 'release' })).toEqual({ ok: false, why: 'dup' });
    expect(f.snap()).toBe(rel);
  });

  it('FP-06 out / home: refused before release; after it they switch what the others see (level | band << 3 | ..., 0 = no pet)', () => {
    const f = pet();
    const empty = f.snap();
    expect(f.go({ act: 'out' })).toEqual({ ok: false, why: 'early' });
    expect(f.go({ act: 'home' })).toEqual({ ok: false, why: 'early' });
    expect(f.snap()).toBe(empty);
    const g = level2();
    expect(packPet(flyView(g.S))).toBe(2);
    expect(g.go({ act: 'band', band: 3 })).toEqual({ ok: true });
    expect(packPet(flyView(g.S))).toBe(2 + 8 * 3);
    expect(unpackPet(packPet(flyView(g.S)))).toEqual({ level: 2, band: 3, ...PLAIN });
    expect(g.go({ act: 'home' })).toEqual({ ok: true });
    expect(flyView(g.S)).toMatchObject({ released: true, out: false, level: 2, band: 3 });
    expect(packPet(flyView(g.S))).toBe(0);
    expect(unpackPet(0)).toBeNull(); expect(unpackPet(undefined)).toBeNull();
    expect(g.go({ act: 'out' })).toEqual({ ok: true });
    expect(packPet(flyView(g.S))).toBe(26);
    // every value fits the snapshot number and never collides with "no pet"
    for (let level = 1; level <= FLY_MAX_LEVEL; level++) for (let band = 0; band <= 7; band++) {
      const n = packPet({ stages: [], released: true, out: true, level, practice: 0, band, tint: 0, shell: 0 });
      expect(n).toBeGreaterThan(0); expect(unpackPet(n)).toEqual({ level, band, ...PLAIN });
    }
  });

  it('FP-07 practice after release: +1 each, level 2 the first time; practice alone never goes past 2', () => {
    const f = released();
    expect(flyLevel(f.S)).toBe(1);
    expect(f.go({ act: 'stage', stage: 'drive' })).toEqual({ ok: true, up: 'level' });
    expect(flyView(f.S)).toMatchObject({ practice: 1, level: 2, stages: ['jump', 'drive', 'blue'] });
    for (let n = 2; n <= 12; n++) {
      expect(f.go({ act: 'stage', stage: FLY_CORE[n % 3] })).toEqual({ ok: true }); // no `up`
      expect(flyView(f.S)).toMatchObject({ practice: n, level: 2 });
    }
    expect(f.S.stages).toEqual(['jump', 'drive', 'blue']); // practice never adds a stage
  });

  it('FP-08 trick: level 2 only, and at most one per 3 s of the injected clock', () => {
    const one = released();
    expect(one.go({ act: 'trick' })).toEqual({ ok: false, why: 'level' });
    expect(pet().go({ act: 'trick' })).toEqual({ ok: false, why: 'level' });
    const f = level2();
    const before = f.snap();
    expect(f.go({ act: 'trick' })).toEqual({ ok: true });
    expect(f.go({ act: 'trick' }, GAP)).toEqual({ ok: false, why: 'slow' }); // 1 s later: past the message gap, inside the trick gap
    expect(f.go({ act: 'trick' }, GAP)).toEqual({ ok: false, why: 'slow' }); // 2 s
    expect(f.go({ act: 'trick' }, GAP - 1)).toEqual({ ok: false, why: 'slow' }); // 2.999 s
    expect(f.go({ act: 'trick' }, GAP)).toEqual({ ok: true }); // 3.999 s after the first accepted trick
    expect(f.go({ act: 'trick' }, TRICK_GAP)).toEqual({ ok: true }); // exactly the gap is enough
    expect(f.go({ act: 'home' }, GAP)).toEqual({ ok: true }); // other acts are not held back by the trick gap
    expect(f.snap()).not.toBe(before);
    expect(f.S.practice).toBe(1); // a trick is not practice
  });

  it('FP-09 band: 0 always; 1-3 need level 2; 4-6 not before level 4; 7 unused', () => {
    expect(pet().go({ act: 'band', band: 0 })).toEqual({ ok: true });
    for (const f of [pet(), released()]) for (let band = 1; band <= 7; band++) {
      expect(f.go({ act: 'band', band }), `band ${band}`).toEqual({ ok: false, why: 'level' });
      expect(f.S.band).toBe(0);
    }
    const f = level2();
    for (const band of [1, 2, 3, 0, 2]) { expect(f.go({ act: 'band', band })).toEqual({ ok: true }); expect(f.S.band).toBe(band); }
    for (const band of [4, 5, 6, 7, -1, 8, 1.5, Number.NaN]) {
      expect(f.go({ act: 'band', band }), `band ${band}`).toEqual({ ok: false, why: 'level' });
      expect(f.S.band).toBe(2);
    }
    expect(f.go({ act: 'band' })).toEqual({ ok: false, why: 'level' });
    expect(bandAllowed(0, 0)).toBe(true); expect(bandAllowed(3, 1)).toBe(false); expect(bandAllowed(3, 2)).toBe(true); expect(bandAllowed(4, 2)).toBe(false);
  });

  it('FD-03 practice colours: at level 4, 3 / 6 / 10 lessons done again open bands 4 / 5 / 6, one at a time; a chosen colour stays', () => {
    const opens = (practice: number, level = 4) => [4, 5, 6, 7].filter(b => bandAllowed(b, level, practice));
    expect([0, 2, 3, 5, 6, 9, 10, 999].map(n => opens(n))).toEqual([[], [], [4], [4], [4, 5], [4, 5], [4, 5, 6], [4, 5, 6]]);
    expect(opens(999, 3)).toEqual([]); // practice alone is not enough
    const f = released();
    for (const stage of FLY_EXTRA) expect(f.go({ act: 'stage', stage })).toMatchObject({ ok: true });
    for (let i = 0; i < 3; i++) { expect(f.go({ act: 'band', band: 4 })).toEqual({ ok: false, why: 'level' }); expect(f.go({ act: 'stage', stage: 'jump' })).toEqual({ ok: true }); }
    expect(f.go({ act: 'band', band: 4 })).toEqual({ ok: true });
    expect(f.go({ act: 'band', band: 5 })).toEqual({ ok: false, why: 'level' });
    expect(unpackPet(packPet(flyView(f.S)))).toMatchObject({ level: 4, band: 4 });
  });

  it('FD-01 Blue dance: level 2, changes nothing saved, shares the trick gap and has its own 10 s gap (L2: not repeatable at someone)', () => {
    const G = () => newFlyGuard(), st = (practice: number): FlyPetState => ({ stages: [...FLY_CORE], released: true, out: true, practice, band: 0, ts: [] });
    expect(flyPetApply(st(0), G(), { act: 'dance' }, 0)).toEqual({ ok: false, why: 'level' });
    const S = st(1), g = G(), before = JSON.stringify(S), at = (act: 'dance' | 'trick', s: number) => flyPetApply(S, g, { act }, s * 1000);
    expect(at('dance', 0)).toEqual({ ok: true });
    expect(at('trick', FLY_TRICK_GAP_S - 1)).toEqual({ ok: false, why: 'slow' });
    expect(at('trick', FLY_TRICK_GAP_S)).toEqual({ ok: true });
    expect(at('dance', FLY_DANCE_GAP_S - 1)).toEqual({ ok: false, why: 'slow' });
    expect(at('dance', FLY_DANCE_GAP_S)).toEqual({ ok: true });
    let danced = 0; for (let s = 20; s < 80; s++) if (at('dance', s).ok) danced++;
    expect(danced).toBe(6);
    expect(JSON.stringify(S)).toBe(before);
  });

  it('FP-13 guard: a message closer than 1 s to the one before → slow, nothing changes; the gap scale shrinks it', () => {
    const f = pet();
    expect(f.go({ act: 'stage', stage: 'jump' })).toEqual({ ok: true, up: 'stage' });
    const one = f.snap(), at = f.G.at;
    expect(f.go({ act: 'stage', stage: 'drive' }, 0)).toEqual({ ok: false, why: 'slow' });
    expect(f.go({ act: 'stage', stage: 'drive' }, GAP - 1)).toEqual({ ok: false, why: 'slow' });
    expect(f.snap()).toBe(one);
    expect(f.G.at).toBe(at); // a "slow" message does not restart the gap (spam cannot lock the player out)
    expect(f.go({ act: 'stage', stage: 'drive' }, 1)).toEqual({ ok: true, up: 'stage' }); // exactly 1 s after the accepted one
    // a refused (not slow) message does restart the gap
    expect(f.go({ act: 'release' })).toEqual({ ok: false, why: 'early' });
    expect(f.go({ act: 'stage', stage: 'blue' }, GAP - 1)).toEqual({ ok: false, why: 'slow' });
    // gap scale (tests): 0.001 → 1 ms; 0 → no gap at all
    const S = newFlyPet(), G = newFlyGuard();
    expect(flyPetApply(S, G, { act: 'stage', stage: 'jump' }, 5000, 0.001)).toEqual({ ok: true, up: 'stage' });
    expect(flyPetApply(S, G, { act: 'stage', stage: 'drive' }, 5000, 0.001)).toEqual({ ok: false, why: 'slow' });
    expect(flyPetApply(S, G, { act: 'stage', stage: 'drive' }, 5001, 0.001)).toEqual({ ok: true, up: 'stage' });
    expect(flyPetApply(S, G, { act: 'stage', stage: 'blue' }, 5001, 0)).toEqual({ ok: true, up: 'stage' });
    expect(flyPetApply(S, G, { act: 'release' }, 5001, 0)).toEqual({ ok: true, up: 'release' });
  });

  it('S8 a saved state survives JSON (the profile is stored as JSON) and the first message after a restart is never slow', () => {
    const f = level2();
    f.go({ act: 'band', band: 1 }); f.go({ act: 'home' });
    const S = JSON.parse(f.snap()) as FlyPetState;
    expect(flyView(S)).toEqual(flyView(f.S));
    expect(flyPetApply(S, newFlyGuard(), { act: 'out' }, 0)).toEqual({ ok: true });
    expect(packPet(flyView(S))).toBe(2 + 8);
  });
});

describe('slice 2: stages 4-7, levels 3-4, wing tint, lab-coat shell (spec §15.6)', () => {
  it('FP-17 before release the four later stages are refused with "order", state unchanged', () => {
    for (let core = 0; core <= FLY_CORE.length; core++) {
      const f = pet();
      for (let i = 0; i < core; i++) expect(f.go({ act: 'stage', stage: FLY_CORE[i] }).ok).toBe(true);
      const before = f.snap();
      for (const stage of FLY_EXTRA) expect(f.go({ act: 'stage', stage, ts: 900 + core }), `${core} core stages, ${stage}`).toEqual({ ok: false, why: 'order' });
      expect(f.snap()).toBe(before);
    }
  });

  it('FP-18 after release each of the four is accepted once in ANY order, appended once; the same one again is practice', () => {
    expect(FLY_EXTRA).toEqual(['sugar', 'danger', 'groom', 'brake']);
    for (const order of perms(FLY_EXTRA)) {
      const f = released();
      order.forEach((stage, i) => {
        const r = f.go({ act: 'stage', stage, ts: 50 + i });
        // 1st new stage: level 1 -> 2; 2nd: 5 stages = level 3; 3rd: no level; 4th: all 7 = level 4
        expect(r, order.join(' ')).toEqual({ ok: true, up: i === 2 ? 'stage' : 'level' });
        expect(f.S.stages).toEqual([...FLY_CORE, ...order.slice(0, i + 1)]);
      });
      expect(f.S.practice).toBe(0);
      // the same ones again: practice, never a second copy, never an `up` (level 4 is the top)
      for (const stage of order) expect(f.go({ act: 'stage', stage })).toEqual({ ok: true });
      expect(f.S.practice).toBe(4);
      expect(f.S.stages).toEqual([...FLY_CORE, ...order]);
      expect(flyLevel(f.S)).toBe(FLY_MAX_LEVEL);
    }
    // a practice lesson first, then a new stage: the level is already 2, so the reply says `stage`
    const g = level2();
    expect(g.go({ act: 'stage', stage: 'groom' })).toEqual({ ok: true, up: 'stage' });
    expect(g.go({ act: 'stage', stage: 'groom' })).toEqual({ ok: true });
    expect(flyView(g.S)).toMatchObject({ stages: ['jump', 'drive', 'blue', 'groom'], practice: 2, level: 2 });
  });

  it('FP-19 levels: 1 released; 2 one practice OR one new stage; 3 = 5 stages; 4 = all 7; never above 4, never down (every subset of stages 4-7)', () => {
    expect(FLY_MAX_LEVEL).toBe(4);
    for (const extra of subsets(FLY_EXTRA)) for (const practice of [0, 1, 5, 999]) {
      const stages = [...FLY_CORE, ...extra] as FlyStage[];
      const want = extra.length === 4 ? 4 : extra.length >= 2 ? 3 : extra.length === 1 || practice >= 1 ? 2 : 1;
      expect(flyLevel({ released: true, stages, practice }), `${extra.join('+') || 'core'} / practice ${practice}`).toBe(want);
      expect(flyLevel({ released: false, stages, practice })).toBe(0); // (cannot happen by the rules; still 0)
      expect(flyLevel({ released: true, stages, practice })).toBeLessThanOrEqual(FLY_MAX_LEVEL);
    }
    // never down: along every path of accepted and refused messages the level only grows
    for (const order of perms(FLY_EXTRA)) {
      const f = released();
      let level = flyLevel(f.S);
      const msgs: FlyMsg[] = [{ act: 'home' }, ...order.flatMap(stage => [{ act: 'stage', stage }, { act: 'stage', stage }, { act: 'trick' }, { act: 'tint', tint: 3 }, { act: 'shell', shell: 1 }, { act: 'release' }] as FlyMsg[]), { act: 'out' }, { act: 'tint', tint: 0 }, { act: 'shell', shell: 0 }];
      for (const m of msgs) { f.go(m, TRICK_GAP); const now = flyLevel(f.S); expect(now).toBeGreaterThanOrEqual(level); level = now; }
      expect(level).toBe(4);
    }
  });

  it('FP-20 tint 1-3 needs level 3, shell 1 needs level 4 → "level" below; 0 always; a look field on the wrong act is ignored', () => {
    const at = (extra: number) => { const f = released(); for (let i = 0; i < extra; i++) expect(f.go({ act: 'stage', stage: FLY_EXTRA[i] }).ok).toBe(true); return f; };
    expect(pet().go({ act: 'tint', tint: 0 })).toEqual({ ok: true });
    expect(pet().go({ act: 'shell', shell: 0 })).toEqual({ ok: true });
    for (const f of [pet(), released(), level2(), at(1)]) { // levels 0, 1, 2, 2
      for (const tint of [1, 2, 3]) expect(f.go({ act: 'tint', tint })).toEqual({ ok: false, why: 'level' });
      expect(f.go({ act: 'shell', shell: 1 })).toEqual({ ok: false, why: 'level' });
      expect(flyView(f.S)).toMatchObject({ tint: 0, shell: 0 });
    }
    for (const f of [at(2), at(3)]) { // level 3
      expect(flyLevel(f.S)).toBe(3);
      for (const tint of [1, 2, 3, 0, 2]) { expect(f.go({ act: 'tint', tint })).toEqual({ ok: true }); expect(flyView(f.S).tint).toBe(tint); }
      for (const tint of [4, -1, 1.5, Number.NaN]) expect(f.go({ act: 'tint', tint }), `tint ${tint}`).toEqual({ ok: false, why: 'level' });
      expect(f.go({ act: 'tint' })).toEqual({ ok: false, why: 'level' });
      expect(f.go({ act: 'shell', shell: 1 })).toEqual({ ok: false, why: 'level' });
      expect(f.go({ act: 'shell', shell: 0 })).toEqual({ ok: true });
      expect(flyView(f.S)).toMatchObject({ tint: 2, shell: 0 });
    }
    const f = at(4); // level 4
    expect(f.go({ act: 'shell', shell: 1 })).toEqual({ ok: true });
    expect(f.go({ act: 'tint', tint: 3 })).toEqual({ ok: true });
    for (const shell of [2, -1, 0.5, Number.NaN]) expect(f.go({ act: 'shell', shell }), `shell ${shell}`).toEqual({ ok: false, why: 'level' });
    expect(f.go({ act: 'shell' })).toEqual({ ok: false, why: 'level' });
    expect(flyView(f.S)).toMatchObject({ tint: 3, shell: 1, band: 0, level: 4 });
    // both fields on the wrong act: harmless (ignored). The schema lets them through, the rules do not read them.
    expect(parseClientMsg(JSON.stringify({ t: 'flypet', act: 'out', tint: 1, shell: 1 }))).toEqual({ t: 'flypet', act: 'out', tint: 1, shell: 1 });
    const before = f.snap();
    expect(f.go({ act: 'home', tint: 1, shell: 0, band: 2 })).toEqual({ ok: true });
    expect(f.go({ act: 'out', tint: 0, shell: 0 })).toEqual({ ok: true });
    expect(f.go({ act: 'band', band: 0, tint: 1, shell: 0 })).toEqual({ ok: true });
    expect(f.go({ act: 'stage', stage: 'jump', tint: 0, shell: 0 })).toEqual({ ok: true });
    expect(f.go({ act: 'trick', tint: 0, shell: 0 })).toEqual({ ok: true });
    expect(JSON.parse(f.snap())).toEqual({ ...JSON.parse(before), practice: 1 });
    const low = released();
    expect(low.go({ act: 'out', tint: 3, shell: 1 })).toEqual({ ok: true });
    expect(flyView(low.S)).toMatchObject({ tint: 0, shell: 0 });
    expect(tintAllowed(0, 0)).toBe(true); expect(tintAllowed(3, 2)).toBe(false); expect(tintAllowed(3, 3)).toBe(true); expect(tintAllowed(4, 4)).toBe(false);
    expect(shellAllowed(0, 0)).toBe(true); expect(shellAllowed(1, 3)).toBe(false); expect(shellAllowed(1, 4)).toBe(true); expect(shellAllowed(2, 4)).toBe(false);
  });

  it('FP-21 packPet / unpackPet round-trip every (level, band, tint, shell, skills); 0 = no pet; the number fits in 13 bits', () => {
    const seen = new Set<number>();
    for (let level = 1; level <= FLY_MAX_LEVEL; level++) for (let band = 0; band <= 7; band++) for (let tint = 0; tint <= 3; tint++) for (let shell = 0; shell <= 1; shell++)
      for (const extra of subsets(FLY_EXTRA)) {
        const v: FlyPetView = { stages: [...FLY_CORE, ...extra], released: true, out: true, level, practice: 0, band, tint, shell };
        const n = packPet(v);
        expect(Number.isInteger(n)).toBe(true); expect(n).toBeGreaterThan(0); expect(n).toBeLessThan(1 << 13);
        expect(unpackPet(n)).toEqual({ level, band, tint, shell, sugar: extra.includes('sugar'), danger: extra.includes('danger'), groom: extra.includes('groom'), brake: extra.includes('brake') });
        expect(seen.has(n)).toBe(false); seen.add(n); // no two looks share a number
        expect(packPet({ ...v, out: false })).toBe(0); expect(packPet({ ...v, released: false })).toBe(0);
      }
    expect(seen.size).toBe(4 * 8 * 4 * 2 * 16);
    expect(FLY_SKILL_BIT).toEqual({ sugar: 1, danger: 2, groom: 4, brake: 8 });
    expect(flySkills(FLY_CORE)).toBe(0); expect(flySkills(FLY_STAGES)).toBe(15); expect(flySkills(['jump', 'groom'])).toBe(4);
    // the layout of spec §15.2.6
    expect(packPet({ stages: ['jump', 'drive', 'blue', 'danger', 'brake'], released: true, out: true, level: 3, practice: 0, band: 2, tint: 1, shell: 0 })).toBe(3 | (2 << 3) | (1 << 6) | (0 << 8) | (10 << 9));
    for (const bad of [0, undefined, -5, 1.5, Number.NaN]) expect(unpackPet(bad as number)).toBeNull();
  });

  it('FP-23 a saved state with tint, shell and the new stages survives JSON; a state saved before slice 2 reads as tint 0, shell 0', () => {
    const f = released();
    for (const stage of ['brake', 'sugar', 'groom', 'danger'] as const) f.go({ act: 'stage', stage });
    f.go({ act: 'tint', tint: 2 }); f.go({ act: 'shell', shell: 1 }); f.go({ act: 'band', band: 3 });
    const S = JSON.parse(f.snap()) as FlyPetState;
    expect(flyView(S)).toEqual({ stages: ['jump', 'drive', 'blue', 'brake', 'sugar', 'groom', 'danger'], released: true, out: true, level: 4, practice: 0, band: 3, tint: 2, shell: 1 });
    expect(packPet(flyView(S))).toBe(4 | (3 << 3) | (2 << 6) | (1 << 8) | (15 << 9));
    const old = JSON.parse('{"stages":["jump","drive","blue"],"released":true,"out":true,"practice":1,"band":1,"ts":[5]}') as FlyPetState;
    expect(flyView(old)).toEqual({ stages: ['jump', 'drive', 'blue'], released: true, out: true, level: 2, practice: 1, band: 1, tint: 0, shell: 0 });
    expect(flyPetApply(old, newFlyGuard(), { act: 'stage', stage: 'sugar' }, 0)).toEqual({ ok: true, up: 'stage' }); // an MVP pet goes on with lessons 4-7
  });
});

describe('FP-14 NeuroBus messages between the lab page and the game tab', () => {
  const view = { stages: ['jump', 'drive'], released: false, out: false, level: 0, practice: 0, band: 0, tint: 0, shell: 0 };
  it('accepts neuroFly, neuroFlyAct, neuroFlyState and a pet on neuroPong', () => {
    for (const stage of FLY_STAGES) expect(parseNeuroBus({ t: 'neuroFly', stage, ts: 42 })).toEqual({ t: 'neuroFly', stage, ts: 42 });
    expect(parseNeuroBus({ t: 'neuroFlyAct', act: 'release' })).toEqual({ t: 'neuroFlyAct', act: 'release' });
    expect(parseNeuroBus({ t: 'neuroFlyState', pet: view })).toEqual({ t: 'neuroFlyState', pet: view });
    expect(parseNeuroBus({ t: 'neuroFlyState', pet: view, why: 'order' })).toEqual({ t: 'neuroFlyState', pet: view, why: 'order' });
    expect(parseNeuroBus({ t: 'neuroPong', ready: true, little: false, pet: view })).toEqual({ t: 'neuroPong', ready: true, little: false, pet: view });
    expect(parseNeuroBus({ t: 'neuroPong', ready: true, little: true })).toEqual({ t: 'neuroPong', ready: true, little: true });
  });
  it('FP-23 views with the new stages, levels 3-4, tint and shell pass; a view from an older game tab (no tint / shell) reads as 0', () => {
    const full = { stages: [...FLY_STAGES], released: true, out: true, level: 4, practice: 3, band: 2, tint: 3, shell: 1 };
    expect(parseNeuroBus({ t: 'neuroFlyState', pet: full })).toEqual({ t: 'neuroFlyState', pet: full });
    expect(parseNeuroBus({ t: 'neuroPong', ready: true, little: false, pet: full })).toEqual({ t: 'neuroPong', ready: true, little: false, pet: full });
    for (const extra of subsets(FLY_EXTRA)) {
      const v = flyView({ ...newFlyPet(), stages: [...FLY_CORE, ...extra], released: true, out: true });
      expect(parseNeuroBus({ t: 'neuroFlyState', pet: v })).toEqual({ t: 'neuroFlyState', pet: v });
    }
    const { tint: _t, shell: _s, ...old } = view;
    expect(parseNeuroBus({ t: 'neuroFlyState', pet: old })).toEqual({ t: 'neuroFlyState', pet: view });
    for (const bad of [{ tint: 4 }, { tint: -1 }, { tint: 1.5 }, { tint: '1' }, { shell: 2 }, { shell: -1 }, { shell: true }])
      expect(parseNeuroBus({ t: 'neuroFlyState', pet: { ...full, ...bad } }), JSON.stringify(bad)).toBeNull();
  });
  it('returns null for bad stage ids, bad acts and a pet that is not an object', () => {
    for (const m of [
      { t: 'neuroFly', stage: 'swim', ts: 1 }, { t: 'neuroFly', stage: 3, ts: 1 }, { t: 'neuroFly', ts: 1 },
      { t: 'neuroFly', stage: 'jump' }, { t: 'neuroFly', stage: 'jump', ts: '1' }, { t: 'neuroFly', stage: 'jump', ts: Number.NaN }, { t: 'neuroFly', stage: 'jump', ts: Infinity },
      { t: 'neuroFlyAct', act: 'trick' }, { t: 'neuroFlyAct' },
      { t: 'neuroFlyState' }, { t: 'neuroFlyState', pet: null }, { t: 'neuroFlyState', pet: 'fly' }, { t: 'neuroFlyState', pet: 7 }, { t: 'neuroFlyState', pet: [] },
      { t: 'neuroFlyState', pet: { ...view, stages: ['jump', 'swim'] } }, { t: 'neuroFlyState', pet: { ...view, stages: 'jump' } },
    ]) expect(parseNeuroBus(m), JSON.stringify(m)).toBeNull();
    // an unknown reason is dropped, not passed on; a broken pet on neuroPong is dropped, the pong itself stays
    expect(parseNeuroBus({ t: 'neuroFlyState', pet: view, why: 'hacked' })).toEqual({ t: 'neuroFlyState', pet: view });
    expect(parseNeuroBus({ t: 'neuroPong', ready: true, little: false, pet: 'fly' })).toEqual({ t: 'neuroPong', ready: true, little: false });
  });
});
