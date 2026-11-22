// Player clans and diplomacy (shared by the server rules and the client panels).
// Rules decided with Artur (BACKLOG "Decisions"): anyone can create a clan, at most 4 players;
// NPC crews sit in the same relations table; alliances and peace need BOTH sides to agree.

export const CLAN_MAX = 4;
/** Seconds before the relation between the same two clans can change again (no flip-flopping). */
export const REL_COOLDOWN = 300;
/** Invitations and proposals expire after this many seconds. */
export const OFFER_TTL = 120;

export type Rel = 'ally' | 'neutral' | 'war';
export const REL_LABEL: Record<Rel, string> = { ally: '🤝 Allies', neutral: '😐 Neutral', war: '⚔️ War' };

export const CLAN_COLORS = [0x38e0ff, 0xff4f6a, 0xffc94a, 0x5cff9d, 0xb48cff, 0xff8a3a, 0xf2f2f2, 0x2f6bff] as const;

export interface Clan {
  id: number;
  name: string;
  /** 2–4 capital letters or digits, shown as [TAG] before names */
  tag: string;
  color: number;
  /** lower-case player keys; members[0] is not special — `leader` is */
  leader: string;
  members: string[];
  createdAt: string;
  /** when each member joined (ms) — new members can raid only from the next night */
  joined?: Record<string, number>;
  /** 🎭 roles the leader gave (member → role) and when each was last changed (ms) */
  roles?: Record<string, Role>; roleAt?: Record<string, number>;
}

/** 🎭 Clan roles: each gives a small bonus. The leader chooses; a member's role can change every 10 minutes. */
export type Role = 'engineer' | 'defender' | 'scientist';
export const ROLES: Record<Role, { icon: string; name: string; perk: string }> = {
  engineer: { icon: '🔧', name: 'Engineer', perk: 'Buildings cost 10% less, repairs cost half.' },
  defender: { icon: '🛡️', name: 'Defender', perk: '+2 hearts, and zaps hit bots and monsters harder (+1).' },
  scientist: { icon: '🔬', name: 'Scientist', perk: '50% more Molly Stars in the Molly Institute.' },
};
export const isRole = (r: unknown): r is Role => r === 'engineer' || r === 'defender' || r === 'scientist';
export const ROLE_COOLDOWN = 600;

/** What every player sees about a clan. */
export interface ClanView { id: number; name: string; tag: string; color: number; leader: string; members: string[]; roles?: Record<string, Role> }

/** Relation between two clans, stored once under relKey(a, b). `at` = when it last changed (ms since 1970). */
export interface RelState { rel: Rel; at: number }
export const relKey = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);

export const validClanName = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9 ]{1,16}[A-Za-z0-9]$/.test(s) && !/ {2}/.test(s);
export const validTag = (s: unknown): s is string => typeof s === 'string' && /^[A-Z0-9]{2,4}$/.test(s);

/** Relation of a player's clan to an NPC crew, from that player's friendship (−100…100). */
export function crewRel(friendship: number, hostileNow: boolean): Rel {
  if (hostileNow) return 'war';
  return friendship >= 50 ? 'ally' : 'neutral';
}
