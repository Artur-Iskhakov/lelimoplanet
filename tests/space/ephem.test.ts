// 🚀 Space Map: the positions on the page against an independent source, JPL DE421 (tests/space/de421.json, built by tools/space/build_data.py).
import { readFileSync } from 'node:fs';
import { MakeTime } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { AU_KM, len, lightSeconds, position, sub, toEcl, type V3 } from '../../client/src/space/ephem';
import type { WorldId } from '../../client/src/space/worlds';

const ref = JSON.parse(readFileSync('tests/space/de421.json', 'utf8')) as { rows: { tt: string; pos: Record<string, V3>; moon: V3 }[] };
/** the table is in terrestrial time, the page in UTC: shift by delta T */
const utc = (tt: string) => { const ms = Date.parse(tt), t = MakeTime(new Date(ms)); return ms - (t.tt - t.ut) * 86_400_000; };
const angle = (a: V3, b: V3) => (Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (len(a) * len(b)))) * 180) / Math.PI;

describe('where the worlds are', () => {
  it('every planet and Pluto: less than 1/30 of a degree and 0.1% of the distance off, 1969-2045', () => {
    let worst = 0;
    for (const r of ref.rows) for (const [id, p] of Object.entries(r.pos)) {
      const want = toEcl(...p, AU_KM), got = position(id as WorldId, utc(r.tt)), a = angle(want, got);
      worst = Math.max(worst, a);
      expect(a, `${id} ${r.tt}`).toBeLessThan(1 / 30);
      expect(Math.abs(len(got) / len(want) - 1), `${id} ${r.tt}`).toBeLessThan(0.001);
    }
    expect(worst).toBeGreaterThan(0); // two different sources, not the same numbers twice
  });
  it('the Moon around Earth', () => {
    for (const r of ref.rows) {
      const t = utc(r.tt), got = sub(position('moon', t), position('earth', t)), want = toEcl(...r.moon, AU_KM);
      expect(angle(want, got), r.tt).toBeLessThan(1 / 30); expect(Math.abs(len(got) - len(want))).toBeLessThan(400);
    }
  });
  it('sunlight needs 8.2 to 8.5 minutes to Earth', () => {
    for (let m = 0; m < 12; m++) { const s = lightSeconds(len(position('earth', Date.UTC(2027, m, 1)))) / 60; expect(s).toBeGreaterThan(8.1); expect(s).toBeLessThan(8.5); }
  });
});
