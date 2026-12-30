// 🚀 Space Map: the flight to Mars (MODEL). The rocket coasts along half an ellipse around the Sun (a Hohmann transfer): it
// leaves from where Earth really is and reaches the orbit of Mars on the other side of the Sun. It arrives there whether
// Mars is there or not, so the launch day decides everything. Simplified: flat (the 1.85° tilt of Mars's orbit is ignored),
// no gravity of Earth or Mars, no steering on the way.
import { DAY, len, longitude, position, type V3 } from './ephem';

/** Sun's gravity, km³/s² */
export const GM_SUN = 1.32712440018e11;
const TAU = Math.PI * 2;
/** angle folded to -π … π */
export const wrap = (a: number) => a - TAU * Math.round(a / TAU);

export interface Flight {
  launch: number; arrive: number; days: number;
  /** distance from the Sun at the start and at the end, km; direction at the start, radians */
  r1: number; r2: number; from: number;
  /** where the rocket ends */
  end: V3;
  /** Mars on the day of arrival */
  mars: V3;
  /** how far around the Sun Mars is ahead of (+) or behind (-) the rocket on arrival, radians */
  ahead: number;
  hit: boolean;
}
/** GAME_RULE: this close counts as "you met Mars". Real crews steer and choose slightly different paths. */
export const HIT = (12 * Math.PI) / 180;

const cache = new Map<number, Flight>();
export function plan(launch: number): Flight {
  const old = cache.get(launch); if (old) return old;
  const e = position('earth', launch), r1 = Math.hypot(e[0], e[1]), from = longitude(e);
  // the orbit of Mars is not a circle: find how far from the Sun it is in the direction where the rocket arrives
  const target = from + Math.PI;
  let t = launch + 259 * DAY;
  for (let i = 0; i < 12; i++) t += (wrap(target - longitude(position('mars', t))) / TAU) * 687 * DAY;
  const there = position('mars', t), r2 = Math.hypot(there[0], there[1]);
  const a = (r1 + r2) / 2, days = (Math.PI * Math.sqrt(a ** 3 / GM_SUN)) / 86_400, arrive = launch + days * DAY;
  const mars = position('mars', arrive), ahead = wrap(longitude(mars) - target);
  const f: Flight = { launch, arrive, days, r1, r2, from, end: [Math.cos(target) * r2, Math.sin(target) * r2, 0], mars, ahead, hit: Math.abs(ahead) <= HIT };
  if (cache.size > 2000) cache.clear();
  cache.set(launch, f);
  return f;
}
/** where the rocket is, 0 = launch … 1 = arrival (part of the TIME; it is faster near the Sun: Kepler's equation) */
export function rocketAt(f: Flight, part: number): V3 {
  const a = (f.r1 + f.r2) / 2, e = (f.r2 - f.r1) / (f.r2 + f.r1), M = Math.PI * Math.min(1, Math.max(0, part));
  let E = M;
  for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), c = Math.cos(f.from), s = Math.sin(f.from);
  return [x * c - y * s, x * s + y * c, 0];
}
/** km between the rocket and Mars on arrival */
export const missKm = (f: Flight) => len([f.mars[0] - f.end[0], f.mars[1] - f.end[1], f.mars[2]]);
/** first launch day (whole days from `ms`) that meets Mars, and the last day of that window */
export function nextWindow(ms: number, limit = 900): { first: number; last: number } | null {
  let first = -1;
  for (let d = 0; d <= limit; d++) {
    const ok = plan(ms + d * DAY).hit;
    if (ok && first < 0) first = d;
    if (!ok && first >= 0) return { first, last: d - 1 };
  }
  return first < 0 ? null : { first, last: limit };
}
/** the launch day within half a year of `ms` that meets Mars best: days after `ms` (negative = before) */
export function bestDay(ms: number): number {
  let best = 0, b = Infinity;
  for (let d = -180; d <= 180; d++) { const x = Math.abs(plan(ms + d * DAY).ahead); if (x < b) { b = x; best = d; } }
  return best;
}
