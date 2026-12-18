// Void Raiders walk straight at a base; solid plaza props (VS-05 post rows) used to trap them in a notch, so a base on
// the far side of the plaza was never reached (seen as a flaky raids.test.ts: both raiders parked at x -5.1, z -12.85).
// Pure geometry: the same step rule as tickNpcs (straight at the goal, npcStep for collision), no server, no clock.
import { describe, expect, it } from 'vitest';
import { inBounds } from '../../shared/planets';
import { heightAt } from '../../shared/terrain';
import { camps } from '../../shared/world';
import { DT } from '../../server/world/common';
import { npcStep, type NpcMove } from '../../server/world/npcpath';

/** Ticks to come within 3.5 m of the goal (the raid's hit range), or -1 if it never does within `max` ticks. */
function walk(x: number, z: number, gx: number, gz: number, max: number, speed = 7) {
  const n: NpcMove = { x, z, vx: 0, vz: 0 };
  for (let k = 0; k < max; k++) {
    const ox = gx - n.x, oz = gz - n.z, ol = Math.hypot(ox, oz);
    if (ol <= 3.5) return k;
    const r = npcStep(n, gx, gz, speed);
    if (heightAt(r.x, r.z) > 0.2 && inBounds(r.x, r.z)) { n.x = r.x; n.z = r.z; }
  }
  return -1;
}

describe('NPC paths around solid props', () => {
  const RAID_TICKS = Math.round(150 / DT); // a raid lasts 150 s of game time

  it('the failing raid: wedged where both raiders parked (x -5.1, z -12.85), they still reach the base at (30, 40)', () => {
    expect(walk(-5.1, -12.85, 30, 40, RAID_TICKS)).toBeGreaterThan(0);
  });

  it('raiders from every camp reach bases all around the plaza (the old raid target and 7 more)', () => {
    const bases = [[30, 40], [40, 0], [0, 40], [-40, 10], [-30, 40], [10, -40], [35, -35], [-35, -30]];
    const stuck: string[] = [];
    for (const [c, camp] of camps.entries()) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, r = 4 + (i % 4) * 4.5; // the coin-gathering ring: 4..18 m from the camp
      const x = camp.x + Math.cos(a) * r, z = camp.z + Math.sin(a) * r;
      if (heightAt(x, z) <= 0.2) continue;
      for (const [gx, gz] of bases) {
        if (heightAt(gx, gz) <= 0.2) continue;
        if (walk(x, z, gx, gz, RAID_TICKS) < 0) stuck.push(`camp ${c} from ${x.toFixed(1)},${z.toFixed(1)} to ${gx},${gz}`);
      }
    }
    expect(stuck).toEqual([]);
  });
});
