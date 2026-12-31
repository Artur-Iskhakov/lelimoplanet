// 🎯 GTA-style objective marker: where should I go right now?
// Pure picker (client draws the beam, compass and minimap marker; tests check the choice).
import { SHOP_POS, LAB_DOOR, VOLCANO, ICE } from './config';
import { BotKind } from './protocol';

export type TargetKind = 'siege' | 'alarm' | 'boss' | 'meteor' | 'shop' | 'lab' | 'volcano' | 'ice' | 'chest' | 'crystal' | 'bot' | 'camp' | 'peak' | 'biome' | 'player' | 'coin' | 'shore';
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
  siege?: Pt | null;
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
}

/** Closer than this = "you are there", the marker hides. */
export const ARRIVED = 6;
/** Mission things (chests, bots) further than this are not worth a marker. */
const FAR = 160;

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
  if (o.siege) return { ...o.siege, label: 'Defend the base!', icon: '☠️', kind: 'siege', color: 0xc8ff3a };
  if (o.alarm) return { ...o.alarm, label: 'Base under attack', icon: '🚨', kind: 'alarm', color: 0xff2a4a };
  if (o.planet !== 0) return null;
  if (o.boss) return { ...o.boss, label: 'Meteor Overlord', icon: '☄️', kind: 'boss', color: 0xff2a10 };
  if (o.guide) return missionTarget(o, o.guide === 'shop' ? 'deposit' : 'study');
  const ev = o.ev ?? '';
  const t = missionTarget(o, ev);
  if (t) return t;
  if (o.meteor) return { ...o.meteor, label: 'Fallen meteor', icon: '☄️', kind: 'meteor', color: 0xff7a2a };
  // 🐚 nothing else to point at: invite to the new island (until the first visit)
  if (o.shore) return { x: o.shore.x, z: o.shore.z, label: 'Tide Shore', icon: '🐚', kind: 'shore', color: 0x7fe8d8 };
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
    case 'meteor': return o.meteor ? { ...o.meteor, label: 'Fallen meteor', icon: '☄️', kind: 'meteor', color: 0xff7a2a } : null;
    case 'boss': return o.meteor ? { ...o.meteor, label: 'Overlord meteor', icon: '☄️', kind: 'meteor', color: 0xff2a10 } : null;
    case 'coin': { const c = nearest(o.me, o.coins, FAR); return c ? { x: c.x, z: c.z, label: 'Levi Coin', icon: '🪙', kind: 'coin', color: gold } : null; }
    case 'chest': { const c = nearest(o.me, o.chests, FAR); return c ? { x: c.x, z: c.z, label: 'Treasure chest', icon: '🧰', kind: 'chest', color: gold } : null; }
    case 'crystal': { const c = nearest(o.me, o.crystals, FAR); return c ? { x: c.x, z: c.z, label: 'Star Crystal', icon: '💎', kind: 'crystal', color: 0xff5fd8 } : null; }
    case 'kill_any': case 'kill_zip': case 'kill_rocko': {
      const b = nearest(o.me, o.bots, FAR, p => KILL[ev](p.kind));
      return b ? { x: b.x, z: b.z, label: ev === 'kill_zip' ? 'Zipbot' : ev === 'kill_rocko' ? 'Rocko' : 'Bot', icon: '👾', kind: 'bot', color: 0xff4f6a } : null;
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
