// ☠️ Siege monsters walk straight at the base. When the plaza (the safe zone, where monsters never go) lay between the
// spawn point and the base, they stopped at its edge for the whole siege. Now they walk around it.
// Pure geometry: the same step rule as tickBots (straight at the goal from aroundPlaza, collisions, no step onto the plaza).
import { describe, expect, it } from 'vitest';
import { SAFE_RADIUS } from '../../shared/config';
import { inBounds } from '../../shared/planets';
import { SIEGE_SPAWN_DIST } from '../../shared/siege';
import { heightAt } from '../../shared/terrain';
import { isSpawnable, resolveCollision } from '../../shared/world';
import { BOT_DEF, DT } from '../../server/world/common';
import { aroundPlaza, SIEGE_PLAZA_GAP } from '../../server/world/siege';
import { BotKind } from '../../shared/protocol';

const REACH = 3; // a Mite hits a building from 1.6 m + the building's radius
type Goal = (x: number, z: number, gx: number, gz: number) => { x: number; z: number };

/** Walk a Mite from (x, z) to the base: seconds it took (or -1: never there in `secs`) and how close it came to the plaza centre. */
function walk(x: number, z: number, bx: number, bz: number, goal: Goal, slide = true, secs = 90) {
  const speed = BOT_DEF[BotKind.Mite].speed;
  let minR = Math.hypot(x, z);
  for (let k = 0; k < secs / DT; k++) {
    if (Math.hypot(bx - x, bz - z) <= REACH) return { secs: k * DT, minR };
    const g = goal(x, z, bx, bz), ox = g.x - x, oz = g.z - z, ol = Math.hypot(ox, oz);
    if (ol <= 0.6) continue;
    const r = resolveCollision(x + (ox / ol) * speed * DT, z + (oz / ol) * speed * DT, 0.6);
    let nx = r.x, nz = r.z;
    if (Math.hypot(nx, nz) < SAFE_RADIUS) { if (slide) { const l = Math.hypot(nx, nz) || 1; nx *= SAFE_RADIUS / l; nz *= SAFE_RADIUS / l; } else { nx = x; nz = z; } } // before the fix: the step was cancelled
    if (heightAt(nx, nz) > 0.25 && inBounds(nx, nz)) { x = nx; z = nz; }
    minR = Math.min(minR, Math.hypot(x, z));
  }
  return { secs: -1, minR };
}

/** Every wave direction of a base 28 m from the plaza centre, at 8 places around it. */
function* cases() {
  for (let i = 0; i < 8; i++) {
    const ba = (i / 8) * Math.PI * 2 + 0.2, bx = Math.cos(ba) * 28, bz = Math.sin(ba) * 28;
    if (!isSpawnable(bx, bz)) continue;
    for (let j = 0; j < 24; j++) {
      const a = (j / 24) * Math.PI * 2, x = bx + Math.cos(a) * SIEGE_SPAWN_DIST, z = bz + Math.sin(a) * SIEGE_SPAWN_DIST;
      if (isSpawnable(x, z) && Math.hypot(x, z) > SAFE_RADIUS + 6) {
        const vx = bx - x, vz = bz - z, k = Math.min(1, Math.max(0, -(x * vx + z * vz) / (vx * vx + vz * vz)));
        yield { bx, bz, x, z, across: Math.hypot(x + vx * k, z + vz * k) < SAFE_RADIUS }; // the straight way crosses the plaza
      }
    }
  }
}
const straight: Goal = (_x, _z, gx, gz) => ({ x: gx, z: gz });

describe('siege monsters and the plaza', () => {
  it('the straight way is kept when the plaza is not in the way, and the detour stays outside it', () => {
    expect(aroundPlaza(40, 0, 60, 5)).toEqual({ x: 60, z: 5 });
    expect(aroundPlaza(30, 0, 40, 0)).toEqual({ x: 40, z: 0 }); // walking away from the plaza
    const g = aroundPlaza(-60, 1, 28, 0);
    expect(Math.hypot(g.x, g.z)).toBeCloseTo(SAFE_RADIUS + SIEGE_PLAZA_GAP, 5);
    expect(g.z).toBeGreaterThan(0); // the shorter way round
  });

  it('from every side they reach a base 28 m from the centre and never step onto the plaza', () => {
    const all = [...cases()];
    expect(all.length).toBeGreaterThan(100);
    const across = all.filter(c => c.across).length;
    expect(across).toBeGreaterThan(20);
    let blockedBefore = 0;
    const stuck: string[] = [];
    for (const c of all) {
      const was = walk(c.x, c.z, c.bx, c.bz, straight, false), now = walk(c.x, c.z, c.bx, c.bz, aroundPlaza);
      if (was.secs < 0 && c.across) blockedBefore++;
      // terrain can still stop a monster (water, rocks): only what the straight walk could do, or what the plaza blocked, must work
      if (now.secs < 0 && (was.secs >= 0 || c.across)) stuck.push(`${c.x.toFixed(0)},${c.z.toFixed(0)} -> ${c.bx.toFixed(0)},${c.bz.toFixed(0)}`);
      if (now.secs >= 0) expect(now.minR).toBeGreaterThanOrEqual(SAFE_RADIUS - 1e-6);
      if (now.secs >= 0 && was.secs >= 0) expect(now.secs).toBeLessThan(was.secs + 1); // no detour when none is needed
    }
    expect(blockedBefore).toBe(across); // the bug: these waves never arrived
    expect(stuck).toEqual([]);
  });
});
