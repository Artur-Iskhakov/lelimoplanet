// Global game constants shared by client and server. Change gameplay numbers here.
export const GAME_VERSION = 32;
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
export const RANGE = { shop: 8, revive: 3.4, ride: 5.5, crew: 6, build: 14, lab: 5 };
/** The Molly Institute holo-desk on the plaza (safe place to study). */
export const LAB_POS = { x: -10, z: 5 };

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
  downedSeconds: 12,
};

export const DAY_SECONDS = 480;          // one full day/night = 8 minutes
/** Sun height for a day phase 0..1 (0 = sunrise, 0.25 = noon, 0.5 = sunset, 0.75 = midnight). */
export const sunElevation = (phase: number) => Math.sin(phase * Math.PI * 2);
export const isNight = (phase: number) => sunElevation(phase) < -0.12;
export const SAFE_RADIUS = 18;           // plaza: no PvP, bots won't follow you in
export const BATTLE_BONUS = 1.2;         // Battle Mode: +20% coins

/** Hero look options (chosen on the login screen). */
export const SUIT_COLORS = [0x38e0ff, 0xff4f6a, 0xffc94a, 0x5cff9d, 0xb48cff, 0xff8a3a, 0xf2f2f2, 0x2f6bff];
export const VISOR_COLORS = [0xe0a848, 0x4fb8ff, 0x5cff9d, 0xd06aff, 0x222428];
