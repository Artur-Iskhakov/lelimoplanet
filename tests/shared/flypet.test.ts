// 🪰 Fly School → pet fly: the pure rules (docs/specs/fly-pet.md §8, FP-01 … FP-14 at the rule level).
// The clock is injected (`now` in ms), so nothing here waits or reads the real time.
import { describe, expect, it } from 'vitest';
import {
  FLY_ACTS, FLY_CORE, FLY_MIN_GAP_S, FLY_MVP_MAX_LEVEL, FLY_STAGES, FLY_TRICK_GAP_S, FLY_TS_KEEP,
  bandAllowed, flyLevel, flyPetApply, flyView, newFlyGuard, newFlyPet, packPet, unpackPet,
  type FlyGuard, type FlyMsg, type FlyPetState,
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
  });
  it('refuses an unknown act or stage, a band outside 0-7, a ts that is not a finite number, and any extra key', () => {
    const bad: object[] = [
      {}, { act: 'fly' }, { act: 'Stage' }, { act: 7 },
      { act: 'stage', stage: 'swim' }, { act: 'stage', stage: 3 }, { act: 'stage', stage: null },
      { act: 'band', band: -1 }, { act: 'band', band: 8 }, { act: 'band', band: 1.5 }, { act: 'band', band: '1' },
      { act: 'stage', stage: 'jump', ts: -1 }, { act: 'stage', stage: 'jump', ts: 1e16 }, { act: 'stage', stage: 'jump', ts: '5' }, { act: 'stage', stage: 'jump', ts: null },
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
    expect(flyView(undefined)).toEqual({ stages: [], released: false, out: false, level: 0, practice: 0, band: 0 });
    expect(flyView(newFlyPet())).toEqual(flyView(undefined));
    expect(packPet(flyView(undefined))).toBe(0);
    expect('ts' in flyView({ ...newFlyPet(), ts: [1, 2] })).toBe(false); // the nonces are never shown (S8)
  });

  it('FP-03 stages only in order: jump → drive → blue, each appended once', () => {
    const f = pet();
    const empty = f.snap();
    expect(f.go({ act: 'stage', stage: 'drive' })).toEqual({ ok: false, why: 'order' });
    expect(f.go({ act: 'stage', stage: 'blue' })).toEqual({ ok: false, why: 'order' });
    expect(f.go({ act: 'stage', stage: 'sugar' })).toEqual({ ok: false, why: 'order' }); // stages 4-7: after the MVP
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
    expect(flyView(f.S)).toEqual({ stages: ['jump', 'drive', 'blue'], released: true, out: true, level: 1, practice: 0, band: 0 });
    const rel = f.snap();
    expect(f.go({ act: 'release' })).toEqual({ ok: false, why: 'dup' });
    expect(f.snap()).toBe(rel);
  });

  it('FP-06 out / home: refused before release; after it they switch what the others see (level + 8 × band, 0 = no pet)', () => {
    const f = pet();
    const empty = f.snap();
    expect(f.go({ act: 'out' })).toEqual({ ok: false, why: 'early' });
    expect(f.go({ act: 'home' })).toEqual({ ok: false, why: 'early' });
    expect(f.snap()).toBe(empty);
    const g = level2();
    expect(packPet(flyView(g.S))).toBe(2);
    expect(g.go({ act: 'band', band: 3 })).toEqual({ ok: true });
    expect(packPet(flyView(g.S))).toBe(2 + 8 * 3);
    expect(unpackPet(packPet(flyView(g.S)))).toEqual({ level: 2, band: 3 });
    expect(g.go({ act: 'home' })).toEqual({ ok: true });
    expect(flyView(g.S)).toMatchObject({ released: true, out: false, level: 2, band: 3 });
    expect(packPet(flyView(g.S))).toBe(0);
    expect(unpackPet(0)).toBeNull(); expect(unpackPet(undefined)).toBeNull();
    expect(g.go({ act: 'out' })).toEqual({ ok: true });
    expect(packPet(flyView(g.S))).toBe(26);
    // every value fits the snapshot number and never collides with "no pet"
    for (let level = 1; level <= FLY_MVP_MAX_LEVEL; level++) for (let band = 0; band <= 7; band++) {
      const n = packPet({ stages: [], released: true, out: true, level, practice: 0, band });
      expect(n).toBeGreaterThan(0); expect(unpackPet(n)).toEqual({ level, band });
    }
  });

  it('FP-07 practice after release: +1 each, level 2 the first time, never past 2', () => {
    const f = released();
    expect(flyLevel(f.S)).toBe(1);
    expect(f.go({ act: 'stage', stage: 'sugar' })).toEqual({ ok: false, why: 'order' }); // not a finished stage
    expect(f.S.practice).toBe(0);
    expect(f.go({ act: 'stage', stage: 'drive' })).toEqual({ ok: true, up: 'level' });
    expect(flyView(f.S)).toMatchObject({ practice: 1, level: 2, stages: ['jump', 'drive', 'blue'] });
    for (let n = 2; n <= 12; n++) {
      expect(f.go({ act: 'stage', stage: FLY_CORE[n % 3] })).toEqual({ ok: true }); // no `up`
      expect(flyView(f.S)).toMatchObject({ practice: n, level: FLY_MVP_MAX_LEVEL });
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

  it('FP-09 band: 0 always; 1-3 need level 2; 4-7 not in the MVP', () => {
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

describe('FP-14 NeuroBus messages between the lab page and the game tab', () => {
  const view = { stages: ['jump', 'drive'], released: false, out: false, level: 0, practice: 0, band: 0 };
  it('accepts neuroFly, neuroFlyAct, neuroFlyState and a pet on neuroPong', () => {
    for (const stage of FLY_STAGES) expect(parseNeuroBus({ t: 'neuroFly', stage, ts: 42 })).toEqual({ t: 'neuroFly', stage, ts: 42 });
    expect(parseNeuroBus({ t: 'neuroFlyAct', act: 'release' })).toEqual({ t: 'neuroFlyAct', act: 'release' });
    expect(parseNeuroBus({ t: 'neuroFlyState', pet: view })).toEqual({ t: 'neuroFlyState', pet: view });
    expect(parseNeuroBus({ t: 'neuroFlyState', pet: view, why: 'order' })).toEqual({ t: 'neuroFlyState', pet: view, why: 'order' });
    expect(parseNeuroBus({ t: 'neuroPong', ready: true, little: false, pet: view })).toEqual({ t: 'neuroPong', ready: true, little: false, pet: view });
    expect(parseNeuroBus({ t: 'neuroPong', ready: true, little: true })).toEqual({ t: 'neuroPong', ready: true, little: true });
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
