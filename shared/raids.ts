// Raid rules (decided with Artur — see BACKLOG "Decisions"). Shared so the client can explain them.
/** New players' bases can't be raided for this many days (unless they raid someone themselves). */
export const NEWBIE_SHIELD_DAYS = 3;
/** Attackers counted around the target base (metres). */
export const RAID_RADIUS = 40;
/** Damage of one zap on a building (players hit buildings harder than astronauts). */
export const BUILDING_ZAP_DMG = 4;
/** Laser Turret damage to an enemy raider (hearts) and reach (metres). */
export const TURRET_RANGE = 16;

/** Command Beacon: storage cap, greenhouse bonus while coins collect there, share raiders take, occupation length. */
export const BEACON_CAP = 300;
export const BEACON_BONUS = 1.5;
export const CAPTURE_SHARE = 0.3;
/** Occupation lasts one game day (8 real minutes); repairing the beacon ends it earlier. */
export const OCCUPY_SECONDS = 480;
/** During an occupation the occupiers get this part of the base's greenhouse income. */
export const OCCUPY_SHARE = 0.5;

export const RAID_RULES = [
  'Raids happen only at night, and only between clans at WAR.',
  'A base can only be raided while someone from its clan is online.',
  'Never more attackers than defenders + 1 (fair fight).',
  `New players are shielded for ${NEWBIE_SHIELD_DAYS} days — until they attack someone themselves.`,
  'Coins in the Vault are always safe.',
  'Broken buildings stop working until you repair them (E next to them).',
  'Breaking a Command Beacon captures the base: the raiders take 30% of its stored coins and get half of its greenhouse income for one game day. Repairing the beacon frees the base.',
] as const;
