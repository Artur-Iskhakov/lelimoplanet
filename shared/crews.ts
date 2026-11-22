// Rival astronaut crews that also want to colonize Leo Planet.
export interface CrewDef { id: number; name: string; short: string; planet: string; color: number; personality: string; names: string[]; startFriendship: number; }

export const CREWS: CrewDef[] = [
  { id: 0, name: 'Terra Builders', short: 'TERRA', planet: 'Terra-9', color: 0x6ad16a, personality: 'Peaceful builders. Happy to help friends fight.', names: ['Nova', 'Bolt'], startFriendship: 10 },
  { id: 1, name: 'Nebula Traders', short: 'NEBULA', planet: 'Kesh', color: 0xffb03a, personality: 'Merchants. Sell artifacts cheaper to friends.', names: ['Zara', 'Quill'], startFriendship: 0 },
  { id: 2, name: 'Void Raiders', short: 'VOID', planet: 'Draxx', color: 0xff3a5a, personality: 'Steal coins and attack at night. Pay them to leave you alone.', names: ['Krax', 'Vex'], startFriendship: -30 },
];

export const FRIEND_HELP = 50;      // friendship needed to ask for help
export const HOSTILE_AT = -50;      // at or below: they attack you
export const clampF = (v: number) => Math.max(-100, Math.min(100, v));

/** Does crew `crew` attack a player with this friendship? Raiders also attack at night unless you're friends. */
export const isHostile = (crew: number, friendship: number, night: boolean) =>
  friendship <= HOSTILE_AT || (crew === 2 && night && friendship < 20);

/** Nebula Traders' price for an artifact (they won't trade with enemies). */
export function traderPrice(price: number, friendship: number): number | null {
  if (friendship < 0) return null;
  return Math.round(price * (friendship >= FRIEND_HELP ? 0.7 : 0.9));
}
