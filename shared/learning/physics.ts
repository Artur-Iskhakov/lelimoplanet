// Small physics rules used by BOTH the pictures (client) and the answer checks (server), so they can never disagree.

export const C_ICE = 2.1, C_WATER = 4.2, L_MELT = 334; // kJ/(kg·°C), kJ/(kg·°C), kJ/kg

/** Heat `kJ` goes into `mass` kg of ice at `start` °C (below zero): the ice warms to 0 °C, STAYS at 0 °C while it melts, then the water warms. */
export function heatIce(start: number, mass: number, kJ: number): { temp: number; melted: number } {
  const warm = mass * C_ICE * Math.max(0, -start), melt = mass * L_MELT, e = Math.max(0, kJ);
  if (e < warm - 1e-9) return { temp: start + e / (mass * C_ICE), melted: 0 };
  if (e < warm + melt - 1e-9) return { temp: 0, melted: Math.max(0, (e - warm) / melt) };
  return { temp: (e - warm - melt) / (mass * C_WATER), melted: 1 };
}
/** Cadet heater: one step is the heat that warms this ice by 1 °C. */
export const heatSteps = (mass: number, steps: number) => steps * mass * C_ICE;

/** Where a shot lands on flat ground (m): R = v² sin(2θ) / g. */
export const cannonRange = (speed: number, g: number, deg: number) => (speed * speed * Math.sin((2 * deg * Math.PI) / 180)) / g;
/** HIT = the shot lands within 1.5 m of the flag (or 3% of the distance for far flags). The picture and the answer check both use this. */
export const cannonHit = (p: { speed: number; g: number; target: number }, deg: number) => Math.abs(cannonRange(p.speed, p.g, deg) - p.target) <= Math.max(1.5, p.target * 0.03) + 1e-9;

/** Volume of a dome (half a sphere), m³. */
export const domeVolume = (r: number) => (2 / 3) * Math.PI * r ** 3;
