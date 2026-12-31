// Shared types and helpers for the World and its systems.
import type { WebSocket } from 'ws';
import { TICK_HZ, SAFE_RADIUS, SUIT_COLORS, } from '../../shared/config';
import { stats, type ArtifactId, type Stats } from '../../shared/artifacts';
import type { MissionEvent, } from '../../shared/missions';
import { BotKind, type ItemKind, LifeState, } from '../../shared/protocol';
import type { Profile, } from '../store';
import { onToy } from '../../shared/toymoon';
import { onTide } from '../../shared/shore';
import { inGlow } from '../../shared/glowside';

export const DT = 1 / TICK_HZ;
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const r2 = (v: number) => Math.round(v * 100) / 100;
export const inSafe = (x: number, z: number) => Math.hypot(x, z) < SAFE_RADIUS || onToy(x, z) || onTide(x, z) || inGlow(x); // the plaza, 🧸 Toy Moon, 🐚 Tide Shore and 🌗 the other side

export interface Player {
  id: number; ws: WebSocket; profile: Profile; color: number; st: Stats;
  x: number; y: number; z: number; yaw: number; anim: number;
  lastInputAt: number; hearts: number;
  life: LifeState; lifeUntil: number; invulnUntil: number; lastZap: number;
  kbBudget: number; chatTimes: number[];
  /** 🔬 the Scientist's half-stars not paid yet */
  starCarry?: number;
  /** 🧸 the Toy Moon round being played (the answer stays here) */
  /** 📻 Molly's call waiting for Y/N, and when the last one came (ms) */
  call?: import('./calls').Call | null; lastCallAt?: number;
  lastFeedbackAt?: number;
  /** 📊 `tm` telemetry limiter state (this session) and the login time (inst_open bucket) */
  tm?: { last: Record<string, number>; n: number }; loginAt?: number; instChecked?: boolean;
  /** 🪰 Neuro Lab spam guard: last message (ms), last time per kind (ms), recent page timestamps (dedupe) */
  neuroGuard?: { at: number; kind: Record<string, number>; ts: number[] };
  /** 🪰 pet fly spam guard (this session): when the last flypet message and the last trick were accepted (ms) */
  flyGuard?: import('../../shared/flypet').FlyGuard;
  /** 🐚 Tide Shore: `shore` message limiter (this session); already counted as "entered the island" this session */
  shoreGuard?: import('../guard').ShoreGuard; pearlGuard?: import('../guard').ShoreGuard; shoreIn?: boolean;
  /** 🌗 when this player last came home from the other side (game time) */
  flipHomeAt?: number;
  /** 📍 last team ping (game time) */
  lastPingAt?: number;
  /** ⚡ a Molly Arcade race in progress */
  arcade?: { qs: import('../../shared/arcade').ArcadeQ[]; i: number; right: number; endsAt: number; level: 0 | 1 | 2; target: number; lastAt: number };
  /** the game night when this player last got the Battery coins from a blackout call */
  batteryGiftNight?: number;
  /** world time of this player's last Toy Moon answer (coaches must not be playing themselves) */
  lastToyAt?: number;
  lastProgressAt?: number;
  /** 🧸 joined as a little astronaut (games from the tap menu) */
  little?: boolean;
  toy?: { id: number; game: import('../../shared/toymoon').ToyGame; answer: number; at: number } | null;
  /** 🐣 new scouts: the one monster that may hunt them now */
  hunter?: number;
  /** 💚 healing: when the last heart came back, and the cached "in a healing place" check (game seconds) */
  lastHealAt?: number; healNear?: boolean; healCheckAt?: number;
  /** 🌿 Peaceful mode: last switch and last "you cannot zap" message (game seconds) */
  /** 📻 answering Molly's call: monsters leave the player alone until then (game seconds) */
  callUntil?: number;
  peaceToggleAt?: number; peaceSaidAt?: number;
  /** 🐣 a new scout at night: no Void Raider zaps before this time (all raiders share it) */
  raiderRestUntil?: number;
  battle: boolean; lastHitAt: number; lastHitBy: number;
  cloakUntil: number; frozenUntil: number; hover: boolean; emoteUntil: number;
  /** 🏃 a Gym workout going on: the gym and when it is done (game seconds) */
  training?: { id: number; until: number } | null;
  cdFreeze: number; cdCloak: number; cdTeleport: number; petNext: number; petZapNext: number;
  nightWatch: boolean; coinFrac: number; lastFive: Map<number, number>; biomeCheck: number;
  offer: { oid: number; fromId: number; id: ArtifactId; level: number; price: number; exp: number } | null;
  rover: boolean; ride: number; prevX: number; prevZ: number;
  ip: string;
  /** anti-cheat: metres the player may still move (refills with time), upward metres left before landing, pending server teleport */
  moveAllowance: number; riseLeft: number; tpPending: { x: number; y: number; z: number; until: number } | null;
  battleToggleAt: number; offerSentAt: number; giveSentAt: number;
  /** at a Lab terminal: shielded and not moving */
  studying: boolean;
  task: { tid: number; task: import('../../shared/learning/types').Task; mode: 'practice' | 'research' | 'review' | 'tune' | 'call' | 'gear'; node?: string; tries: number; hint: boolean; diff?: 1 | 2 | 3 } | null;
  /** ★/★★/★★★ tasks offered to choose from (the chosen one becomes `task`) */
  taskOffer?: { mode: 'practice' | 'research' | 'review'; node?: string; items: { tid: number; task: import('../../shared/learning/types').Task; diff: 1 | 2 | 3 }[] } | null;
  /** last generator ids (so the same kind of task doesn't come twice in a row) */
  recentGens: string[];
}

