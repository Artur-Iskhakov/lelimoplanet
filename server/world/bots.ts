// World system: bots (methods of World, split out of room.ts)
import { ISLAND_RADIUS, SAFE_RADIUS, VOLCANO } from '../../shared/config';
import { BOSS } from '../../shared/siege';
import { inBounds, onNova } from '../../shared/planets';
import { heightAt, isIce } from '../../shared/terrain';
import { resolveCollision, } from '../../shared/world';
import { isNewScout } from '../../shared/missions';
import { BotKind, ItemKind, LifeState, } from '../../shared/protocol';
import type { World } from '../room';
import { DANGER, ZONE_SIGHT_MUL, zoneDrop } from '../../shared/danger';
import { DT, rand, r2, inSafe, BOT_DEF, type Player, type Bot, type Item } from './common';

// ---------- helpers ----------
function addBot(this: World, kind: BotKind, hx: number, hz: number, temp = false) {
  const d = BOT_DEF[kind];
  const b: Bot = { id: this.nextBotId++, kind, x: hx, y: heightAt(hx, hz), z: hz, yaw: 0, homeX: hx, homeZ: hz, hp: d.hp, maxHp: d.hp,
    alive: true, respawnAt: 0, tx: hx, tz: hz, retargetAt: 0, attackReadyAt: 0, windupUntil: 0, windTarget: 0, carrying: 0, vx: 0, vz: 0, frozenUntil: 0, temp };
  if (process.env.LEO_NO_BOTS && kind !== BotKind.Overlord) { b.alive = false; b.respawnAt = Infinity; } // quiet world for tests
  this.bots.push(b);
  return b;
}

const YETI_THAW = 5;
// ---------- boss: Meteor Overlord ----------
/** Boss hearts for `n` fighting players (peaceful ones are not counted): one player meets a smaller boss. */
export const bossHp = (n: number) => (n >= 2 ? BOSS.hpTeam + BOSS.hpEach * n : BOSS.hpSolo);
function updateBoss(this: World) {
  const t = this.time;
  if (!this.boss) {
    if (t < this.nextBossAt || !this.players.size) return;
    if (this.siege) { this.nextBossAt = t + 60; return; } // one big event at a time
    // 🐣🌿 it does not come while everybody online is a new scout or peaceful (LEO_BOSS_AT, for tests, calls it anyway)
    if (process.env.LEO_BOSS_AT === undefined && ![...this.players.values()].some(p => !p.profile.peace && !isNewScout(p.profile.mission))) { this.nextBossAt = t + BOSS.recheck; return; }
    const s = this.randomSpot(BOSS.landMin, 110);
    this.boss = { bot: null, x: s.x, z: s.z, arriveAt: t + 12, leaveAt: t + 12 + 420, nextRain: 0, nextSummon: 0 };
    this.broadcast({ t: 'boss', state: 'incoming', x: r2(s.x), y: r2(heightAt(s.x, s.z)), z: r2(s.z), eta: 12 });
    this.sys('☄️☄️ A GIANT METEOR is coming… something is inside! Gather your friends!');
    return;
  }
  const B = this.boss;
  if (!B.bot) {
    if (t < B.arriveAt) return;
    const bot = this.addBot(BotKind.Overlord, B.x, B.z, true);
    bot.hp = bot.maxHp = bossHp([...this.players.values()].filter(p => !p.profile.peace).length);
    B.bot = bot; B.nextRain = t + 6; B.nextSummon = t + 15;
    for (const p of this.players.values()) { const d = Math.hypot(p.x - B.x, p.z - B.z); if (d < 10) this.hurt(p, 1, ((p.x - B.x) / (d || 1)) * 18, ((p.z - B.z) / (d || 1)) * 18, undefined, B); }
    this.broadcast({ t: 'boss', state: 'arrived', x: r2(B.x), y: r2(heightAt(B.x, B.z)), z: r2(B.z), hp: bot.hp, maxHp: bot.maxHp });
    this.sys('👹 The METEOR OVERLORD has landed! Team up and zap it!');
    return;
  }
  const b = B.bot;
  if (!b.alive) return;
  if (t > B.leaveAt) {
    this.broadcast({ t: 'poof', x: b.x, y: b.y + 3, z: b.z, color: 0xff5a10 });
    this.bots = this.bots.filter(x => x !== b);
    this.broadcast({ t: 'boss', state: 'left', x: r2(b.x), y: r2(b.y), z: r2(b.z) });
    this.sys('The Meteor Overlord flew away… It will be back.');
    this.boss = null; this.nextBossAt = t + rand(1200, 1800);
    return;
  }
  // meteor rain on players near the boss
  if (t >= B.nextRain) {
    B.nextRain = t + 7;
    const list: [number, number, number, number][] = [];
    for (const p of this.players.values()) {
      if (p.life !== LifeState.Alive || p.profile.peace || Math.hypot(p.x - b.x, p.z - b.z) > 45) continue;
      for (let k = 0; k < 3; k++) {
        const x = p.x + rand(-4, 4), z = p.z + rand(-4, 4), delay = 1.6 + k * 0.5;
        list.push([r2(x), r2(Math.max(heightAt(x, z), 0)), r2(z), r2(delay)]);
        this.bombs.push({ x, z, at: t + delay });
      }
    }
    if (list.length) this.broadcast({ t: 'erupt', bombs: list });
  }
  // summon shadow minions
  if (t >= B.nextSummon) {
    B.nextSummon = t + 25;
    for (let k = 0; k < 3; k++) { const a = Math.random() * 6.28; this.addBot(BotKind.Shadow, b.x + Math.cos(a) * 5, b.z + Math.sin(a) * 5, true); }
    this.broadcast({ t: 'poof', x: b.x, y: b.y + 2, z: b.z, color: 0xb04fff });
  }
}

