// World system: 🌋❄️ danger-zone monster packs — they hunt together, pay ×3, and a wiped pack drops a bag of coins.
import { DANGER, PACK_ALERT, PACK_RESPAWN, ZONE_HP_MUL, packMemberSpot, type DangerZone } from '../../shared/danger';
import { ItemKind, LifeState } from '../../shared/protocol';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import { isSpawnable } from '../../shared/world';
import { BOT_DEF, rand, type Bot, type Player } from './common';

const HP_MUL = Number(process.env.LEO_ZONE_HP_MUL ?? ZONE_HP_MUL); // tests can make packs weak
/** seconds without a hunt and without a player near until the killed members of a partly killed pack come back */
const REFILL = Number(process.env.LEO_PACK_REFILL ?? 180), REFILL_CLEAR = 50;
const RESPAWN = Number(process.env.LEO_PACK_RESPAWN ?? PACK_RESPAWN);

export interface Pack { id: number; zone: DangerZone; x: number; z: number; members: Bot[]; alertUntil: number; target: number; respawnAt: number; /** when the killed members of a partly killed pack come back (it is quiet) */ refillAt?: number }

function revive(P: Pack, b: Bot) {
  const at = packMemberSpot(P, !!b.leader);
  b.alive = true; b.hp = b.maxHp; b.x = b.homeX = at.x; b.z = b.homeZ = at.z; b.lastHp = b.hp; b.vx = b.vz = 0;
}

function spawnPacks(this: World) {
  for (const zone of Object.keys(DANGER) as DangerZone[]) {
    const D = DANGER[zone];
    for (let k = 0; k < D.packs; k++) {
      // spread the packs around the zone (one per sector), not all in one heap
      let home = this.zoneSpot(D.at, D.minR, D.maxR);
      for (let tries = 0; tries < 30; tries++) {
        const a = ((k + rand(0.15, 0.85)) / D.packs) * Math.PI * 2, r = rand(D.minR, D.maxR);
        const c = this.zoneSpot({ x: D.at.x + Math.cos(a) * r, z: D.at.z + Math.sin(a) * r, r: 6 }, 0, 6);
        if (Math.hypot(c.x - D.at.x, c.z - D.at.z) < D.maxR + 4 && isSpawnable(c.x, c.z)) { home = c; break; } // zoneSpot's fallback is not checked
      }
      const pack: Pack = { id: this.packs.length + 1, zone, x: home.x, z: home.z, members: [], alertUntil: 0, target: 0, respawnAt: 0 };
      const add = (kind: typeof D.leader, leader: boolean) => {
        const at = packMemberSpot(home, leader); // on dry ground, never in the water
        const b = this.addBot(kind, at.x, at.z);
        b.zone = zone; b.pack = pack.id; b.leader = leader;
        b.hp = b.maxHp = Math.max(1, Math.round(BOT_DEF[kind].hp * HP_MUL));
        pack.members.push(b);
      };
      add(D.leader, true);
      for (let i = 0; i < D.members; i++) add(D.member, false);
      this.packs.push(pack);
    }
  }
}

