// 🌗 The other side of the planet (docs/specs/glowside.md, slice 2): touch a flip stone and stand on the same spot,
// where the sky is violet, the ground glows and the sea is gone.
// On the server a flipped player really is somewhere else: GLOW_DX metres to the west, like Libi Planet is to the east.
// So nothing of the normal side (monsters, zaps, coins, buildings, raids) can reach them, without a rule in each system.
// The page keeps normal coordinates everywhere and translates only where messages come in and go out (client/src/net.ts).
import type { ClientMsg } from './protocol';
import { pageSwitch } from './switches';

/** Working name of the layer: one place to change it (Lev picks the final one). */
export const GLOW_NAME = 'Glowside';

/** Set by the client build ONLY when it was built with LEO_GLOWSIDE=1|0 (vite.config.ts). */
declare const __LEO_GLOWSIDE__: boolean | undefined;
/** The value on `main`. On for everyone since 2027-01-01 (Artur). Off in a hurry: Actions → Fly ops → switches (docs/DEPLOY.md). */
const GLOWSIDE_DEFAULT = true;
const built = pageSwitch('glowside') ?? (typeof __LEO_GLOWSIDE__ !== 'undefined' ? __LEO_GLOWSIDE__ : undefined);
const env = typeof process !== 'undefined' && process.env ? process.env.LEO_GLOWSIDE : undefined;
/** 🌗 The flip on/off, read ONCE when the module loads. Same order as NEW_LANDS: what the server wrote into the page, client build, then the variable, then the default.
 *  The server says its value in `welcome.glowside`; a page that disagrees reloads itself once. */
export const GLOWSIDE: boolean = typeof built === 'boolean' ? built : env === '1' ? true : env === '0' ? false : GLOWSIDE_DEFAULT;

/** How far away (x, metres) the server keeps flipped players. */
export const GLOW_DX = -1200;
/** Is this SERVER position on Glowside? (The normal side ends at x = -310.) Always false while the switch is off. */
export const inGlow = (x: number) => GLOWSIDE && x < -700;
/** Server x → the same spot on the normal side (what the page shows). */
export const homeX = (x: number) => (inGlow(x) ? x - GLOW_DX : x);
/** Normal x → server x on the given side. */
export const sideX = (x: number, glow: boolean) => (glow ? x + GLOW_DX : x);

/** Biome number of Glowside (only for the "where is everybody" list; it is never one of the areas to explore). */
export const GLOW_BIOME = 7;

/** ◎ The flip stones (normal coordinates). The first one is right beside the plaza. Tested: dry, flat, clear, reachable on foot. */
export const FLIP_STONES: readonly { x: number; z: number; name: string }[] = [
  { x: 23, z: 8, name: 'Plaza stone' },
  { x: -69, z: -87, name: 'Dune stone' },
  { x: 117, z: 9, name: 'East stone' },
  { x: 5, z: -135, name: 'North stone' },
];
/** How near a player must be to flip (m). */
export const FLIP_REACH = 4;
/** Nothing may be built nearer than this to a stone (m). */
export const FLIP_CLEAR = 6;
/** Seconds between coming home and the next flip. */
export const FLIP_PAUSE = 8;
/** Seconds after a hit in which the stone does not answer: it must never be an escape button. */
export const FLIP_CALM = 5;
/** How far the landing spot must be from a monster (m). */
export const LAND_CLEAR = 12;

/** The nearest flip stone within `max` metres (normal coordinates), or -1. */
export function stoneAt(x: number, z: number, max = FLIP_REACH): number {
  let best = -1, bd = max;
  if (GLOWSIDE) for (let i = 0; i < FLIP_STONES.length; i++) { const d = Math.hypot(FLIP_STONES[i].x - x, FLIP_STONES[i].z - z); if (d <= bd) { bd = d; best = i; } }
  return best;
}

export interface FlipState { alive: boolean; frozen: boolean; riding: boolean; studying: boolean; battle: boolean; sinceHit: number; sinceHome: number; atStone: boolean }
/** Why the stone does not answer now (one short sentence), or null = go. Only for going IN: going home is never refused. */
export function flipBlocker(s: FlipState): string | null {
  if (!s.alive || s.frozen) return 'You can not flip right now.';
  if (!s.atStone) return 'Walk to a flip stone first.';
  if (s.studying) return 'Finish your lab task first.';
  if (s.riding) return 'Get off the rover first.';
  if (s.battle) return 'Turn off Battle Mode (B) first.';
  if (s.sinceHit < FLIP_CALM) return 'You were just hit. Wait a few seconds.';
  if (s.sinceHome < FLIP_PAUSE) return 'The stone is resting. Try again in a moment.';
  return null;
}

/** What a flipped player may still do. The type makes a new message fail to compile until somebody decides about it here. */
export const GLOW_ALLOWED: Record<ClientMsg['t'], boolean> = {
  // moving, going home, being online
  join: true, deleteMe: true, in: true, flip: true, tm: true, feedback: true, progress: true, peace: true,
  // together: friends on both sides
  emote: true, say: true, ping: true, give: true, offer: true, offerReply: true, clan: true, fund: true,
  // learning works anywhere
  study: true, learnLevel: true, missionPick: true, research: true, task: true, pick: true, hint: true, answer: true, library: true, mk: true,
  pearl: true, glowFind: true, glowCall: true, callReply: true, arcade: true, neuro: true, flypet: true,
  // things of the normal side: monsters, machines, the shop, rockets, the shore, Toy Moon
  zap: false, super: false, ability: false, battle: false, ride: false, revive: false, crew: false,
  build: false, demolish: false, repair: false, reinforce: false, gym: false, tune: false, collect: false, siegeEarly: false,
  buy: false, upgrade: false, sellback: false, vault: false, gearTune: false,
  fly: false, toy: false, shore: false,
};
