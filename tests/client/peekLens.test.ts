// 👁 The timing of the peek lens (docs/specs/glowside.md, slice 3a, criteria 5 and 6), without a browser.
import { describe, expect, it } from 'vitest';
import { LENS_REST, LENS_STAY, PeekLens } from '../../client/src/peekLens';

const DT = 1 / 60;
/** plays `secs` seconds from `from`; `at` = what the fingers do at a moment; returns the times when the circle began to open or to shut */
function play(l: PeekLens, from: number, secs: number, act: (now: number) => void = () => {}, allowed = true) {
  const turns: number[] = []; let now = from, was = l.open;
  for (let i = 0; i < secs / DT; i++) { now = from + i * DT; act(now); l.step(DT, now, allowed); if (l.open !== was) { was = l.open; turns.push(now); } }
  return turns;
}

describe('the peek lens', () => {
  it('is open while the key is down and shuts in 0.3 s', () => {
    const l = new PeekLens(); l.press(10); play(l, 10, 0.35); expect(l.a).toBe(1);
    play(l, 10.35, 8); expect(l.a).toBe(1); // as long as I hold it
    l.release(18.35); play(l, 18.35, 0.35); expect(l.a).toBe(0);
  });
  it('a short press keeps it for 5 s, a second one shuts it', () => {
    const l = new PeekLens(); l.press(10); l.release(10.1); play(l, 10.1, LENS_STAY - 0.2); expect(l.a).toBe(1);
    play(l, 10.1 + LENS_STAY, 0.4); expect(l.a).toBe(0);
    l.press(20); l.release(20.1); play(l, 20.1, 1); expect(l.a).toBe(1);
    l.press(21.1); l.release(21.2); play(l, 21.2, 0.4); expect(l.a).toBe(0);
  });
  it('ten fast presses leave it shut, and never make more than three light changes in a second', () => {
    for (const gap of [0.06, 0.11, 0.2, 0.35, 0.5]) {
      const l = new PeekLens(); let n = 0, down = false;
      const turns = play(l, 10, 14, now => { while (n < 20 && now >= 10 + n * gap) { down = !down; if (down) l.press(now); else l.release(now); n++; } });
      expect(l.a, `gap ${gap}`).toBe(0); expect(n).toBe(20);
      for (const t of turns) expect(turns.filter(x => x >= t && x < t + 1).length, `gap ${gap}`).toBeLessThanOrEqual(3);
    }
    expect(LENS_REST).toBeGreaterThanOrEqual(1);
  });
  it('the flip and a place where it is not allowed shut it, and it does not come back by itself', () => {
    const l = new PeekLens(); l.press(10); play(l, 10, 1); l.cut(); expect(l.a).toBe(0);
    expect(play(l, 11, 2)).toEqual([]); l.release(13); play(l, 13, 1); expect(l.a).toBe(0); // the key that was down during the flip
    l.press(20); play(l, 20, 1); play(l, 21, 1, undefined, false); expect(l.a).toBe(0); play(l, 22, 2); expect(l.a).toBe(0);
  });
});
