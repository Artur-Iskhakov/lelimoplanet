// 🎯 GTA-style objective marker: where should I go right now?
// Pure picker (client draws the beam, compass and minimap marker; tests check the choice).
import { SHOP_POS, LAB_DOOR, VOLCANO, ICE } from './config';
import { BotKind } from './protocol';
import { placementError, type Placed } from './buildings';

export type TargetKind = 'siege' | 'alarm' | 'boss' | 'meteor' | 'shop' | 'lab' | 'volcano' | 'ice' | 'chest' | 'crystal' | 'bot' | 'camp' | 'peak' | 'biome' | 'player' | 'coin' | 'bag' | 'ship' | 'shore' | 'site';
export interface Target { x: number; z: number; label: string; icon: string; kind: TargetKind; color: number }
export interface Pt { x: number; z: number }

export interface ObjInput {
  me: Pt;
  /** 0 home, 1 Libi, 2 Toy Moon */
  planet: 0 | 1 | 2;
  /** current mission event (MissionView.ev) */
  ev?: string;
  /** biomes I have already visited (for "visit every area") */
  seen?: number[];
  /** the tutorial asks for this place right now: it goes before the mission */
  guide?: 'shop' | 'lab' | null;
  /** Levi Coins lying around: given only for the first mission, so a new scout sees where to go */
  coins?: Pt[];
  /** 'Upgrade!': every gadget I own still needs its research, so go to the Institute first */
  needLab?: boolean;
  /** the base under siege */
  siege?: Pt | null;
  /** 👜 my lost coin bag (YouState.bag) on the planet I am on */
  bag?: (Pt & { value: number; /** dropped a moment ago */ fresh?: boolean }) | null;
  /** a new scout (shared/missions isNewScout): the boss takes the marker only when the mission is about the boss */
  newScout?: boolean;
  /** 🌿 Peaceful mode: no fights to point at (siege, raid, boss, monsters) */
  peace?: boolean;
  /** 🚀 my team's Colony Ship is landing here right now */
  ship?: Pt | null;
  alarm?: Pt | null;
  meteor?: Pt | null;
  boss?: Pt | null;
  chests?: Pt[];
  crystals?: Pt[];
  bots?: (Pt & { kind: number })[];
  camps?: Pt[];
  players?: Pt[];
  peaks?: Pt[];
  biomes?: (Pt & { b: number })[];
  biomeNames?: string[];
  /** 🐚 Tide Shore not visited yet: the start of its land bridge (shared/shore.ts `shoreInvite`); null / missing = no invitation */
  shore?: Pt | null;
  /** 'Power Up': the nearest free, flat place for a Solar Panel (`buildSpot`); null = I can build right here */
  site?: Pt | null;
}

/** What to do there, in one or two words, so the line on top is a sentence: "Go to: Levi Shop". Labels that are a sentence already get none. */
const VERB: Partial<Record<TargetKind, string>> = {
  shop: 'Go to', lab: 'Go to', volcano: 'Go to', ice: 'Go to', camp: 'Go to', peak: 'Climb', biome: 'Go to', shore: 'New! Go to', site: 'Go to',
  chest: 'Open', crystal: 'Take', coin: 'Take', bag: 'Get back', meteor: 'Go to', bot: 'Zap', player: 'Meet', boss: 'Fight',
};
export const pillText = (t: Pick<Target, 'kind' | 'label'>) => VERB[t.kind] ? `${VERB[t.kind]}: ${t.label}` : t.label;

