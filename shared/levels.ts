// Rocket levels: when the team finishes Planet Readiness and the ship lands, the next, bigger ship is ordered.
// Each level needs more of everything, and new rules make it harder (Artur, Oct 28; levels 4–5 designed by Lev).

export interface RocketLevel {
  n: number;
  name: string;
  icon: string;
  /** readiness points needed per stage (each Oxygen Generator / Pump / Greenhouse / Habitat / School gives 5, the Landing Pad 10) */
  points: number;
  /** points needed for the 🫧 Oxygen stage (Lev: level 5 needs 30 Oxygen Generators) */
  oxygenPoints: number;
  /** 🌙 machines count only if they also run at night (Battery next to a Solar Panel) */
  night: boolean;
  /** 🛡 the Landing Pad needs a working Laser Turret within 14 m */
  guard: boolean;
  /** 🏫 the colony needs a working School (Lev) */
  school: boolean;
  /** ☄️ a meteor storm hits the base every night (Lev) */
  meteors: boolean;
  /** ⛽ rocket fuel the ship needs when it lands (level 4+) */
  fuel: number;
  /** ⏳ seconds of play to finish this level, or the team falls back to level `fallTo` (Lev: level 5 → back to 3) */
  deadline: number;
  fallTo: number;
  /** Levi Coins for every team member when this ship lands */
  reward: number;
  story: string;
}

const NAMES: [string, string][] = [
  ['Colony Ship', '🛬'], ['Big Ship', '🚀'], ['Star Freighter', '🛰️'], ['Galaxy Liner', '🌌'], ['Mothership', '🛸'],
];

export const LEVEL_POINTS_STEP = 15;
/** Lev's level 5: 30 Oxygen Generators (5 points each) in 60 minutes of play, or back to level 3. */
export const L5_OXYGEN = 30, L5_MINUTES = 60;

export function rocketLevel(n: number): RocketLevel {
  n = Math.max(1, Math.floor(n) || 1);
  const [name, icon] = NAMES[n - 1] ?? [`Rocket ${n}`, '🚀'];
  const points = 25 + LEVEL_POINTS_STEP * (n - 1);
  const night = n >= 2, guard = n >= 3, school = n >= 4, meteors = n >= 4;
  const story = n === 1
    ? 'Get Leo Planet ready for the first colonists.'
    : `A bigger ship with more colonists: they need more air, water, food and homes${night ? ' — day AND night' : ''}${guard ? ', the pad must be guarded' : ''}${school ? ', and the children need a school' : ''}.`;
  return {
    n, name, icon, points, oxygenPoints: n === 5 ? L5_OXYGEN * 5 : points, night, guard, school, meteors, fuel: n >= 4 ? 10 * (n - 3) : 0,
    deadline: n === 5 ? L5_MINUTES * 60 : 0, fallTo: 3, reward: 100 * n, story,
  };
}

/** Short lines for the HUD and the guide: what makes this level harder. */
export function levelRules(lv: RocketLevel): string[] {
  const r = [`Each stage needs ${lv.points} points (${Math.ceil(lv.points / 5)} working buildings of that kind)${lv.oxygenPoints !== lv.points ? ` — and the Oxygen stage needs ${lv.oxygenPoints / 5} Oxygen Generators!` : '.'}`];
  if (lv.night) r.push('🌙 Night shift: a machine counts only if it ALSO runs at night — put a Battery next to your Solar Panels.');
  if (lv.guard) r.push('🛡️ Guarded pad: the Landing Pad needs a working Laser Turret within 14 m.');
  if (lv.school) r.push('🏫 School: the colonists\' children need a working School.');
  if (lv.fuel) r.push(`⛽ Rocket fuel: the ship needs ${lv.fuel} fuel — dig ice with a Mine and make fuel in a Fuel Plant.`);
  if (lv.meteors) r.push('☄️ Meteor storms: every night meteors hit your base — repair after them.');
  if (lv.deadline) r.push(`⏳ Hurry: finish within ${Math.round(lv.deadline / 60)} minutes of play, or your team falls back to level ${lv.fallTo}!`);
  return r;
}
