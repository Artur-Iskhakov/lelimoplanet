// 🚀 Space Map: where everything really is. Positions come from Astronomy Engine (MIT; VSOP87 and friends, about 1 arcminute),
// checked against JPL DE421 in tests/space/ephem.test.ts. Everything here is km in the ecliptic frame of J2000:
// x towards the March equinox, z up (north). JS numbers are Float64, so nothing is lost at 6 billion km.
import { Body, GeoMoon, HelioVector, JupiterMoons, MakeTime, RotationAxis, type AstroTime } from 'astronomy-engine';
import type { WorldId } from './worlds';

export const AU_KM = 149_597_870.7;
export const C_KM_S = 299_792.458;
export const DAY = 86_400_000;
export type V3 = [number, number, number];
const EPS = (23.4392911 * Math.PI) / 180, CE = Math.cos(EPS), SE = Math.sin(EPS);
/** equator J2000 → ecliptic J2000 */
export const toEcl = (x: number, y: number, z: number, k = 1): V3 => [x * k, (y * CE + z * SE) * k, (z * CE - y * SE) * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

const BODY: Record<Exclude<WorldId, 'moon'>, Body> = {
  sun: Body.Sun, mercury: Body.Mercury, venus: Body.Venus, earth: Body.Earth, mars: Body.Mars, jupiter: Body.Jupiter,
  saturn: Body.Saturn, uranus: Body.Uranus, neptune: Body.Neptune, pluto: Body.Pluto,
};
const time = (ms: number): AstroTime => MakeTime(new Date(ms));

/** centre of a world seen from the centre of the Sun, km */
export function position(id: WorldId, ms: number): V3 {
  if (id === 'sun') return [0, 0, 0];
  const t = time(ms);
  if (id === 'moon') { const e = HelioVector(Body.Earth, t), m = GeoMoon(t); return toEcl(e.x + m.x, e.y + m.y, e.z + m.z, AU_KM); }
  const v = HelioVector(BODY[id], t);
  return toEcl(v.x, v.y, v.z, AU_KM);
}
/** Io, Europa, Ganymede, Callisto seen from the centre of Jupiter, km */
export function galilean(ms: number): V3[] {
  const j = JupiterMoons(time(ms));
  return [j.io, j.europa, j.ganymede, j.callisto].map(s => toEcl(s.x, s.y, s.z, AU_KM));
}
/** north pole direction (unit vector) and the turn of the prime meridian, degrees */
export function axis(id: WorldId, ms: number): { north: V3; spin: number } {
  const a = RotationAxis(id === 'moon' ? Body.Moon : BODY[id], time(ms));
  return { north: toEcl(a.north.x, a.north.y, a.north.z), spin: ((a.spin % 360) + 360) % 360 };
}
/** seconds sunlight needs to get there */
export const lightSeconds = (km: number) => km / C_KM_S;
/** direction around the Sun, radians */
export const longitude = (p: V3) => Math.atan2(p[1], p[0]);
