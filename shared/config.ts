// Global game constants shared by client and server. Change gameplay numbers here.
export const GAME_VERSION = 47;
export const WORLD_SEED = 20261025;
export const WORLD_HALF = 310;          // world spans -310..310 on X and Z
export const ISLAND_RADIUS = 160;       // main island ends around here, ocean beyond
export const WORLD_LIMIT = 296;         // players can't go further than this on X or Z
/** New lands connected to the main island by land bridges. */
export const VOLCANO = { x: 228, z: -132, r: 72 };
export const ICE = { x: -224, z: 150, r: 76 };
export const LAVA_Y = 18.6;            // lava lake surface in the crater
export const GRID_STEP = 2;             // terrain sample spacing (metres)
export const PLAZA_RADIUS = 16;         // flat spawn plaza in the middle
export const PLAZA_HEIGHT = 2.2;
export const SHOP_POS = { x: 0, z: -9 };
export const WATER_LEVEL = 0;
/** Interaction distances — the same numbers on client and server. */
export const RANGE = { shop: 8, revive: 3.4, ride: 5.5, crew: 6, build: 14, lab: 3.6 };
/** The Molly Institute holo-desk on the plaza (safe place to study). */
export const LAB_POS = { x: -10, z: 5 };
// VS-06: the Molly Institute building stands at LAB_POS, turned so its entrance faces the plaza centre
export const LAB_YAW = Math.atan2(-LAB_POS.x, -LAB_POS.z);
export const LAB_SCALE = 0.9;
/** building-local metres (x right of the door, z towards the entrance) -> world */
export function labWorld(lx: number, lz: number) {
  const c = Math.cos(LAB_YAW), s = Math.sin(LAB_YAW);
  return { x: LAB_POS.x + (lx * c + lz * s) * LAB_SCALE, z: LAB_POS.z + (-lx * s + lz * c) * LAB_SCALE };
}
/** the foot of the entrance steps: the E prompt works within RANGE.lab of this point */
export const LAB_DOOR_LOCAL = 7.6;
export const LAB_DOOR = labWorld(0, LAB_DOOR_LOCAL);
/** chase camera (distance in m, pitch in rad): the normal one, and the first view of a new player (wide and level, so the star over the Institute is in the picture) */
export const CAM_DEFAULT = { dist: 7, pitch: 0.35 };
/** lift: the aim point is raised by this many metres (it fades out with the zoom) so the star over the arch is in the picture.
 *  yawOffset: turned 0.5 rad (29 degrees) off the star so the Institute body (a solid dome) does not hide it from a spawn right beside it */
export const INTRO_CAM = { dist: 12, pitch: 0, yawOffset: -0.5, lift: 1.5 };
/** camera yaw for a new player at (x, z): facing the Molly Institute and the star above it (the star stands over LAB_POS) */
export const introCamYaw = (x: number, z: number) => Math.atan2(LAB_POS.x - x, LAB_POS.z - z) + INTRO_CAM.yawOffset;
/** half the width of the entrance front, in building metres: E works along the whole glass front, not only on the steps */
export const LAB_FRONT_HALF = 3;
/** distance to the Institute entrance front (E prompt, study range) */
export function labDist(x: number, z: number) {
  const a = labWorld(-LAB_FRONT_HALF, LAB_DOOR_LOCAL), b = labWorld(LAB_FRONT_HALF, LAB_DOOR_LOCAL), dx = b.x - a.x, dz = b.z - a.z;
  const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a.x - dx * k, z - a.z - dz * k);
}

export const TICK_HZ = 20;
export const INPUT_HZ = 15;
export const MAX_PLAYERS_PER_ROOM = 8;

export const PLAYER = {
  walkSpeed: 7,
  sprintMul: 1.6,
  jumpVel: 10.5,
  gravity: 28,
  radius: 0.5,
  baseHearts: 5,
  pickupRadius: 1.7,
  magnetRadius: 6.5,
  zapCooldown: 0.45,
  zapRange: 15,
  invulnAfterHit: 1.0,
  /** 🐣 a new scout gets more time to run away from a monster */
  invulnNewScout: 2.5,
  downedSeconds: 12,
  /** nobody online can revive you: HQ comes sooner */
  downedAlone: 4,
};

export const DAY_SECONDS = 540;          // one full day/night = 9 minutes
/** Sun height for a day phase 0..1 (0 = sunrise, 0.25 = noon, 0.5 = sunset, 0.75 = midnight). */
export const sunElevation = (phase: number) => Math.sin(phase * Math.PI * 2);
export const isNight = (phase: number) => sunElevation(phase) < -0.12;
/** Game rule: the night runs faster than the day (about 6.5 minutes of day, 2.5 of night), because there is less to do in the dark. */
export const NIGHT_SECONDS = 150;
const DUSK = 0.5 + Math.asin(0.12) / (Math.PI * 2), DAWN = 1 - Math.asin(0.12) / (Math.PI * 2); // the phases where isNight() starts and ends
const DAY_RATE = (1 - (DAWN - DUSK)) / (DAY_SECONDS - NIGHT_SECONDS), NIGHT_RATE = (DAWN - DUSK) / NIGHT_SECONDS;
/** The phase `secs` seconds after `phase` (the clock is slower by day and faster at night). Server and client use the same rule. */
export function phaseAfter(phase: number, secs: number): number {
  let p = ((phase % 1) + 1) % 1, left = secs % DAY_SECONDS;
  for (let i = 0; i < 6 && left > 0; i++) {
    const night = p >= DUSK && p < DAWN, end = night ? DAWN : p < DUSK ? DUSK : 1 + DUSK, rate = night ? NIGHT_RATE : DAY_RATE;
    const need = (end - p) / rate;
    if (left < need) return (p + left * rate) % 1;
    left -= need; p = end % 1;
  }
  return p;
}
export const SAFE_RADIUS = 18;           // plaza: no PvP, bots won't follow you in
export const BATTLE_BONUS = 1.2;         // Battle Mode: +20% coins

/** Hero look options (chosen on the login screen). */
export const SUIT_COLORS = [0x38e0ff, 0xff4f6a, 0xffc94a, 0x5cff9d, 0xb48cff, 0xff8a3a, 0xf2f2f2, 0x2f6bff];
export const VISOR_COLORS = [0xe0a848, 0x4fb8ff, 0x5cff9d, 0xd06aff, 0x222428];
