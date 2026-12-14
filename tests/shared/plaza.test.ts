// VS-05: the rebuilt plaza props are solid, stay off the spawn circle and do not block the walks between the Institute door, the shop,
// the Toy Moon portal and the landing pod.
import { describe, expect, it } from 'vitest';
import { LAB_DOOR, INTRO_CAM, LAB_POS, PLAYER, introCamYaw, PLAZA_RADIUS, SAFE_RADIUS, SHOP_POS } from '../../shared/config';
import { CHARGER, CRATES, PLAZA_SOLIDS, POD_POS, PYLONS, SAFE_BOLLARDS, SOLAR } from '../../shared/plaza';
import { TOY_PORTAL } from '../../shared/toymoon';
import { resolveCollision } from '../../shared/world';

const R = PLAYER.radius;

/** walks from `from` in a straight line towards `to` in 0.15 m steps with collision, like the client; returns the closest approach */
function walk(from: { x: number; z: number }, to: { x: number; z: number }) {
  let x = from.x, z = from.z, best = Math.hypot(to.x - x, to.z - z);
  for (let i = 0; i < 600; i++) {
    const dx = to.x - x, dz = to.z - z, d = Math.hypot(dx, dz);
    if (d < 0.2) break;
    const p = resolveCollision(x + (dx / d) * 0.15, z + (dz / d) * 0.15, R); x = p.x; z = p.z;
    best = Math.min(best, Math.hypot(to.x - x, to.z - z));
  }
  return best;
}

describe('plaza layout (VS-05)', () => {
  it('pylons skip the shop, the pod and the portal; bollards sit on the safe-zone circle', () => {
    expect(PYLONS.length).toBeGreaterThanOrEqual(5);
    for (const p of PYLONS) {
      expect(Math.hypot(p.x - SHOP_POS.x, p.z - SHOP_POS.z)).toBeGreaterThanOrEqual(6);
      expect(Math.hypot(p.x - POD_POS.x, p.z - POD_POS.z)).toBeGreaterThanOrEqual(3);
      expect(Math.hypot(p.x - TOY_PORTAL.x, p.z - TOY_PORTAL.z)).toBeGreaterThanOrEqual(3);
      expect(Math.hypot(p.x, p.z)).toBeLessThan(PLAZA_RADIUS);
    }
    for (const b of SAFE_BOLLARDS) expect(Math.hypot(b.x, b.z)).toBeCloseTo(SAFE_RADIUS, 6);
  });
  it('every prop is solid: a player cannot stand on its centre', () => {
    for (const s of PLAZA_SOLIDS) {
      const p = resolveCollision(s.x + 0.01, s.z + 0.01, R);
      expect(Math.hypot(p.x - s.x, p.z - s.z), `solid at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`).toBeGreaterThanOrEqual(s.r + R - 0.05);
    }
    expect(PLAZA_SOLIDS.length).toBe(PYLONS.length + SAFE_BOLLARDS.length + CRATES.length + 1 + SOLAR.length);
    expect(CHARGER.x).toBeLessThan(0);
  });
  it('props stay off the spawn circle (radius 7 round (0, 3)) and off the paths', () => {
    for (const s of PLAZA_SOLIDS) {
      const d = Math.hypot(s.x, s.z - 3);
      expect(d - s.r - R, `prop at ${s.x.toFixed(1)}, ${s.z.toFixed(1)} is on the spawn circle`).toBeGreaterThan(7 + 0.5);
    }
  });
  it('the walks between the door, the shop, the portal, the pod and the spawn circle stay open', () => {
    const shopFront = { x: SHOP_POS.x, z: SHOP_POS.z + 4.2 }, portal = { x: TOY_PORTAL.x - 1.2, z: TOY_PORTAL.z + 1.2 }, pod = { x: POD_POS.x - 2.4, z: POD_POS.z - 2.4 };
    const door = { x: LAB_DOOR.x, z: LAB_DOOR.z };
    const pairs: [string, { x: number; z: number }, { x: number; z: number }, number][] = [
      ['door to shop', door, shopFront, 1.0], ['door to pod', door, pod, 1.0], ['shop to portal', shopFront, portal, 1.5], ['pod to shop', pod, shopFront, 1.0],
      ['centre to portal', { x: 0, z: 0 }, portal, 1.5], ['centre to door', { x: 0, z: 0 }, door, 1.0], ['centre to pod', { x: 0, z: 0 }, pod, 1.0],
    ];
    for (const [name, a, b, tol] of pairs) expect(walk(a, b), name).toBeLessThan(tol);
    // from every spawn point the door is reachable
    for (let deg = 0; deg < 360; deg += 20) {
      const a = (deg * Math.PI) / 180, from = { x: Math.cos(a) * 7, z: Math.sin(a) * 7 + 3 };
      const start = resolveCollision(from.x, from.z, R);
      expect(walk(start, door), `spawn ${deg} to the door`).toBeLessThan(1.5);
    }
  });
});

describe('intro camera (5A)', () => {
  it('a new player looks at the Institute star, from every point of the spawn circle', () => {
    for (let deg = 0; deg < 360; deg += 10) {
      const a = (deg * Math.PI) / 180, x = Math.cos(a) * 7, z = Math.sin(a) * 7 + 3, yaw = introCamYaw(x, z);
      // the forward vector of the game camera is (sin yaw, cos yaw); it must point within 0.75 rad of LAB_POS (the offset is INTRO_CAM.yawOffset)
      const dx = LAB_POS.x - x, dz = LAB_POS.z - z, d = Math.hypot(dx, dz);
      expect((Math.sin(yaw) * dx + Math.cos(yaw) * dz) / d).toBeGreaterThan(Math.cos(0.75));
      expect(Math.sin(yaw) * dx + Math.cos(yaw) * dz).toBeCloseTo(d * Math.cos(INTRO_CAM.yawOffset), 6);
    }
  });
});
