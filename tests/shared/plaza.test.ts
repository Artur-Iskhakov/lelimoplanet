// VS-05: the rebuilt plaza props are solid, stay off the spawn circle and do not block the walks between the Institute door, the shop,
// the Toy Moon portal and the landing pod.
import { describe, expect, it } from 'vitest';
import { CAM_DEFAULT, LAB_DOOR, INTRO_CAM, LAB_POS, PLAYER, introCamYaw, PLAZA_RADIUS, SAFE_RADIUS, SHOP_POS } from '../../shared/config';
import { CHARGER, CRATES, LANDING_DEG, PLAZA_SOLIDS, POD_POS, PYLONS, SAFE_BOLLARDS, SHOP_CAM_CLOSE, SHOP_ROOF_LOW, SHOP_ROOF_R, SOLAR, camClearOfShop, landingSpot } from '../../shared/plaza';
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

describe('landing spots: the first view of a new scout is clear', () => {
  const spots = LANDING_DEG.map((_, k) => landingSpot(() => (k + 0.5) / LANDING_DEG.length));
  const near = (p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) => {
    const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
  };
  it('the shop roof, the pod and the pylons are not between the camera and the scout', () => {
    for (const s of spots) {
      const yaw = introCamYaw(s.x, s.z), cam = { x: s.x - Math.sin(yaw) * INTRO_CAM.dist, z: s.z - Math.cos(yaw) * INTRO_CAM.dist };
      expect(near(SHOP_POS, s, cam)).toBeGreaterThan(SHOP_ROOF_R + 1);
      expect(near(POD_POS, s, cam)).toBeGreaterThan(3);
      for (const p of PLAZA_SOLIDS) expect(near(p, s, cam) - p.r).toBeGreaterThan(1);
    }
  });
  it('a random number at the very end still gives a spot', () => { expect(landingSpot(() => 0.999999999)).toEqual(spots.at(-1)); });
});

describe('the chase camera stays out from under the shop roof', () => {
  const EYE = 1.65; // standing on the plaza
  const from = (deg: number, r: number) => { const a = (deg * Math.PI) / 180; return { x: SHOP_POS.x + Math.cos(a) * r, z: SHOP_POS.z + Math.sin(a) * r, away: Math.atan2(Math.cos(a), Math.sin(a)) }; };
  const camAt = (s: { x: number; z: number }, yaw: number, pitch: number, d: number) => ({ r: Math.hypot(s.x - Math.sin(yaw) * Math.cos(pitch) * d - SHOP_POS.x, s.z - Math.cos(yaw) * Math.cos(pitch) * d - SHOP_POS.z), y: EYE + Math.sin(pitch) * d });
  /** the real roof (client/src/plaza.ts awning): radius -> height of its top */
  const roofY = (r: number) => (r > 5.3 ? null : r > 3.4 ? 4.75 + ((5.3 - r) / 1.9) * 1 : 5.75 + ((3.4 - Math.max(1.2, r)) / 2.2) * 0.5);

  it('facing away next to the shop or under its roof: the camera is close behind the player, below the ceiling', () => {
    for (let deg = 0; deg < 360; deg += 15) for (const r of [2, 3, 4.5, 5.5, 6.3, 7.5]) for (const pitch of [0, 0.35, 0.7]) for (const dist of [3, 7, 12]) {
      const s = from(deg, r), d = camClearOfShop(s.x, s.z, EYE, s.away, pitch, dist);
      expect(d).toBeLessThanOrEqual(Math.max(SHOP_CAM_CLOSE, (r - SHOP_ROOF_R) / Math.cos(pitch)) + 1e-6);
      expect(camAt(s, s.away, pitch, d).y).toBeLessThan(SHOP_ROOF_LOW);
    }
  });
  it('the roof is never between the camera and the player', () => {
    for (let off = 0; off < 360; off += 10) for (const r of [2, 4, 5.5, 6.5, 8, 11]) for (let pitch = -0.3; pitch <= 1.25; pitch += 0.05) for (const dist of [3, 7, 12, 16]) {
      const s = from(90, r), yaw = s.away + (off * Math.PI) / 180, d = camClearOfShop(s.x, s.z, EYE, yaw, pitch, dist);
      expect(d).toBeGreaterThan(1); expect(d).toBeLessThanOrEqual(dist);
      let under = true, crossed = false;
      for (let k = 0; k <= d; k += 0.05) { const c = camAt(s, yaw, pitch, k), y = roofY(c.r); if (y === null) { under = c.y < 4.75; continue; } if (under !== c.y < y) crossed = true; }
      expect(crossed, JSON.stringify({ off, r, pitch, dist, d })).toBe(false);
    }
  });
  it('turning slowly next to the shop never makes the camera jump', () => {
    for (const r of [2, 3.5, 5, 5.9, 6.3, 8]) {
      const s = from(90, r); let last = camClearOfShop(s.x, s.z, EYE, 0, CAM_DEFAULT.pitch, CAM_DEFAULT.dist);
      for (let deg = 1; deg <= 360; deg++) { const d = camClearOfShop(s.x, s.z, EYE, (deg * Math.PI) / 180, CAM_DEFAULT.pitch, CAM_DEFAULT.dist); expect(Math.abs(d - last), `r ${r} deg ${deg}`).toBeLessThan(0.6); last = d; }
    }
  });
  it('changes nothing when the shop is in front, far away, or the player flies above the roof', () => {
    expect(camClearOfShop(SHOP_POS.x, SHOP_POS.z + 9, EYE, Math.PI, 0.35, 7)).toBe(7);
    expect(camClearOfShop(SHOP_POS.x + 2, SHOP_POS.z, EYE, -Math.PI / 2, 0.35, 7)).toBe(7); // at the counter, facing it
    expect(camClearOfShop(SHOP_POS.x + 40, SHOP_POS.z, EYE, Math.PI / 2, 0.35, 7)).toBe(7);
    expect(camClearOfShop(SHOP_POS.x + 1, SHOP_POS.z, 9, 0, 0.35, 7)).toBe(7);
  });
});
