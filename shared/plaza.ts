// 🏙️ Plaza layout (VS-05): where the beacon pylons, landing pod, crates, charger, solar array and safe-zone bollards stand.
// One source for the client (what is drawn) and shared/world.ts (what is solid), so the two never drift apart.
import { PLAZA_RADIUS, SAFE_RADIUS, SHOP_POS, labWorld } from './config';
import { TOY_PORTAL } from './toymoon';

export const POD_POS = { x: 11, z: 9 };

/** Beacon pylons: 8 on the plaza rim, minus the ones that would stand in the shop, the pod, the Toy Moon portal or squeeze between a wing of the Institute and the rim. */
const WINGS = [labWorld(-6.6, 0), labWorld(6.6, 0)];
export const PYLONS: { x: number; z: number }[] = [];
for (let k = 0; k < 8; k++) {
  const a = (k / 8) * Math.PI * 2 + 0.2;
  const x = Math.cos(a) * (PLAZA_RADIUS - 1.6), z = Math.sin(a) * (PLAZA_RADIUS - 1.6);
  if (Math.hypot(x - SHOP_POS.x, z - SHOP_POS.z) < 6 || Math.hypot(x - POD_POS.x, z - POD_POS.z) < 3 || Math.hypot(x - TOY_PORTAL.x, z - TOY_PORTAL.z) < 3 || WINGS.some(w => Math.hypot(x - w.x, z - w.z) < 4.5)) continue;
  PYLONS.push({ x, z });
}

/** Safe-zone edge: low glowing bollards on the SAFE_RADIUS circle (no PvP inside, bots do not follow you in). */
export const SAFE_BOLLARD_N = 16;
export const SAFE_BOLLARDS: { x: number; z: number }[] = [];
for (let k = 0; k < SAFE_BOLLARD_N; k++) {
  const a = (k / SAFE_BOLLARD_N) * Math.PI * 2 + 0.1;
  SAFE_BOLLARDS.push({ x: Math.cos(a) * SAFE_RADIUS, z: Math.sin(a) * SAFE_RADIUS });
}

/** Clean-detail props, all on the rim away from the paths between the Institute, the shop, the portal, the pod and the spawn circle. */
export const CRATES = [{ x: -4.2, z: -12.6, rot: 0.25, s: 1 }, { x: -5.5, z: -12.0, rot: -0.2, s: 0.8 }];
export const CHARGER = { x: -6.3, z: -6.4, rot: 0.8 };
export const SOLAR = [{ x: -9.4, z: -10.2, rot: 0.9 }, { x: -6.8, z: -12.0, rot: 0.9 }]; // panel facing the sun side, post at the centre

/** Where a scout lands: spots (degrees on the 7 m landing circle) whose first camera view is clear. From the rest of the circle the
 *  shop's awning, the landing pod or a pylon stands between the camera and the scout (tests/shared/plaza.test.ts checks these). */
export const LANDING_DEG = [305, 309, 313, 317, 321];
export function landingSpot(rnd: () => number) {
  const a = (LANDING_DEG[Math.min(LANDING_DEG.length - 1, Math.floor(rnd() * LANDING_DEG.length))] * Math.PI) / 180;
  return { x: Math.cos(a) * 7, z: Math.sin(a) * 7 + 3 };
}

/** The awning of the Levi Shop is a wide roof with a dark ceiling: a chase camera that ends under it (or behind it) sees only black.
 *  Returns how far behind the player the camera may be. Under the roof itself (at the counter) nothing changes. */
export const SHOP_ROOF_R = 6;
export function camClearOfShop(x: number, z: number, yaw: number, dist: number, flat = 1) {
  const ox = x - SHOP_POS.x, oz = z - SHOP_POS.z, c = ox * ox + oz * oz - SHOP_ROOF_R * SHOP_ROOF_R;
  if (c <= 0) return dist; // the player is under the roof
  const b = -(ox * Math.sin(yaw) + oz * Math.cos(yaw)), d = b * b - c; // the ray goes backwards from the player
  if (b >= 0 || d <= 0) return dist;
  return Math.min(dist, Math.max(2.2, (-b - Math.sqrt(d)) / Math.max(0.2, flat)));
}

/** Solid circles of the plaza props (pod and shop keep their old ones in world.ts). */
export const PLAZA_SOLIDS: { x: number; z: number; r: number }[] = [
  ...PYLONS.map(p => ({ x: p.x, z: p.z, r: 0.3 })),
  ...SAFE_BOLLARDS.map(p => ({ x: p.x, z: p.z, r: 0.22 })),
  ...CRATES.map(c => ({ x: c.x, z: c.z, r: 0.55 * c.s })),
  { x: CHARGER.x, z: CHARGER.z, r: 0.35 },
  ...SOLAR.map(s => ({ x: s.x, z: s.z, r: 0.5 })),
];