/** The mission card says this while there is nothing to point at (no marker): how to go on, in simple words. */
const TIPS: Record<string, string> = {
  chest: 'No chest near you. Walk to a new place.',
  crystal: 'No crystal near you. Walk to a new place.',
  meteor: 'Wait a little. A meteor falls every few minutes.',
  boss: 'Wait for the giant meteor. Play on until it comes.',
  survive_night: 'Stay near the plaza or your base until the sun comes up.',
  kill_shadow: 'They come out at night. Wait for the dark.',
  super: 'Zap monsters to fill the SUPER bar. Then press 1.',
  build_solar: 'You can build here! Press C, pick the Solar Panel, click.',
  build_oxygen: 'Stand near your Solar Panel. Press C, pick the Oxygen Generator, click.',
  build_any: 'Press C, pick a building, click.',
  panel_load: 'Press C: the ⚡ line shows how many watts are left.',
  night_machines: 'Press C and build a Battery near your Solar Panel.',
  night_watts: 'Press C and build a Battery near your Solar Panel.',
  stage_done: 'The 🚀 card above shows what to build next.',
  highfive: 'Find a scout or a friendly crew. Stand close and press V.',
  tune: 'Stand next to your machine and press E.',
  magma_crystal: 'All taken here. New ones grow soon.', ice_crystal: 'All taken here. New ones grow soon.',
};
/** `near`: I stand at the marked shop or Institute, so the marker is gone. */
export function missionTip(ev: string, near: boolean): string {
  if (near) return DOOR_TIPS[ev] ?? '';
  return TIPS[ev] ?? (ev.startsWith('kill_') ? 'None near you now. Walk around, they come back.' : '');
}
const DOOR_TIPS: Record<string, string> = {
  build_solar: 'Press C, pick the Solar Panel, click.',
  deposit: 'Press E and open the Vault.', buy: 'Press E to open the shop.', upgrade: 'Press E.',
  study: 'Press E to go in.', research: 'Press E to go in. Pick a lab and a topic.', solve: 'Press E to go in.', review: 'Press E to go in.',
};
/** Missions about the colony: only then the 🚀 card is open; otherwise it is one line with the bar. */
export const COLONY_EVENTS: ReadonlySet<string> = new Set(['build_solar', 'build_oxygen', 'build_any', 'stage_done', 'panel_load', 'night_machines', 'night_watts', 'perfect_greenhouse']);

/** 'Power Up': the nearest place on a ring around the plaza where a Solar Panel can stand; null = right here is fine (or no place is free). */
export function buildSpot(me: Pt, mods: Iterable<Placed>, camps: Pt[]): Pt | null {
  const all = [...mods], free = (x: number, z: number) => placementError('solar', x, z, all, camps) === null;
  if (Math.hypot(me.x, me.z) >= 32 && free(me.x, me.z)) return null; // a few steps away from the plaza, so the panel in front of me fits in any direction
  const ring: Pt[] = [];
  for (const r of [36, 40, 44]) for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; ring.push({ x: Math.cos(a) * r, z: Math.sin(a) * r }); }
  return nearest(me, ring, Infinity, p => free(p.x, p.z));
}

/** Closer than this = "you are there", the marker hides. */
export const ARRIVED = 6;
/** Mission things (chests, bots) further than this are not worth a marker. */
const FAR = 160;
/** My lost coin bag: nearer than this the marker shows it at any time, farther away only for the first BAG_FRESH seconds. */
export const BAG_NEAR = 40, BAG_FRESH = 90;
/** In a siege: this close to the base the marker shows the nearest siege monster, farther away it shows the base. */
export const SIEGE_NEAR = 40;
const SIEGE_KIND = (k: number) => k === BotKind.Mite || k === BotKind.Brute || k === BotKind.Queen;

function nearest<T extends Pt>(me: Pt, list: T[] | undefined, max = Infinity, ok: (p: T) => boolean = () => true): T | null {
  let best: T | null = null, bd = max;
  for (const p of list ?? []) { if (!ok(p)) continue; const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < bd) { bd = d; best = p; } }
  return best;
}

const KILL: Record<string, (k: number) => boolean> = {
  kill_any: k => k !== BotKind.Overlord,
  kill_zip: k => k === BotKind.Zip,
  kill_rocko: k => k === BotKind.Rocko,
  kill_ember: k => k === BotKind.Ember,
  kill_yeti: k => k === BotKind.Yeti,
};

