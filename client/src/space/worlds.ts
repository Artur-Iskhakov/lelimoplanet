// 🚀 Space Map: the eleven worlds and their numbers. Source: NASA Planetary Fact Sheet (metric), NSSDC; Sun Fact Sheet.
// Day = noon to noon (solar day). Temperature = average. Claim: space-facts in science/claims.json.
export const WORLDS = ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const;
export type WorldId = (typeof WORLDS)[number];
export interface World {
  /** across at the equator, km */
  d: number;
  /** gravity at the surface (giants: at the cloud tops), m/s² */
  g: number;
  /** one day (noon to noon), hours; one trip around the Sun (Moon: around Earth), days; average temperature, °C */
  dayH: number; yearD: number; tempC: number;
  color: string;
}
export const DATA: Record<WorldId, World> = {
  sun:     { d: 1_391_400, g: 274, dayH: 0, yearD: 0, tempC: 5500, color: '#ffc648' },
  mercury: { d: 4879, g: 3.7, dayH: 4222.6, yearD: 88, tempC: 167, color: '#a89b8e' },
  venus:   { d: 12_104, g: 8.9, dayH: 2802, yearD: 224.7, tempC: 464, color: '#e8cf98' },
  earth:   { d: 12_756, g: 9.8, dayH: 24, yearD: 365.2, tempC: 15, color: '#5aa0ff' },
  moon:    { d: 3475, g: 1.6, dayH: 708.7, yearD: 27.3, tempC: -20, color: '#c9c7c2' },
  mars:    { d: 6792, g: 3.7, dayH: 24.7, yearD: 687, tempC: -65, color: '#ee7b4b' },
  jupiter: { d: 142_984, g: 23.1, dayH: 9.9, yearD: 4331, tempC: -110, color: '#e0b98f' },
  saturn:  { d: 120_536, g: 9, dayH: 10.7, yearD: 10_747, tempC: -140, color: '#ecd59c' },
  uranus:  { d: 51_118, g: 8.7, dayH: 17.2, yearD: 30_589, tempC: -195, color: '#9fe0e4' },
  neptune: { d: 49_528, g: 11, dayH: 16.1, yearD: 59_800, tempC: -200, color: '#7fb2f0' },
  pluto:   { d: 2376, g: 0.62, dayH: 153.3, yearD: 90_560, tempC: -225, color: '#cdb293' },
};
/** the four big moons of Jupiter (Io, Europa, Ganymede, Callisto): shown near Jupiter only; across, km */
export const JUPITER_MOONS = [
  { en: 'Io', ru: 'Ио', d: 3643, color: '#e8d36a' }, { en: 'Europa', ru: 'Европа', d: 3122, color: '#d9cdb8' },
  { en: 'Ganymede', ru: 'Ганимед', d: 5262, color: '#a99c8c' }, { en: 'Callisto', ru: 'Каллисто', d: 4821, color: '#7f766c' },
] as const;
/** Saturn's bright rings, km from the centre: C ring starts, B starts, gap (Cassini Division), A starts, A ends */
export const RINGS = [74_658, 91_975, 117_507, 122_340, 136_780] as const;

// ---------------------------------------------------------------- the jump (MODEL: the same push off the ground everywhere, no air, suit not counted)
/** a small jump on Earth, metres */
export const EARTH_JUMP = 0.3;
export const JUMP_WORLDS = ['moon', 'mars', 'mercury', 'venus', 'pluto'] as const;
export type JumpWorld = (typeof JUMP_WORLDS)[number];
export const HEIGHTS = ['box', 'table', 'door', 'giraffe'] as const;
export type Height = (typeof HEIGHTS)[number];
export const HEIGHT_M: Record<Height, number> = { box: 0.3, table: 0.75, door: 2, giraffe: 4.8 };
export const jumpHeight = (g: number) => (EARTH_JUMP * DATA.earth.g) / g;
export const airTime = (g: number) => (2 * Math.sqrt(2 * DATA.earth.g * EARTH_JUMP)) / g;
/** height of the feet at time t, metres */
export const feet = (g: number, t: number) => Math.max(0, Math.sqrt(2 * DATA.earth.g * EARTH_JUMP) * t - (g * t * t) / 2);
/** the picture nearest to a height (by ratio, as an eye compares) */
export const nearest = (m: number): Height => HEIGHTS.reduce((a, b) => (Math.abs(Math.log(HEIGHT_M[b] / m)) < Math.abs(Math.log(HEIGHT_M[a] / m)) ? b : a));

// ---------------------------------------------------------------- drawn sizes
/** Real distances always. The Map view draws worlds bigger so they can be seen; close to a world everything is real size again. */
export const bigger = (dist: number) => Math.min(1500, Math.max(1, dist / 7.5e5));
export const biggerSun = (dist: number) => Math.min(20, Math.max(1, dist / 2.5e7));
/** two digits are enough: 1483 → 1500 */
export const round2 = (n: number) => { if (n < 1.05) return 1; const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.round(n / p) * p; };
/** If the Sun were a football 22 cm across: Earth is this wide (cm) and this far away (m) */
export const BALL_CM = 22;
export const ballEarthCm = (BALL_CM * DATA.earth.d) / DATA.sun.d;
export const ballEarthM = (BALL_CM / 100) * (149.6e6 / DATA.sun.d);