function bossDefeated(this: World, b: Bot) {
  b.alive = false;
  this.bots = this.bots.filter(x => x !== b);
  this.broadcast({ t: 'poof', x: b.x, y: b.y + 3, z: b.z, color: 0xff5a10 });
  this.broadcast({ t: 'boss', state: 'defeated', x: r2(b.x), y: r2(b.y), z: r2(b.z) });
  for (let k = 0; k < 3; k++) this.dropItem(ItemKind.Diamond, { x: b.x + rand(-3, 3), z: b.z + rand(-3, 3) }, undefined, false, true);
  this.scatterCoins(b.x, b.z, 40, 1, true); // boss loot: the cap never takes it
  // stag hunt: the big prize grows with every hunter who joined (+25% each, up to ×2)
  // (hunters counted by network address, so extra accounts on one computer don't raise it; only hunters get the bonus)
  const hunterList = [...(b.hurtBy ?? [])].map(k => this.findOnline(k)).filter((x): x is Player => !!x);
  const hunters = Math.max(1, new Set(hunterList.map(p => p.ip)).size);
  const bonus = Math.min(2, 1 + 0.25 * (hunters - 1)), prize = Math.round(50 * bonus);
  for (const p of this.players.values()) {
    const hunted = !!b.hurtBy?.has(p.profile.name.toLowerCase());
    if (!hunted && Math.hypot(p.x - b.x, p.z - b.z) > 60) continue;
    const got = hunted ? prize : 50;
    p.profile.coins += got;
    this.send(p, { t: 'gain', amount: got, x: p.x, y: p.y + 2.5, z: p.z, what: 'OVERLORD DEFEATED' });
    this.event(p, 'boss'); this.sendYou(p);
  }
  this.sys(`🏆 The METEOR OVERLORD is defeated! 3 Diamond Levi Coins dropped! 🦌 Stag hunt: ${hunters} hunter${hunters === 1 ? '' : 's'} → prize ×${bonus} (${prize} coins each). The big prize needs a team!`);
  this.boss = null; this.nextBossAt = this.time + rand(1500, 2100);
  this.store.markDirty();
}