/** Pick the one thing to point at, by priority: danger first, then the story mission. */
export function pickObjective(o: ObjInput): Target | null {
  if (o.planet === 2) return null; // 🧸 Toy Moon is small and calm
  if (o.peace) o = { ...o, siege: null, alarm: null, boss: null, bots: [] };
  if (o.siege) {
    const b = Math.hypot(o.siege.x - o.me.x, o.siege.z - o.me.z) < SIEGE_NEAR ? nearest(o.me, o.bots, Infinity, p => SIEGE_KIND(p.kind) && Math.hypot(p.x - o.siege!.x, p.z - o.siege!.z) < SIEGE_NEAR * 2) : null;
    if (b) return { x: b.x, z: b.z, label: 'Zap this monster!', icon: '👾', kind: 'siege', color: 0xc8ff3a };
    return { ...o.siege, label: 'Defend the base!', icon: '☠️', kind: 'siege', color: 0xc8ff3a };
  }
  if (o.alarm) return { ...o.alarm, label: 'Base under attack', icon: '🚨', kind: 'alarm', color: 0xff2a4a };
  if (o.ship) return { x: o.ship.x, z: o.ship.z, label: 'Your ship is landing!', icon: '🚀', kind: 'ship', color: 0xffd23a };
  // 👜 right after the knock-out, or when I walk past it: otherwise the mission keeps the marker (the bag stays on the map)
  if (o.bag && (o.bag.fresh || Math.hypot(o.bag.x - o.me.x, o.bag.z - o.me.z) < BAG_NEAR)) return { x: o.bag.x, z: o.bag.z, label: `Your coins (${o.bag.value})`, icon: '👜', kind: 'bag', color: 0xffd23a };
  if (o.planet !== 0) return null;
  // the boss is for players who are ready for it: a new scout and the shop / lab step of the tutorial keep their own goal
  if (o.boss && !o.guide && (!o.newScout || o.ev === 'boss')) return { ...o.boss, label: 'Meteor Overlord', icon: '☄️', kind: 'boss', color: 0xff2a10 };
  if (o.guide) return missionTarget(o, o.guide === 'shop' ? 'deposit' : 'study');
  const ev = o.ev ?? '';
  const t = missionTarget(o, ev);
  if (t) return t;
  if (o.meteor) return { ...o.meteor, label: 'Fallen meteor', icon: '☄️', kind: 'meteor', color: 0xff7a2a };
  // 🐚 nothing else to point at: invite to the new island (until the first visit). Not while the mission card says what to do right here
  // ("You can build here! Press C"): a marker hides that line and would lead the child away.
  if (o.shore && !TIPS[ev]) return { x: o.shore.x, z: o.shore.z, label: 'Tide Shore', icon: '🐚', kind: 'shore', color: 0x7fe8d8 };
  return null;
}