/** A fresh player object for a connection. */
export function newPlayer(id: number, ws: WebSocket, profile: Profile, ip: string): Player {
  return { id, ws, profile, ip, color: SUIT_COLORS[profile.look.suit] ?? SUIT_COLORS[0], st: stats(profile.arts), x: 0, y: 0, z: 0, yaw: 0, anim: 0, lastInputAt: 0,
    hearts: 5, life: LifeState.Alive, lifeUntil: 0, invulnUntil: 0, lastZap: 0, kbBudget: 0, chatTimes: [],
    battle: false, lastHitAt: -99, lastHitBy: 0, cloakUntil: 0, frozenUntil: 0, hover: false, emoteUntil: 0,
    cdFreeze: 0, cdCloak: 0, cdTeleport: 0, petNext: 0, petZapNext: 0, nightWatch: false, coinFrac: 0, lastFive: new Map(), biomeCheck: 0, offer: null,
    rover: false, ride: 0, prevX: 0, prevZ: 0, moveAllowance: 0, riseLeft: 0, tpPending: null, battleToggleAt: -99, offerSentAt: -99, giveSentAt: -99, studying: false, task: null, recentGens: [], loginAt: Date.now() };
}

export interface Bot {
  id: number; kind: BotKind; x: number; y: number; z: number; yaw: number;
  homeX: number; homeZ: number; hp: number; maxHp: number; alive: boolean; respawnAt: number;
  tx: number; tz: number; retargetAt: number; attackReadyAt: number; windupUntil: number; windTarget: number;
  carrying: number; vx: number; vz: number; frozenUntil: number; temp: boolean;
  /** 🌋❄️ danger-zone pack monster: its zone, pack id, leader?, hp last tick (to notice hits) */
  zone?: import('../../shared/danger').DangerZone; pack?: number; leader?: boolean; lastHp?: number;
  /** ☠️ siege monster: the team it attacks, the building it chose, the next building hit (s) */
  siege?: { team: string; target: number; hitAt: number; stuck: number; lastX: number; lastZ: number };
  /** players who hurt it (siege defenders and boss hunters), by lower-case name: a reload gives a new connection id, the name stays */
  hurtBy?: Set<string>;
}

export interface Npc {
  id: number; crew: number; name: string; x: number; y: number; z: number; yaw: number; anim: number;
  hp: number; maxHp: number; alive: boolean; respawnAt: number; carrying: number;
  follow: number; followUntil: number; nextZap: number; tx: number; tz: number; retargetAt: number;
  vx: number; vz: number; frozenUntil: number;
  /** going around solid props (server/world/npcpath.ts): waypoints, the goal they lead to, blocked ticks, search cooldown */
  path?: number[]; pathGoal?: [number, number]; stuck?: number; replanIn?: number;
  /** 💬 a scout stands next to it (talking, giving a gift): it waits for them, up to CREW_TALK_SECS */
  talk?: { id: number; since: number };
  /** Void Raiders on a night raid against a player's base */
  raid?: { owner: string; until: number; nextHit: number };
}

