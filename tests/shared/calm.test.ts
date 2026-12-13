// VS-00c: flash rate limiter, Calm lights rule and the limiter curve ceiling (U16, U17).
import { describe, expect, it } from 'vitest';
import { CALM_HEAT_CAP, FlashLimiter, MAX_FLASHES_PER_SEC, PEAK_CEILING, calmOn, generalFlashLimiter, limiterCurve, redFlashLimiter } from '../../shared/calm';

/** Feed a flash request every `stepMs` for `totalMs` and return the times that were allowed. */
function run(l: FlashLimiter, stepMs: number, totalMs: number) {
  const ok: number[] = [];
  for (let t = 0; t < totalMs; t += stepMs) if (l.try(t)) ok.push(t);
  return ok;
}
const maxIn1s = (ts: number[]) => Math.max(0, ...ts.map(t => ts.filter(u => u >= t && u < t + 1000).length));

describe('flash limiter', () => {
  it('general cap: never more than 3 in any 1 s window, even when asked every frame', () => {
    const ok = run(generalFlashLimiter(), 1000 / 60, 10_000);
    expect(maxIn1s(ok)).toBeLessThanOrEqual(MAX_FLASHES_PER_SEC);
    expect(ok.length).toBeGreaterThan(20); // still flashes, just slower
  });
  it('red hit flash: at most 1 per 500 ms (5 hits in 2 s)', () => {
    const l = redFlashLimiter();
    const ok = [0, 400, 800, 1200, 1600].filter(t => l.try(t));
    expect(ok).toEqual([0, 800, 1600]);
    for (let i = 1; i < ok.length; i++) expect(ok[i] - ok[i - 1]).toBeGreaterThanOrEqual(500);
  });
  it('allows the first flash and one exactly at the gap', () => {
    const l = new FlashLimiter(500);
    expect(l.try(0)).toBe(true); expect(l.try(499)).toBe(false); expect(l.try(500)).toBe(true);
    l.reset(); expect(l.try(501)).toBe(true);
  });
});

describe('Calm lights rule', () => {
  it('reduced motion always wins', () => { expect(calmOn('0', true)).toBe(true); expect(calmOn(null, true)).toBe(true); });
  it('stored choice beats the default', () => { expect(calmOn('1', false)).toBe(true); expect(calmOn('0', false, true)).toBe(false); });
  it('default off, on in the little path', () => { expect(calmOn(null, false)).toBe(false); expect(calmOn(null, false, true)).toBe(true); });
  it('spike heat cap is below white-hot', () => { expect(CALM_HEAT_CAP).toBeLessThan(0.6); });
});

describe('master limiter curve (-12 dBFS)', () => {
  const c = limiterCurve();
  it('never exceeds -12 dBFS', () => {
    const peak = Math.max(...Array.from(c, Math.abs));
    expect(20 * Math.log10(peak)).toBeLessThanOrEqual(-12);
    expect(peak).toBeLessThanOrEqual(PEAK_CEILING);
  });
  it('passes small signals at about unity (within 1 dB)', () => {
    const n = c.length, at = (x: number) => c[Math.round(((x + 1) / 2) * (n - 1))];
    const gainDb = 20 * Math.log10(at(0.02) / 0.02);
    expect(Math.abs(gainDb)).toBeLessThanOrEqual(1);
  });
  it('is monotonic and passes silence', () => {
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1]);
    expect(Math.abs(c[(c.length - 1) / 2 | 0])).toBeLessThan(0.01);
  });
});