function missionTarget(o: ObjInput, ev: string): Target | null {
  const gold = 0xffd23a;
  switch (ev) {
    case 'upgrade': if (o.needLab) return missionTarget(o, 'research'); return missionTarget(o, 'buy');
    case 'buy': case 'deposit': return { ...SHOP_POS, label: ev === 'deposit' ? 'Vault (Levi Shop)' : 'Levi Shop', icon: '🛒', kind: 'shop', color: 0x38e0ff };
    case 'study': case 'research': return { ...LAB_DOOR, label: 'Molly Institute', icon: '🔬', kind: 'lab', color: 0xff5fd8 };
    case 'volcano_rim': return { x: VOLCANO.x, z: VOLCANO.z, label: 'Volcano rim', icon: '🌋', kind: 'volcano', color: 0xff6a20 };
    // a crystal inside the zone, not its middle: the middle of the volcano is lava
    case 'magma_crystal': case 'ice_crystal': {
      const zone = ev === 'magma_crystal' ? VOLCANO : ICE, inZone = (p: Pt) => Math.hypot(p.x - zone.x, p.z - zone.z) < zone.r;
      const c = nearest(o.me, o.crystals, Infinity, inZone);
      if (!c && inZone(o.me)) return null; // all taken: new ones grow soon
      const at = c ?? zone;
      return ev === 'magma_crystal' ? { x: at.x, z: at.z, label: c ? 'Magma crystal' : 'Volcano', icon: '🌋', kind: 'volcano', color: 0xff6a20 } : { x: at.x, z: at.z, label: c ? 'Ice crystal' : 'Ice Caves', icon: '❄️', kind: 'ice', color: 0x9fe8ff };
    }
    // pack monsters live in the danger zones: the nearest one there, or the zone while none is in sight
    case 'kill_ember': case 'kill_yeti': {
      const fire = ev === 'kill_ember', zone = fire ? VOLCANO : ICE, inZone = (p: Pt) => Math.hypot(p.x - zone.x, p.z - zone.z) < zone.r;
      const b = nearest(o.me, o.bots, FAR, p => KILL[ev](p.kind));
      if (!b && inZone(o.me)) return null; // none left near: a pack comes back soon
      const at = b ?? zone;
      return fire ? { x: at.x, z: at.z, label: b ? 'Ember' : 'Volcano', icon: '🌋', kind: 'volcano', color: 0xff6a20 } : { x: at.x, z: at.z, label: b ? 'Yeti' : 'Ice Caves', icon: '❄️', kind: 'ice', color: 0x9fe8ff };
    }
    case 'build_solar': return o.site ? { ...o.site, label: 'A good place to build', icon: '☀️', kind: 'site', color: 0xffd23a } : null;
    case 'meteor': return o.meteor ? { ...o.meteor, label: 'Fallen meteor', icon: '☄️', kind: 'meteor', color: 0xff7a2a } : null;
    case 'boss': return o.meteor ? { ...o.meteor, label: 'Overlord meteor', icon: '☄️', kind: 'meteor', color: 0xff2a10 } : null;
    case 'coin': { const c = nearest(o.me, o.coins, FAR); return c ? { x: c.x, z: c.z, label: 'Levi Coin', icon: '🪙', kind: 'coin', color: gold } : null; }
    case 'chest': { const c = nearest(o.me, o.chests, FAR); return c ? { x: c.x, z: c.z, label: 'Treasure chest', icon: '🧰', kind: 'chest', color: gold } : null; }
    case 'crystal': { const c = nearest(o.me, o.crystals, FAR); return c ? { x: c.x, z: c.z, label: 'Star Crystal', icon: '💎', kind: 'crystal', color: 0xff5fd8 } : null; }
    case 'kill_any': case 'kill_zip': case 'kill_rocko': {
      const b = nearest(o.me, o.bots, FAR, p => (o.newScout && ev === 'kill_any' ? p.kind === BotKind.Gloop : KILL[ev](p.kind))); // a first fight: a slow Gloop, never a stone Rocko
      return b ? { x: b.x, z: b.z, label: ev === 'kill_zip' ? 'Zipbot' : ev === 'kill_rocko' ? 'Rocko' : b.kind === BotKind.Gloop ? 'Gloop' : 'Bot', icon: '👾', kind: 'bot', color: 0xff4f6a } : null;
    }
    case 'gift': case 'befriend': { const c = nearest(o.me, o.camps); return c ? { x: c.x, z: c.z, label: 'Crew camp', icon: '⛺', kind: 'camp', color: 0x5cff9d } : null; }
    case 'highfive': { const p = nearest(o.me, o.players, FAR); return p ? { x: p.x, z: p.z, label: 'A friend', icon: '✋', kind: 'player', color: 0xffffff } : null; }
    case 'summit': { const p = nearest(o.me, o.peaks); return p ? { x: p.x, z: p.z, label: 'Mountain top', icon: '🏔️', kind: 'peak', color: 0xe8f0ff } : null; }
    case 'biome_new': {
      const seen = o.seen ?? [];
      const p = nearest(o.me, o.biomes, Infinity, q => q.b <= 2 && !seen.includes(q.b));
      return p ? { x: p.x, z: p.z, label: o.biomeNames?.[p.b] ?? 'New area', icon: '🧭', kind: 'biome', color: 0x5cff9d } : null;
    }
  }
  return null;
}

/** Screen arrow angle (radians, clockwise from "up") for a target, given the camera yaw (forward = sin/cos yaw). */
export function arrowAngle(me: Pt, t: Pt, camYaw: number) {
  const a = Math.atan2(t.x - me.x, t.z - me.z) - camYaw;
  return -Math.atan2(Math.sin(a), Math.cos(a));
}