/** Each tick: notice hits, spread the alarm through the pack, bring wiped packs back. Returns nothing; bots read pack state. */
function tickPacks(this: World, alive: Player[]) {
  const t = this.time;
  for (const P of this.packs) {
    const living = P.members.filter(b => b.alive);
    if (!living.length) {
      if (!P.respawnAt) P.respawnAt = t + RESPAWN;
      if (t >= P.respawnAt && !process.env.LEO_NO_BOTS) {
        P.respawnAt = 0; P.alertUntil = 0;
        for (const b of P.members) revive(P, b);
        this.broadcast({ t: 'poof', x: P.x, y: 1, z: P.z, color: P.zone === 'ice' ? 0x9fe8ff : 0xff5a14 });
      }
      P.refillAt = undefined;
      continue;
    }
    // a partly killed pack fills up again when it is quiet (a killed Yeti must not stay away because its friends live on)
    if (living.length < P.members.length && P.alertUntil <= t && ![...this.players.values()].some(p => Math.hypot(p.x - P.x, p.z - P.z) < REFILL_CLEAR)) {
      P.refillAt ??= t + REFILL;
      if (t >= P.refillAt && !process.env.LEO_NO_BOTS) { P.refillAt = undefined; for (const b of P.members) if (!b.alive) revive(P, b); continue; }
    } else P.refillAt = undefined;
    // a hit on any member (zap, Super, turret, pet…) or a member seeing a player alerts the whole pack
    let hitBy = 0;
    for (const b of living) {
      if (b.lastHp !== undefined && b.hp < b.lastHp) {
        let best = 0, bd = 30;
        for (const p of alive) { const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < bd) { bd = d; best = p.id; } }
        hitBy = best || hitBy;
      }
      b.lastHp = b.hp;
    }
    if (hitBy) { P.target = hitBy; P.alertUntil = t + PACK_ALERT; }
    if (P.alertUntil > t) {
      const tp = this.players.get(P.target);
      if (!tp || tp.life !== LifeState.Alive || tp.studying || tp.profile.peace || Math.hypot(tp.x - P.x, tp.z - P.z) > DANGER[P.zone].maxR + 30) P.alertUntil = 0;
    }
  }
}

/** The player a pack member should hunt right now (the pack's target), or null. */
function packTarget(this: World, b: Bot): Player | null {
  if (!b.pack) return null;
  const P = this.packs[b.pack - 1];
  if (!P || P.alertUntil <= this.time) return null;
  const tp = this.players.get(P.target);
  if (tp && tp.cloakUntil > this.time) { P.alertUntil = 0; return null; } // 🫥 invisible: the pack lost them (it may see somebody else)
  return tp ?? null;
}
/** A member saw a player: the whole pack hunts them. A hunting pack turns to a player who is much nearer than its target. */
function alertPack(this: World, b: Bot, p: Player) {
  const P = b.pack ? this.packs[b.pack - 1] : undefined;
  if (!P) return;
  const cur = P.alertUntil > this.time ? this.players.get(P.target) : undefined;
  if (!cur || Math.hypot(p.x - b.x, p.z - b.z) < Math.hypot(cur.x - b.x, cur.z - b.z) / 2) P.target = p.id;
  P.alertUntil = this.time + PACK_ALERT;
}

/** The last member fell: a bag of coins for the hunters. */
function packMemberDied(this: World, b: Bot, by?: Player) {
  const P = b.pack ? this.packs[b.pack - 1] : undefined;
  if (!P || P.members.some(m => m.alive)) return;
  const D = DANGER[P.zone];
  this.dropItem(ItemKind.Bag, { x: b.x + 0.8, z: b.z + 0.8 }, D.bag);
  if (by) {
    this.send(by, { t: 'sys', text: `${P.zone === 'ice' ? '❄️' : '🌋'} You wiped out a whole ${D.name} pack! A bag of ${D.bag} coins dropped. It comes back in about a minute.` });
    this.metric(by, 'pack_clear', 1, P.zone);
  }
  log.event(`[pack] ${P.zone} pack ${P.id} wiped${by ? ` by ${ltag(by.profile.name)}` : ''}`);
}

/** Host: where the packs are and how many are alive. */
function adminPacks(this: World) {
  return this.packs.map(P => `${P.zone} #${P.id} at (${Math.round(P.x)}, ${Math.round(P.z)}): ${P.members.filter(b => b.alive).length}/${P.members.length} alive${P.alertUntil > this.time ? ' · HUNTING' : ''}${P.respawnAt ? ` · back in ${Math.max(0, Math.round(P.respawnAt - this.time))} s` : ''}`).join('\n') || 'No packs.';
}

declare module '../room' {
  interface World { packs: Pack[]; spawnPacks: typeof spawnPacks; tickPacks: typeof tickPacks; packTarget: typeof packTarget; alertPack: typeof alertPack; packMemberDied: typeof packMemberDied; adminPacks: typeof adminPacks }
}
export const dangerMethods = { adminPacks, spawnPacks, tickPacks, packTarget, alertPack, packMemberDied };
