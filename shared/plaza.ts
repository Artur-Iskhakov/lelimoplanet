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

/** The awning of the Levi Shop is a wide roof with a dark ceiling: a chase camera under it sees black, and a camera above it sees only the roof.
 *  Returns how far behind the player the camera may be. `eye` = height of the point the camera orbits, above the plaza floor.
 *  Three cases: the view line would go through the roof -> stop below it; the camera would end under the roof -> stay close behind the player;
 *  the camera comes out on the other side of the rim with a free view -> nothing changes. The cases blend, so turning does not make the view jump. */
export const SHOP_ROOF_R = 6;
/** Height of the lowest edge of the roof, and the height a view line must have at the rim to pass over it. */
export const SHOP_ROOF_LOW = 4.3, SHOP_ROOF_TOP = 5.4;
/** The camera distance under the roof: close enough that the ceiling stays above the picture. */
export const SHOP_CAM_CLOSE = 2.8;
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function camClearOfShop(x: number, z: number, eye: number, yaw: number, pitch: number, dist: number) {
  if (eye >= SHOP_ROOF_LOW) return dist; // flying above the roof
  const cos = Math.max(0.2, Math.cos(pitch)), sin = Math.sin(pitch);
  const ox = x - SHOP_POS.x, oz = z - SHOP_POS.z;
  const p = ox * Math.sin(yaw) + oz * Math.cos(yaw); // how far behind the player the middle of the shop is
  const side2 = ox * ox + oz * oz - p * p, d = SHOP_ROOF_R * SHOP_ROOF_R - side2;
  if (d <= 0) return dist;
  const near = Math.max(0, p - Math.sqrt(d)), far = p + Math.sqrt(d); // the part of the ground line behind the player that has roof above it
  if (far <= 0 || dist * cos <= near) return dist;
  let free = dist;
  if (sin > 0) {
    const low = (SHOP_ROOF_LOW - eye) / sin; // where the view line reaches the roof's height
    if (near / cos >= (SHOP_ROOF_TOP - eye) / sin) return dist; // already above the roof at the rim
    const hit = Math.max(near / cos, low);
    if (hit < Math.min(dist, far / cos)) free = Math.max(1.2, hit - 0.3);
  }
  const close = Math.min(free, Math.max(SHOP_CAM_CLOSE, near / cos));
  const side = Math.sqrt(Math.max(0, side2)); // how far from the middle of the shop the view line passes
  const past = Math.max(ease(1.3, 2.8, side), 1 - ease(0, 1.5, p)); // 0 = the counter stands between the camera and the player
  return close + (free - close) * past * Math.max(ease(far - 1.5, far + 1, dist * cos), ease(4.4, SHOP_ROOF_R, side));
}

/** Solid circles of the plaza props (pod and shop keep their old ones in world.ts). */
export const PLAZA_SOLIDS: { x: number; z: number; r: number }[] = [
  ...PYLONS.map(p => ({ x: p.x, z: p.z, r: 0.3 })),
  ...SAFE_BOLLARDS.map(p => ({ x: p.x, z: p.z, r: 0.22 })),
  ...CRATES.map(c => ({ x: c.x, z: c.z, r: 0.55 * c.s })),
  { x: CHARGER.x, z: CHARGER.z, r: 0.35 },
  ...SOLAR.map(s => ({ x: s.x, z: s.z, r: 0.5 })),
];
