// ☠️ Monster Siege — tower defense. From time to time monsters attack ONE team's base for a few minutes.
// They choose their targets: Mites chew machines, Brutes smash walls and turrets, the Hive Queen goes for the Landing Pad.
// The goal is to SURVIVE until the timer runs out (or zap every monster): turrets, walls, players and repairs.
export const SIEGE_SECONDS = 180;
export const SIEGE_WARN = 30;      // seconds of warning before the first wave
export const SIEGE_WAVES = 3;      // waves at 0, 60 and 120 s
export const SIEGE_MIN_BUILDINGS = 6;
export const SIEGE_SPAWN_DIST = 50;
/** No siege before a team has played this long (seconds) since it first had SIEGE_MIN_BUILDINGS working buildings. */
export const SIEGE_GRACE_SECONDS = 600;
/** A practice siege (a team's first) never breaks a building: monster damage stops at this share of its HP, and HQ repairs it for free after. */
export const PRACTICE_HP_FLOOR = 0.2;
/** 👹 Meteor Overlord (game rules): it lands at least `landMin` m from the plaza centre, chases no farther than `leash` m from its landing
 *  place and never comes closer than `plazaMin` m to the plaza centre. It waits (`recheck` s) while every player is a new scout or peaceful. */
export const BOSS = { landMin: 70, leash: 35, plazaMin: 45, hpSolo: 120, hpTeam: 150, hpEach: 120, recheck: 60 } as const;
/** building damage per hit (players: hearts as usual) */
export const MONSTER_BUILDING_DMG = { mite: 3, brute: 8, queen: 14 } as const;

/** Monsters in a wave: more for higher rocket levels and for more defenders online.
 *  Tuned after real games (1–2 defenders lost 3 sieges out of 3): a lone defender now meets a fair fight.
 *  `practice` = the team's first siege: half the monsters and no Queen. */
export function waveSize(wave: number, level: number, defenders: number, practice = false) {
  const extra = Math.max(0, defenders - 1);
  let mites = 1 + wave + Math.floor(level / 2) + extra * 2;
  let brutes = wave === 1 ? 0 : wave === 2 ? (level >= 3 ? 1 : 0) + (extra >= 2 ? 1 : 0) : 1 + Math.floor((level - 1) / 2) + (extra >= 1 ? 1 : 0);
  let queen = wave === 3 && level >= 2 ? 1 : 0;
  if (practice) { mites = Math.ceil(mites / 2); brutes = Math.min(brutes, 1); queen = 0; }
  return { mites, brutes, queen };
}

/** ★ rating of a finished siege: survived = ★, nothing broken = ★★, every monster zapped = ★★★. */
export function siegeStars(survived: boolean, broken: number, cleared: boolean) { return survived ? 1 + (broken === 0 ? 1 : 0) + (cleared ? 1 : 0) : 0; }
/** ⏩ Calling the next wave early (Kingdom Rush style): bonus coins per second skipped, paid if the base survives. */
export const earlyBonus = (secsSkipped: number) => Math.min(20, Math.round(secsSkipped / 3));

/** Reward for every defender when the base survives; a lost siege still pays brave defenders a quarter. */
export const siegeReward = (level: number, cleared: boolean) => Math.round((40 + 10 * level) * (cleared ? 1.5 : 1));
export const braveReward = (level: number) => Math.round((40 + 10 * level) / 4);

export const SIEGE_RULES = [
  'From time to time monsters attack the base of ONE team (a clan or the Free Colonists) for 3 minutes. You get 30 seconds of warning.',
  'They choose what to attack: 🐜 Mites chew machines, 🦍 Brutes smash walls and turrets, 👑 the Hive Queen goes for the Landing Pad.',
  'Survive until the timer runs out: Laser Turrets shoot monsters, walls slow them down, everyone can zap them, and you can repair (E) during the siege.',
  'The base survives if the Landing Pad (or, without a pad, the Command Beacon) is not broken and fewer than half of the buildings are broken. Defenders get coins — 50% more if every monster is zapped; even a lost siege pays brave defenders a little.',
  'A team\'s FIRST siege is a practice siege: fewer monsters, no Queen, nothing breaks and HQ repairs the damage for free. It comes at the earliest 10 minutes of play after your 6th building. Bigger teams online meet bigger waves.',
  '🌿 A team whose online players are all in Peaceful mode is not attacked.',
  'Anyone can help — allies and friends too. Higher rocket levels bring bigger sieges.',
];
