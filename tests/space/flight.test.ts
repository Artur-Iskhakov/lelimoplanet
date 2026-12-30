// 🚀 Space Map: the flight to Mars against the textbook numbers and against real launches.
import { describe, expect, it } from 'vitest';
import { DAY, len, position } from '../../client/src/space/ephem';
import { HIT, bestDay, nextWindow, plan, rocketAt } from '../../client/src/space/flight';
import { LAUNCHES } from '../../client/src/space/text';
import { MAX_DAY } from '../../client/src/space/game';

const T0 = Date.UTC(2026, 11, 30);
describe('the flight to Mars', () => {
  it('takes about as long as the NASA JPL lesson says (259 days on average)', () => {
    const d = Array.from({ length: 60 }, (_, i) => plan(T0 + i * 13 * DAY).days);
    expect(Math.min(...d)).toBeGreaterThan(230); expect(Math.max(...d)).toBeLessThan(290);
    expect(d.reduce((a, b) => a + b) / d.length).toBeCloseTo(259, -1);
  });
  it('starts at Earth, ends on the orbit of Mars, and never jumps', () => {
    const f = plan(T0), e = position('earth', T0), a = rocketAt(f, 0), b = rocketAt(f, 1);
    expect(Math.hypot(a[0] - e[0], a[1] - e[1])).toBeLessThan(1000);
    expect(Math.hypot(b[0] - f.end[0], b[1] - f.end[1])).toBeLessThan(1000);
    for (let i = 0; i < 100; i++) { const p = rocketAt(f, i / 100), q = rocketAt(f, (i + 1) / 100); expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(1.2e7); expect(len(q)).toBeGreaterThan(len(p)); }
  });
  it('a hit really is close to Mars: at most 12 degrees, about 50 million km', () => {
    for (let d = 0; d < 800; d += 5) { const f = plan(T0 + d * DAY), m = Math.hypot(f.mars[0] - f.end[0], f.mars[1] - f.end[1]); expect(f.hit).toBe(Math.abs(f.ahead) <= HIT); if (f.hit) expect(m).toBeLessThan(6e7); else expect(m).toBeGreaterThan(3.8e7); }
  });
  it('11 real launches lie within 45 days of the best day of the model', () => {
    for (const l of LAUNCHES) expect(Math.abs(bestDay(Date.parse(l.day))), l.name).toBeLessThanOrEqual(45);
  });
  it('from any day the slider reaches a good launch day, and it is not open all the time', () => {
    for (let i = 0; i < 24; i++) {
      const t = T0 + i * 60 * DAY, w = nextWindow(t); expect(w, String(i)).not.toBeNull(); expect(w!.first).toBeLessThan(MAX_DAY - 7);
      let open = 0; for (let d = 0; d <= MAX_DAY; d += 10) if (plan(t + d * DAY).hit) open++;
      expect(open / (MAX_DAY / 10)).toBeLessThan(0.3);
    }
    const w = nextWindow(T0)!; expect(new Date(T0 + w.first * DAY).toISOString().slice(0, 7)).toBe('2028-11');
  });
});
