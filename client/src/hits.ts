// What a hit looks and sounds like on this screen. The server has already decided the hit; nothing here is sent back.
import { nearestTarget, type Squash } from '../../shared/juice';
import { BotKind, type BotSnap, type NpcSnap } from '../../shared/protocol';
import { sfx } from './audio';
import { isCalm } from './calm';
import type { Avatar, BotView } from './models';

type BotEntry = { view: BotView; snap: BotSnap; hitAt?: number };
type NpcEntry = { av: Avatar; snap: NpcSnap; juice: Squash; hitAt?: number };
/** `puff`: the height where the server puts the poof of a beaten one (killBot, bossDefeated, hitNpc) */
type Body = { x: number; z: number; puff: number; heavy: boolean; juice: Squash; entry: BotEntry | NpcEntry };
/** A hit and the poof of a beaten monster arrive together, in either order. */
const TOGETHER_MS = 150;
/** How far a hit point may be from the place in the last snapshot, metres (a zap ends beside its target, not in it). */
const REACH = 2.5, REACH_HEAVY = 4.5;

export class Hits {
  private poofs: { x: number; y: number; z: number; at: number }[] = [];
  constructor(private bots: Map<number, BotEntry>, private npcs: Map<number, NpcEntry>, private me: { x: number; z: number }) {}

  private *bodies(): Generator<Body> {
    for (const e of this.bots.values()) if (e.snap[8] === 1) yield { x: e.snap[2], z: e.snap[4], puff: e.snap[3] + (e.snap[1] === BotKind.Overlord ? 3 : 0.8), heavy: e.view.heavy, juice: e.view.juice, entry: e };
    for (const e of this.npcs.values()) if (e.snap[10] === 1) yield { x: e.snap[3], z: e.snap[5], puff: e.snap[4] + 1, heavy: false, juice: e.juice, entry: e };
  }
  private near(x: number, z: number, reach: number, heavy = reach) { return nearestTarget(this.bodies(), x, z, b => ({ x: b.x, z: b.z, reach: b.heavy ? heavy : reach })); }
  /** The body this poof belongs to. The height tells a defeat from other poofs (the living boss makes one when it calls its helpers). */
  private fallen(p: { x: number; y: number; z: number }) { return nearestTarget(this.bodies(), p.x, p.z, b => Math.abs(b.puff - p.y) < 0.6 ? { x: b.x, z: b.z, reach: 1.5 } : null); }
  /** Far fights are quieter. */
  private volume(x: number, z: number) { return Math.max(0.15, 1 - Math.hypot(x - this.me.x, z - this.me.z) / 60); }

  private punch(b: Body, nx: number, nz: number, strength: number, mine: boolean) {
    b.entry.hitAt = performance.now();
    if ('view' in b.entry) b.entry.view.punch(nx, nz, strength, mine, isCalm());
    else { b.juice.hit(nx, nz, strength, mine, isCalm()); b.entry.av.flinch(); }
  }
  private defeat(b: Body) {
    if (b.juice.isDying) return;
    b.juice.defeat(); sfx.defeat(this.volume(b.x, b.z), b.heavy);
  }

  /** A zap that hit something. Returns true if it hit a monster or a raider (not a building or a player). */
  zap(from: number[], to: number[], mine: boolean, soft: boolean): boolean {
    const now = performance.now();
    // the poof of a kill comes just before its zap and stands exactly on the victim: in a pack it is a better guide than the end of the beam
    const i = this.poofs.findIndex(p => now - p.at < TOGETHER_MS && Math.hypot(p.x - to[0], p.z - to[2]) < REACH_HEAVY && this.fallen(p));
    const dead = i >= 0 ? this.fallen(this.poofs.splice(i, 1)[0]) : null;
    const b = dead ?? this.near(to[0], to[2], REACH, REACH_HEAVY);
    sfx.hitBot(mine ? 1 : this.volume(to[0], to[2]));
    if (!b) return false;
    const dx = to[0] - from[0], dz = to[2] - from[2], d = Math.hypot(dx, dz) || 1;
    this.punch(b, dx / d, dz / d, soft ? 0.5 : 1, mine);
    if (dead) this.defeat(dead);
    return true;
  }
  /** The SUPER shockwave pushes everybody around the player. */
  wave(x: number, z: number, radius: number, mine: boolean) {
    for (const b of this.bodies()) {
      const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz);
      if (d < radius) this.punch(b, dx / (d || 1), dz / (d || 1), 1.3, mine);
    }
  }
  /** Any poof. Only one on a body that was just hit is a defeat: the others are buildings, teleports, the end of a siege. */
  poof(x: number, y: number, z: number) {
    const now = performance.now(), p = { x, y, z, at: now }, b = this.fallen(p);
    this.poofs = this.poofs.filter(o => now - o.at < TOGETHER_MS);
    if (b && now - (b.entry.hitAt ?? -1e9) < TOGETHER_MS) this.defeat(b); else this.poofs.push(p);
  }
}
