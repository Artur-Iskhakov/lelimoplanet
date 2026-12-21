// 🌋❄️ Danger zones (Lev's request): the Volcano and the Ice Caves swarm with monster PACKS that attack together —
// much harder, and much richer. A pack has a leader (Magma Golem / Yeti) and 4 members (Embers / Frost Gloops).
// When you hit one, or one of them sees you, the WHOLE pack comes. Coins drop ×3; wiping a whole pack drops a bag of coins.
// A wiped pack comes back together after a while (so clearing a pack really clears that spot for a bit).
import { ICE, VOLCANO } from './config';
import { BotKind } from './protocol';
import { isSpawnable } from './world';

export type DangerZone = 'volcano' | 'ice';
export interface PackDef { leader: BotKind; member: BotKind; members: number; packs: number; minR: number; maxR: number; bag: number }
export const DANGER: Record<DangerZone, PackDef & { at: { x: number; z: number; r: number }; name: string }> = {
  volcano: { at: VOLCANO, name: 'Volcano', leader: BotKind.Rocko, member: BotKind.Ember, members: 4, packs: 6, minR: 20, maxR: 62, bag: 30 },
  ice: { at: ICE, name: 'Ice Caves', leader: BotKind.Yeti, member: BotKind.Gloop, members: 4, packs: 6, minR: 14, maxR: 64, bag: 30 },
};
/** zone monsters are tougher, see farther, and pay more */
export const ZONE_HP_MUL = 1.5, ZONE_SIGHT_MUL = 1.4, ZONE_COIN_MUL = 3;
/** seconds a pack keeps hunting after it was alerted */
export const PACK_ALERT = 10;
/** a wiped pack returns after this many seconds */
export const PACK_RESPAWN = 75;
/** zone treasure coins are worth more */
export const ZONE_COIN_VALUE = 3;
/** variant code in the bot snapshot: 1 = frost, 2 = magma, +4 = pack leader */
export const variantOf = (zone: DangerZone | undefined, leader: boolean) => (zone === 'ice' ? 1 : zone === 'volcano' ? 2 : 0) + (zone && leader ? 4 : 0);
/** coins a zone monster drops: [pieces, value of each] (fewer, richer coins — less clutter) */
export function zoneDrop(base: number) { const total = base * ZONE_COIN_MUL, n = Math.min(6, Math.max(2, Math.ceil(total / 5))); return [n, Math.max(1, Math.round(total / n))] as const; }

/** Where a pack member stands around its pack's home: the leader on the home spot, the others 2–4.5 m away,
 *  always on dry, walkable ground (a monster put in shallow water could never move and dropped no coins).
 *  If no ring spot is dry after a few tries, the member stands on the home spot itself (it is spawnable). */
export function packMemberSpot(home: { x: number; z: number }, leader: boolean, rnd: () => number = Math.random) {
  if (leader) return { x: home.x, z: home.z };
  for (let k = 0; k < 24; k++) {
    const a = rnd() * Math.PI * 2, r = 2 + rnd() * 2.5;
    const x = home.x + Math.cos(a) * r, z = home.z + Math.sin(a) * r;
    if (isSpawnable(x, z)) return { x, z };
  }
  return { x: home.x, z: home.z };
}
