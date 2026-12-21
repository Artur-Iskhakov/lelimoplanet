// 🌋❄️ Danger-zone packs: every member stands on dry, walkable ground (BACKLOG bug from 2026-11-23:
// a member put in shallow water could never move and died without its ×3 coins).
import { describe, expect, it } from 'vitest';
import { DANGER, type DangerZone, packMemberSpot } from '../../shared/danger';
import { mulberry32 } from '../../shared/rng';
import { heightAt } from '../../shared/terrain';
import { isSpawnable } from '../../shared/world';

/** Every possible pack home in a zone (spawnable points between minR and maxR, on a 3 m grid). */
function homes(zone: DangerZone) {
  const D = DANGER[zone], out: { x: number; z: number }[] = [];
  for (let x = D.at.x - D.maxR; x <= D.at.x + D.maxR; x += 3) {
    for (let z = D.at.z - D.maxR; z <= D.at.z + D.maxR; z += 3) {
      const d = Math.hypot(x - D.at.x, z - D.at.z);
      if (d >= D.minR && d <= D.maxR && isSpawnable(x, z)) out.push({ x, z });
    }
  }
  return out;
}

describe('pack member spots', () => {
  for (const zone of Object.keys(DANGER) as DangerZone[]) {
    it(`${zone}: members never stand in water, and stay close to their home`, () => {
      const hs = homes(zone), rnd = mulberry32(7);
      expect(hs.length).toBeGreaterThan(100);
      // the test means something: some homes have water within the 2–4.5 m ring (where the old code put members blindly)
      const wet = hs.filter(h => Array.from({ length: 16 }, (_, k) => k).some(k => heightAt(h.x + Math.cos(k / 2.5) * 4.5, h.z + Math.sin(k / 2.5) * 4.5) < 0.25));
      expect(wet.length).toBeGreaterThan(0);
      for (const h of hs) {
        expect(packMemberSpot(h, true, rnd)).toEqual(h);
        for (let i = 0; i < 8; i++) {
          const p = packMemberSpot(h, false, rnd);
          expect(isSpawnable(p.x, p.z)).toBe(true);
          expect(heightAt(p.x, p.z)).toBeGreaterThan(0.25); // bots step only onto ground above 0.25
          expect(Math.hypot(p.x - h.x, p.z - h.z)).toBeLessThanOrEqual(4.5 + 1e-9);
        }
      }
    });
  }
});