function killBot(this: World, b: Bot, by?: Player) {
  const d = BOT_DEF[b.kind];
  if (b.kind === BotKind.Overlord) return this.bossDefeated(b);
  b.alive = false; b.respawnAt = this.time + (b.temp ? 1e9 : b.zone ? Infinity : 20); // 🌋❄️ pack monsters come back as a pack
  this.broadcast({ t: 'poof', x: b.x, y: b.y + 0.8, z: b.z, color: d.color });
  if (b.zone) { const [n, v] = zoneDrop(d.drop); this.scatterCoins(b.x, b.z, n, v); if (b.carrying) this.scatterCoins(b.x, b.z, b.carrying); }
  else this.scatterCoins(b.x, b.z, d.drop + b.carrying);
  if (b.kind === BotKind.Rocko) this.dropItem(ItemKind.Crystal, { x: b.x + 1, z: b.z + 1 }, b.zone === 'volcano' ? 15 : undefined);
  b.carrying = 0;
  if (by) { by.profile.stats.bots++; this.event(by, d.ev); }
  if (b.zone) this.packMemberDied(b, by);
}

/** 🐣 New scouts (before the Night Watch mission): ONE ordinary monster at a time, it sees them from nearer, winds up longer and rests longer.
 *  Danger zones, sieges and the boss stay as hard as for everyone. */
export const EASY = { sight: 0.5, wind: 2, rest: 2.4 };
const ordinary = (b: Bot) => !b.zone && !b.siege && b.kind !== BotKind.Zip && b.kind !== BotKind.Overlord;
const sees = (b: Bot, p: Player, nightMul: number) => Math.hypot(p.x - b.x, p.z - b.z) < BOT_DEF[b.kind].sight * nightMul * EASY.sight;
function pickHunters(this: World, alive: Player[], nightMul: number) {
  for (const p of alive) {
    if (!isNewScout(p.profile.mission)) { p.hunter = undefined; continue; }
    let best: Bot | undefined, bd = Infinity;
    for (const b of this.bots) {
      if (!b.alive || !ordinary(b) || !sees(b, p, nightMul)) continue;
      if (b.id === p.hunter) { best = b; break; } // the same monster keeps hunting: no taking turns
      const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < bd) { bd = d; best = b; }
    }
    p.hunter = best?.id;
  }
}

/** Frozen lakes lie at 0.15 m, the dry-land limit is 0.25 m: monsters may walk on ice, but not into the sea around it. */
export const ICE_FLOOR = 0.1;
/** No monster goes into the volcano's crater (m from its middle). */
export const CRATER_R = 11;
/** A step along the crater's edge (`step` metres), the shorter way round to the goal. */
export function aroundCrater(x: number, z: number, gx: number, gz: number, step: number): [number, number] {
  const a = Math.atan2(z - VOLCANO.z, x - VOLCANO.x), d = Math.atan2(gz - VOLCANO.z, gx - VOLCANO.x) - a, s = step / CRATER_R;
  const b = a + Math.max(-s, Math.min(s, Math.atan2(Math.sin(d), Math.cos(d)))), R = CRATER_R + 0.05;
  return [VOLCANO.x + Math.cos(b) * R, VOLCANO.z + Math.sin(b) * R];
}

