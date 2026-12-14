// VS-04 sky maths (S13, registry `sky-ringed-planet-fixed`): the home world is a tidally locked moon of a ringed giant,
// so the giant hangs at one fixed spot in the sky. Its lit fraction follows the time of day because the sun walks round it.
// FICTION justified by a stated physical setup; the ring tilt is fixed (a simplification, the real tilt rocks).
import { sunElevation } from './config';

export type V3 = [number, number, number];

const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The giant's fixed place in the sky (world units, relative to the camera; upper left of the plaza view). */
export const GIANT_POS: V3 = [-620, 330, -980];
export const GIANT_RADIUS = 110;
/** Ring plane seen 20 degrees open (like Iapetus sees Saturn's rings), fixed; roll = how the ellipse leans on screen. */
export const RING_TILT_DEG = 20;
export const RING_ROLL_DEG = -14;

/** Unit vector from the viewer to the giant. */
export const giantDir = (): V3 => norm(GIANT_POS);

/** Horizontal unit vector towards the giant's azimuth, and the one 90 degrees to it (sunrise side, away from the giant). */
const G: V3 = (() => { const g = giantDir(); return norm([g[0], 0, g[2]]); })();
const P: V3 = (() => { const p = norm([-G[2], 0, G[0]]); return p[0] < 0 ? ([-p[0], 0, -p[2]] as V3) : p; })();

/**
 * Sun direction (unit, towards the sun) for a day phase 0..1 (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight).
 * Noon: the sun is almost overhead and its azimuth is the giant's (well within +-30 degrees), far above the giant's top edge.
 * Sunrise and sunset happen on the sides away from the giant; at midnight the sun is below the ground on the far side.
 */
export function sunDirection(phase: number): V3 {
  const a = phase * Math.PI * 2, e = sunElevation(phase);
  const towardGiant = 0.4 * e - 0.2; // noon +0.2, sunrise/sunset -0.2, midnight -0.6
  return norm([
    Math.cos(a) * 0.85 * P[0] + towardGiant * G[0],
    e,
    Math.cos(a) * 0.85 * P[2] + towardGiant * G[2],
  ]);
}

/**
 * Lit fraction of the giant's disc seen from the moon, 0..1. The giant's phase angle is the angle at the giant between the sun
 * and us: lit = (1 + cos(alpha)) / 2 = (1 - sun . giantDir) / 2. Crescent near noon, gibbous at sunrise/sunset, nearly full at night.
 */
export function giantLitFraction(phase: number): number {
  return (1 - dot(sunDirection(phase), giantDir())) / 2;
}

/** Day phase name used by the tests and the credits ("crescent" below 0.4, "nearly full" from 0.75). */
export function giantPhaseName(lit: number): 'crescent' | 'gibbous' | 'nearly full' {
  return lit < 0.4 ? 'crescent' : lit < 0.75 ? 'gibbous' : 'nearly full';
}

/** Ring plane normal: the plane is seen 20 degrees open from the moon (line of sight to the giant makes 20 degrees with the plane). */
export function ringNormal(): V3 {
  const d = norm([-GIANT_POS[0], -GIANT_POS[1], -GIANT_POS[2]]); // giant -> us
  let up = cross(cross(d, [0, 1, 0]), d); // world up made perpendicular to d
  up = norm(up);
  const side = cross(d, up);
  const r = (RING_ROLL_DEG * Math.PI) / 180;
  const u: V3 = [up[0] * Math.cos(r) + side[0] * Math.sin(r), up[1] * Math.cos(r) + side[1] * Math.sin(r), up[2] * Math.cos(r) + side[2] * Math.sin(r)];
  const t = (RING_TILT_DEG * Math.PI) / 180;
  return norm([d[0] * Math.sin(t) + u[0] * Math.cos(t), d[1] * Math.sin(t) + u[1] * Math.cos(t), d[2] * Math.sin(t) + u[2] * Math.cos(t)]);
}

/** Angle in degrees between the line of sight and the ring plane (must be RING_TILT_DEG). */
export function ringOpenDeg(): number {
  const d = norm([-GIANT_POS[0], -GIANT_POS[1], -GIANT_POS[2]]);
  return 90 - (Math.acos(Math.abs(dot(d, ringNormal()))) * 180) / Math.PI;
}
