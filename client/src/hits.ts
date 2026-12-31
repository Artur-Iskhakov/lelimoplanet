// What a hit looks and sounds like on this screen. The server has already decided the hit; nothing here is sent back.
import { nearestTarget, type Squash } from '../../shared/juice';
import type { BotSnap, NpcSnap } from '../../shared/protocol';
import { sfx } from './audio';
import { isCalm } from './calm';
import type { Avatar, BotView } from './models';

type BotEntry = { view: BotView; snap: BotSnap; hitAt?: number };
type NpcEntry = { av: Avatar; snap: NpcSnap; juice: Squash; hitAt?: number };
type Body = { x: number; z: number; heavy: boolean; juice: Squash; entry: BotEntry | NpcEntry };
/** A hit and the poof of a beaten monster arrive together, in either order. */
const TOGETHER_MS = 150;
/** How far a hit point may be from the place in the last snapshot, metres (a zap ends beside its target, not in it). */
const REACH = 2.5, REACH_HEAVY = 4.5;

export class Hits {
  private poofs: { x: number; z: number; at: number }[] = [];
  constructor(private bots: Map<number, BotEntry>, private npcs: Map<number, NpcEntry>, private me: { x: number; z: number }) {}

  private *bodies(): Generator<Body> {
    for (const e of this.bots.values()) if (e.snap[8] === 1) yield { x: e.snap[2], z: e.snap[4], heavy: e.view.heavy, juice: e.view.juice, entry: e };
    for (const e of this.npcs.values()) if (e.snap[10] === 1) yield { x: e.snap[3], z: e.snap[5], heavy: false, juice: e.juice, entry: e };
  }
  private near(x: number, z: number, reach: number, heavy = reach) { return nearestTarget(this.bodies(), x, z, b => ({ x: b.x, z: b.z, reach: b.heavy ? heavy : reach })); }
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
    const b = this.near(to[0], to[2], REACH, REACH_HEAVY);
    sfx.hitBot(mine ? 1 : this.volume(to[0], to[2]));
    if (!b) return false;
    const dx = to[0] - from[0], dz = to[2] - from[2], d = Math.hypot(dx, dz) || 1, now = performance.now();
    this.punch(b, dx / d, dz / d, soft ? 0.5 : 1, mine);
    if (this.poofs.some(p => now - p.at < TOGETHER_MS && Math.hypot(p.x - b.x, p.z - b.z) < 1.5)) this.defeat(b);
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
  poof(x: number, z: number) {
    const now = performance.now();
    this.poofs = this.poofs.filter(p => now - p.at < TOGETHER_MS); this.poofs.push({ x, z, at: now });
    const b = this.near(x, z, 1.5);
    if (b && now - (b.entry.hitAt ?? -1e9) < TOGETHER_MS) this.defeat(b);
  }
}