function tickBots(this: World) {
  const t = this.time;
  const nightMul = this.night ? 1.3 : 1;
  const alive = [...this.players.values()].filter(p => p.life === LifeState.Alive && p.cloakUntil <= t && !p.studying && !p.profile.peace && !this.answeringCall(p)); // 🌿📻 peaceful players are nobody's target
  const coins = [...this.items.values()].filter(i => i.kind === ItemKind.Coin);
  const scale = 1 + Math.max(0, this.players.size - 2) * 0.15;
  this.tickPacks(alive);
  pickHunters.call(this, alive, nightMul);
  for (const b of this.bots) {
    const d = BOT_DEF[b.kind];
    if (!b.alive) {
      if (t >= b.respawnAt && !b.zone) { b.alive = true; b.hp = b.maxHp = Math.round(d.hp * scale); b.x = b.homeX; b.z = b.homeZ; }
      continue;
    }
    if (b.frozenUntil > t) continue;
    let target: Player | null = null, td = Infinity;
    for (const p of alive) { if (ordinary(b) && isNewScout(p.profile.mission) && p.hunter !== b.id) continue; const dd = Math.hypot(p.x - b.x, p.z - b.z); if (dd < td) { td = dd; target = p; } }
    const homeD = Math.hypot(b.x - b.homeX, b.z - b.homeZ);
    let speed: number = d.speed;
    let gx = b.tx, gz = b.tz;

    // attack wind-up (players can see it and dodge)
    if (b.windupUntil) {
      if (t >= b.windupUntil) {
        b.windupUntil = 0;
        const tp = this.players.get(b.windTarget);
        if (tp && tp.life === LifeState.Alive) {
          const dd = Math.hypot(tp.x - b.x, tp.z - b.z);
          if (dd < d.reach * 1.35) {
            const nx = (tp.x - b.x) / (dd || 1), nz = (tp.z - b.z) / (dd || 1);
            const kb = b.kind === BotKind.Overlord ? 22 : b.kind === BotKind.Rocko || b.kind === BotKind.Yeti ? 16 : 9;
            const before = tp.hearts;
            this.hurt(tp, d.dmg, nx * kb, nz * kb, undefined, b);
            // ❄️ only a hit that landed freezes, and there are at least YETI_THAW seconds to run between two freezes
            if (b.kind === BotKind.Yeti && tp.hearts < before && tp.life === LifeState.Alive && t > tp.frozenUntil + YETI_THAW) { tp.frozenUntil = this.time + 1.2; this.send(tp, { t: 'freeze', secs: 1.2 }); }
          }
        }
        b.attackReadyAt = t + (tp && ordinary(b) && isNewScout(tp.profile.mission) ? EASY.rest : b.kind === BotKind.Overlord ? 2.4 : b.kind === BotKind.Rocko || b.kind === BotKind.Yeti ? 1.8 : 1.1);
      } else { // lunge toward the target during the wind-up
        const tp = this.players.get(b.windTarget);
        if (tp && b.kind !== BotKind.Rocko && b.kind !== BotKind.Yeti) { const ox = tp.x - b.x, oz = tp.z - b.z, l = Math.hypot(ox, oz) || 1; b.vx += (ox / l) * 1.2; b.vz += (oz / l) * 1.2; b.yaw = Math.atan2(ox, oz); }
      }
    }

    if (b.siege) { const g = this.monsterGoal(b, alive); gx = g.x; gz = g.z; speed = g.speed; }
    else if (b.kind === BotKind.Zip) {
      if (target && td < d.sight) { gx = b.x + (b.x - target.x); gz = b.z + (b.z - target.z); speed = d.chase; }
      else {
        let best: Item | null = null, bd = 40;
        for (const c of coins) { const dd = Math.hypot(c.x - b.x, c.z - b.z); if (dd < bd) { bd = dd; best = c; } }
        if (best) {
          gx = best.x; gz = best.z;
          if (bd < 1.2 && this.items.has(best.id) && b.carrying < 20) { b.carrying++; this.removeItem(best, 0); }
        } else if (t > b.retargetAt) { b.retargetAt = t + rand(3, 6); const s = this.randomSpot(20, ISLAND_RADIUS - 15); b.tx = s.x; b.tz = s.z; }
      }
    } else {
      // 🌋❄️ pack monsters: see farther, and hunt TOGETHER (the pack's target), with a long leash inside their zone
      const zone = b.zone ? DANGER[b.zone] : null;
      if (zone && target && td < d.sight * ZONE_SIGHT_MUL * nightMul && !inSafe(target.x, target.z)) this.alertPack(b, target);
      const pt = zone ? this.packTarget(b) : null;
      if (pt) { target = pt; td = Math.hypot(pt.x - b.x, pt.z - b.z); }
      const leash = zone ? zone.maxR + 25 : b.kind === BotKind.Overlord ? BOSS.leash : d.leash; // the boss stays near its landing place
      const chasing = target && (pt ? true : td < d.sight * nightMul) && (zone ? Math.hypot(b.x - zone.at.x, b.z - zone.at.z) < leash : homeD < leash) && !inSafe(target.x, target.z);
      if (chasing && target) {
        gx = target.x; gz = target.z; speed = d.chase * (b.kind === BotKind.Shadow ? 1 : nightMul > 1 ? 1.1 : 1);
        if (td < d.reach && t >= b.attackReadyAt && !b.windupUntil) { b.windupUntil = t + d.wind * (ordinary(b) && isNewScout(target.profile.mission) ? EASY.wind : 1); b.windTarget = target.id; }
      } else if (homeD > (zone ? 12 : leash)) { gx = b.homeX; gz = b.homeZ; }
      else if (t > b.retargetAt) {
        b.retargetAt = t + rand(2, 6);
        const a = Math.random() * Math.PI * 2, r = Math.random() * (b.zone ? 5 : b.kind === BotKind.Rocko || b.kind === BotKind.Yeti ? 10 : 20); // a pack stays together
        b.tx = b.homeX + Math.cos(a) * r; b.tz = b.homeZ + Math.sin(a) * r;
        gx = b.tx; gz = b.tz;
      }
    }
    if (b.windupUntil && (b.kind === BotKind.Rocko || b.kind === BotKind.Yeti || b.kind === BotKind.Overlord)) speed = 0;
    const ox = gx - b.x, oz = gz - b.z, ol = Math.hypot(ox, oz);
    let mx = 0, mz = 0;
    if (ol > 0.6 && speed > 0) { mx = (ox / ol) * speed; mz = (oz / ol) * speed; if (!b.windupUntil) b.yaw = Math.atan2(ox, oz); }
    b.vx *= 0.82; b.vz *= 0.82;
    let nx = b.x + (mx + b.vx) * DT, nz = b.z + (mz + b.vz) * DT;
    const r = resolveCollision(nx, nz, b.kind === BotKind.Overlord ? 2.2 : b.kind === BotKind.Rocko || b.kind === BotKind.Yeti ? 1.2 : 0.6);
    nx = r.x; nz = r.z;
    if (b.siege && Math.hypot(nx, nz) < SAFE_RADIUS) { const l = Math.hypot(nx, nz) || 1; nx *= SAFE_RADIUS / l; nz *= SAFE_RADIUS / l; } // a siege monster pushed at the plaza slides along its edge
    else if (inSafe(nx, nz) && !inSafe(b.x, b.z)) { nx = b.x; nz = b.z; }
    if (b.kind === BotKind.Overlord && Math.hypot(nx, nz) < BOSS.plazaMin && Math.hypot(nx, nz) < Math.hypot(b.x, b.z)) { nx = b.x; nz = b.z; } // never near the plaza (a push neither)
    const floor = b.kind === BotKind.Zip ? -0.5 : 0.25;
    if (b.kind !== BotKind.Overlord && Math.hypot(nx - VOLCANO.x, nz - VOLCANO.z) < CRATER_R) [nx, nz] = aroundCrater(b.x, b.z, gx, gz, speed * DT);
    if (heightAt(nx, nz) > (isIce(nx, nz) ? Math.min(floor, ICE_FLOOR) : floor) && inBounds(nx, nz) && onNova(nx) === onNova(b.x)) { b.x = nx; b.z = nz; }
    else { b.retargetAt = 0; b.tx = b.homeX; b.tz = b.homeZ; }
    b.y = Math.max(heightAt(b.x, b.z), 0) + (b.kind === BotKind.Zip ? 1.4 : 0);
  }
}

declare module '../room' {
  interface World {
    addBot: typeof addBot;
    updateBoss: typeof updateBoss;
    bossDefeated: typeof bossDefeated;
    killBot: typeof killBot;
    tickBots: typeof tickBots;
  }
}

export const botsMethods = { addBot, updateBoss, bossDefeated, killBot, tickBots };