/** dropAt: world time it was dropped (loot from monsters, meteors, knock-outs); refill spawns have none. keep: boss loot, never capped */
export interface Item { id: number; kind: ItemKind; x: number; y: number; z: number; value: number; meteor?: boolean; dropAt?: number; keep?: boolean; /** 👜 a knocked-out player's bag: whose it is (lower-case name) */ owner?: string; }

export const BOT_DEF = {
  [BotKind.Gloop]:  { hp: 3, speed: 3,   chase: 5.4, sight: 16, reach: 1.9, wind: 0.42, dmg: 1, drop: 3,  leash: 45, color: 0x6dffa1, ev: 'kill_gloop' as MissionEvent },
  [BotKind.Zip]:    { hp: 2, speed: 6.5, chase: 9,   sight: 11, reach: 0,   wind: 0,    dmg: 0, drop: 2,  leash: 80, color: 0xff5a5a, ev: 'kill_zip' as MissionEvent },
  [BotKind.Rocko]:  { hp: 8, speed: 2.5, chase: 3.9, sight: 13, reach: 3.0, wind: 0.8,  dmg: 2, drop: 15, leash: 22, color: 0xffa040, ev: 'kill_rocko' as MissionEvent },
  [BotKind.Shadow]: { hp: 3, speed: 4,   chase: 6.3, sight: 22, reach: 1.9, wind: 0.35, dmg: 1, drop: 5,  leash: 999, color: 0xb04fff, ev: 'kill_shadow' as MissionEvent },
  [BotKind.Ember]:  { hp: 4, speed: 3.5, chase: 6.4, sight: 18, reach: 1.9, wind: 0.35, dmg: 1, drop: 5,  leash: 40, color: 0xff6a1a, ev: 'kill_ember' as MissionEvent },
  [BotKind.Yeti]:   { hp: 10, speed: 2.8, chase: 4.8, sight: 15, reach: 2.8, wind: 0.7, dmg: 2, drop: 18, leash: 30, color: 0xbfe8ff, ev: 'kill_yeti' as MissionEvent },
  [BotKind.Mite]:   { hp: 3, speed: 3.6, chase: 3.6, sight: 0, reach: 1.6, wind: 0.3, dmg: 1, drop: 2,  leash: 999, color: 0xc8ff3a, ev: 'kill_siege' as MissionEvent },
  [BotKind.Brute]:  { hp: 14, speed: 2.4, chase: 2.4, sight: 0, reach: 2.6, wind: 0.7, dmg: 2, drop: 12, leash: 999, color: 0x8a5cff, ev: 'kill_siege' as MissionEvent },
  [BotKind.Queen]:  { hp: 60, speed: 2.0, chase: 2.0, sight: 0, reach: 3.4, wind: 0.9, dmg: 2, drop: 40, leash: 999, color: 0x5cff9d, ev: 'kill_siege' as MissionEvent },
  [BotKind.Overlord]: { hp: 300, speed: 2.4, chase: 3.6, sight: 60, reach: 4.5, wind: 1.0, dmg: 2, drop: 80, leash: 999, color: 0xff5a10, ev: 'boss' as MissionEvent },
} as const;

/** Dropped loot nobody picks up must not pile up forever (a turret next to a monster spawn drops coins all night, every night:
 *  on 28.11.2026 ~2 000 coins an hour made every tick slower until the server fell behind). Coins and crystals on the ground
 *  vanish after LOOT_TTL seconds; at most LOOT_MAX dropped coins + crystals exist at once (the oldest go first).
 *  A knocked-out player's Bag, Diamonds and boss loot are never removed by the cap. */
export const LOOT_TTL = Number(process.env.LEO_LOOT_TTL ?? 900), LOOT_MAX = Number(process.env.LEO_LOOT_MAX ?? 600);
export const COIN_TARGET = 150, CRYSTAL_TARGET = 10, CHEST_TARGET = 10, ZONE_COINS = 20, ZONE_CRYSTALS = 6;
/** 💚 Healing (game rule): in a safe place (the plaza, or near a working building of your team) hearts come back fast, anywhere else slowly. */
export const HEAL = { nearWait: 5, nearEvery: 2, farWait: 12, farEvery: 8, baseDist: 12 };
/** 🌿 the kind "Peaceful mode is on" message comes at most this often (s) */
export const PEACE_SAY_EVERY = 5;
export const inZone = (x: number, z: number, c: { x: number; z: number; r: number }) => Math.hypot(x - c.x, z - c.z) < c.r;

