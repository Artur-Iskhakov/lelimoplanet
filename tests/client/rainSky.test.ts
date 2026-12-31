// 🌧️ The rain sky must not feed the bloom (white screen on Medium and High); the clear sky stays as it was.
import { describe, expect, it } from 'vitest';
import { rainSky } from '../../client/src/env';

describe('rainSky', () => {
  it('clear: the old mix and no cap (the sun disc is about 16000)', () => { const s = rainSky(0, 0.8); expect(s.mix).toBeCloseTo(0.8); expect(s.cap).toBeGreaterThan(20000); });
  it('rain: mostly painted, and the rest stays below the bloom threshold (2.2)', () => {
    for (const r of [0.7, 0.85, 1]) for (const day of [0, 0.4, 0.8]) { const s = rainSky(r, day); expect(s.cap).toBeLessThan(2.2); expect(s.mix).toBeGreaterThan(0.55); }
  });
});
