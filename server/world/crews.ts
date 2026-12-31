// World system: crews (methods of World, split out of room.ts)
import { RANGE } from '../../shared/config';
import { inBounds } from '../../shared/planets';
import { heightAt, } from '../../shared/terrain';
import { camps, resolveCollision, } from '../../shared/world';
import { CREWS, FRIEND_HELP, clampF, isHostile, traderPrice } from '../../shared/crews';
import { isArtifactId, ARTIFACT_BY_ID, type ArtifactId, } from '../../shared/artifacts';
import { Anim, ItemKind, LifeState, } from '../../shared/protocol';
import type { World } from '../room';
import { DT, rand, r2, inSafe, type Player, type Npc, type Item } from './common';
import { npcStep } from './npcpath';
import { EASY } from './bots';
import { isNewScout } from '../../shared/missions';

/** 🐣 Void Raiders at night go easy on new scouts, like the monsters do (bots.ts): seen from half as far, fewer zaps, and never while a monster hunts the scout. */
const RAIDER_SIGHT = 22, RAIDER_ZAP = 1.4;
/** 💬 A crew astronaut waits this long (s) for a scout who stands next to it, so a gift is not refused because it walked away. */
export const CREW_TALK_SECS = 60;

// ---------- rival crews ----------
function changeFriend(this: World, p: Player, crew: number, delta: number) {
  const f = p.profile.friends;
  const before = f[crew];
  f[crew] = clampF(f[crew] + delta);
  if (before < FRIEND_HELP && f[crew] >= FRIEND_HELP) { this.event(p, 'befriend'); this.send(p, { t: 'sys', text: `💚 The ${CREWS[crew].name} are now your friends! Ask them for help.` }); }
  if (before > -50 && f[crew] <= -50) this.send(p, { t: 'sys', text: `⚠️ The ${CREWS[crew].name} are now your enemies — they will attack you!` });
  this.store.markDirty();
}

/** by = who zapped (or the owner of the Laser Turret that did: `turret`). A turret guards the base by itself, so its hits never cost its owner friendship. */
function hitNpc(this: World, n: Npc, by: Player, dmg: number, fx: number, fz: number, turret = false) {
  n.hp -= dmg; n.vx += fx * 8; n.vz += fz * 8;
  if (!turret) this.changeFriend(by, n.crew, -12);
  if (n.follow === by.id) n.follow = 0;
  if (n.hp <= 0) {
    n.alive = false; n.respawnAt = this.time + 30; n.raid = undefined; // a knocked-out raider gives up the raid
    this.broadcast({ t: 'poof', x: n.x, y: n.y + 1, z: n.z, color: CREWS[n.crew].color });
    this.scatterCoins(n.x, n.z, 3 + n.carrying); n.carrying = 0;
    if (!turret) this.changeFriend(by, n.crew, -10);
    if (n.crew === 2) this.event(by, 'kill_raider');
    this.sys(`${by.profile.name}${turret ? "'s Laser Turret" : ''} knocked out ${n.name} of the ${CREWS[n.crew].name}!`);
  }
  this.sendYou(by);
}

function onCrew(this: World, p: Player, npcId: number, act: string, id?: ArtifactId) {
  const n = this.npcs.find(x => x.id === npcId);
  // every "no" is said out loud: a silent refusal looks like a broken button
  if (p.life !== LifeState.Alive) return this.err(p, 'You are knocked down — wait for the med-kit or a friend.');
  if (!n) return this.err(p, 'That astronaut is not here any more.');
  if (!n.alive) return this.err(p, `${n.name} is knocked out right now. Come back in a moment.`);
  if (Math.hypot(n.x - p.x, n.z - p.z) > RANGE.crew + 0.5) return this.err(p, 'Walk closer to them.');
  const crew = CREWS[n.crew], f = p.profile.friends[n.crew];
  if (act === 'gift') {
    if (p.profile.coins < 10) return this.err(p, `A gift costs 10 carried coins (you carry ${p.profile.coins}). Collect some, or take coins out of the Vault.`);
    p.profile.coins -= 10; this.changeFriend(p, n.crew, n.crew === 2 ? 5 : 8);
    this.event(p, 'gift');
    this.send(p, { t: 'sys', text: `${n.name}: "Thanks, scout!" (${crew.name} friendship ${p.profile.friends[n.crew]})` });
  } else if (act === 'protect') {
    if (n.crew !== 2) return this.err(p, `Only the Void Raiders sell protection. The ${crew.name} like gifts.`);
    if (p.profile.coins < 20) return this.err(p, `Raiders want 20 carried coins (you carry ${p.profile.coins}).`);
    p.profile.coins -= 20; this.changeFriend(p, 2, 15);
    this.send(p, { t: 'sys', text: `${n.name}: "Fine. We'll leave you alone… for now." (friendship ${p.profile.friends[2]})` });
  } else if (act === 'help') {
    if (f < FRIEND_HELP) return this.err(p, `They need to like you more (${f}/${FRIEND_HELP}). Gifts help.`);
    if (p.profile.peace) return this.err(p, '🌿 Peaceful mode is on: nobody attacks you, so you need no fighter now.');
    n.follow = p.id; n.followUntil = this.time + 90;
    this.send(p, { t: 'sys', text: `${n.name} of the ${crew.name} will fight next to you for 90 seconds!` });
  } else if (act === 'buy' && id) {
    const a = isArtifactId(id) ? ARTIFACT_BY_ID[id] : undefined;
    if (n.crew !== 1 || !a) return;
    const price = traderPrice(a.price, f);
    if (price === null) return this.err(p, 'The Nebula Traders don\'t trade with enemies.');
    if (p.profile.arts[id]) return this.err(p, 'You already have it.');
    if (p.profile.coins + p.profile.vault < price) return this.err(p, `Need ${price - p.profile.coins - p.profile.vault} more Levi Coins.`);
    this.pay(p, price);
    p.profile.arts[id] = 1; this.refreshStats(p);
    if (id === 'heart') p.hearts += p.st.extraHearts;
    this.changeFriend(p, 1, 4); this.event(p, 'buy');
    this.sys(`${p.profile.name} bought ${a.icon} ${a.name} from the Nebula Traders!`);
  }
  this.dirty(p);
}

/** 💬 Is a scout standing still next to this astronaut (reading its panel, giving a gift)? Then it waits for them, at most CREW_TALK_SECS. */
function listensTo(w: World, n: Npc, t: number) {
  let who: Player | undefined;
  for (const p of w.players.values()) {
    if (p.life !== LifeState.Alive || p.anim !== Anim.Idle || Math.hypot(p.x - n.x, p.z - n.z) > RANGE.crew) continue;
    if (!who || p.id === n.talk?.id) who = p; // the scout it already listens to comes first
  }
  if (!who) { n.talk = undefined; return false; }
  if (n.talk?.id !== who.id) n.talk = { id: who.id, since: t };
  if (t - n.talk.since >= CREW_TALK_SECS) return false; // enough waiting; it listens again when the scout has moved
  n.yaw = Math.atan2(who.x - n.x, who.z - n.z);
  return true;
}

function tickNpcs(this: World) {
  const t = this.time;
  for (const n of this.npcs) {
    if (!n.alive) { if (t >= n.respawnAt) { const c = camps[n.crew]; Object.assign(n, { alive: true, hp: n.maxHp, x: c.x + 3, z: c.z + 3, follow: 0 }); } continue; }
    if (n.frozenUntil > t) { n.anim = Anim.Idle; continue; }
    const camp = camps[n.crew];
    let gx = n.tx, gz = n.tz, speed = 5.5;
    const leader = n.follow ? this.players.get(n.follow) : undefined;
    if (n.follow && (!leader || t > n.followUntil || leader.life === LifeState.KO)) { n.follow = 0; }
    // who is an enemy nearby?
    const gentle = (p: Player) => n.crew === 2 && this.night && isNewScout(p.profile.mission);
    let enemy: Player | null = null, ed = RAIDER_SIGHT;
    for (const p of this.players.values()) {
      if (p.life !== LifeState.Alive || p.cloakUntil > t || p.studying || p.profile.peace || this.answeringCall(p) || inSafe(p.x, p.z)) continue; // 🌿 peaceful players are left alone
      if (!isHostile(n.crew, p.profile.friends[n.crew], this.night)) continue;
      const d = Math.hypot(p.x - n.x, p.z - n.z);
      if (gentle(p) && (p.hunter !== undefined || d > RAIDER_SIGHT * EASY.sight)) continue;
      if (d < ed) { ed = d; enemy = p; }
    }
    const raidOn = n.raid ? this.npcRaidTarget(n) : null;
    if (n.follow && leader) {
      const a = Math.atan2(n.x - leader.x, n.z - leader.z);
      gx = leader.x + Math.sin(a) * 3; gz = leader.z + Math.cos(a) * 3; speed = Math.hypot(gx - n.x, gz - n.z) > 8 ? 11 : 6.5;
      if (t >= n.nextZap) {
        const b = this.bots.find(b => b.alive && Math.hypot(b.x - n.x, b.z - n.z) < 14);
        if (b) {
          n.nextZap = t + 1.1; n.yaw = Math.atan2(b.x - n.x, b.z - n.z);
          b.hp -= 1; b.vx += Math.sin(n.yaw) * 7; b.vz += Math.cos(n.yaw) * 7;
          this.broadcast({ t: 'zap', id: n.id, from: [r2(n.x), r2(n.y + 1.2), r2(n.z)], to: [r2(b.x), r2(b.y + 0.8), r2(b.z)], hit: true, kind: 'npc' });
          if (b.hp <= 0) this.killBot(b, leader);
        }
      }
    } else if (raidOn && (!enemy || ed > 10)) {
      // night raid on a base: walk to the nearest working building and zap it
      const d = Math.hypot(raidOn.x - n.x, raidOn.z - n.z);
      if (d > 3.5) { gx = raidOn.x; gz = raidOn.z; speed = 7; } else { gx = n.x; gz = n.z; this.npcHitModule(n, raidOn); }
    } else if (enemy) {
      const d = ed;
      if (d > 9) { gx = enemy.x; gz = enemy.z; speed = 8; } else { gx = n.x; gz = n.z; }
      if (d < 14 && t >= n.nextZap && !(gentle(enemy) && t < (enemy.raiderRestUntil ?? 0))) {
        n.nextZap = t + (n.crew === 2 ? RAIDER_ZAP : 1.8);
        if (gentle(enemy)) enemy.raiderRestUntil = t + RAIDER_ZAP * EASY.rest;
        n.yaw = Math.atan2(enemy.x - n.x, enemy.z - n.z);
        const miss = Math.random() < 0.3; // they are not perfect shots
        const to: [number, number, number] = miss ? [r2(enemy.x + (Math.random() - 0.5) * 3), r2(enemy.y + 1), r2(enemy.z + (Math.random() - 0.5) * 3)] : [r2(enemy.x), r2(enemy.y + 1), r2(enemy.z)];
        this.broadcast({ t: 'zap', id: n.id, from: [r2(n.x), r2(n.y + 1.2), r2(n.z)], to, hit: !miss, kind: 'npc' });
        if (!miss) {
          const nx = Math.sin(n.yaw), nz = Math.cos(n.yaw);
          this.hurt(enemy, 1, nx * 8, nz * 8, undefined, n);
          if (n.crew === 2 && enemy.profile.coins > 0) { // raiders steal coins
            const s = Math.min(3, enemy.profile.coins); enemy.profile.coins -= s; n.carrying += s;
            this.send(enemy, { t: 'sys', text: `💸 ${n.name} stole ${s} coins from you! Knock them out to get them back.` }); this.sendYou(enemy);
          }
        }
      }
    } else if (listensTo(this, n, t)) {
      gx = n.x; gz = n.z; // 💬 a scout stands next to it: it waits and looks at them
    } else {
      // gather coins for their colony
      if (n.carrying >= 12) { gx = camp.x; gz = camp.z; if (Math.hypot(camp.x - n.x, camp.z - n.z) < 3) n.carrying = 0; }
      else {
        let best: Item | null = null, bd = 45;
        for (const it of this.items.values()) {
          if (it.kind !== ItemKind.Coin) continue;
          const d = Math.hypot(it.x - n.x, it.z - n.z); if (d < bd && Math.hypot(it.x - camp.x, it.z - camp.z) < 70) { bd = d; best = it; }
        }
        if (best) { gx = best.x; gz = best.z; if (bd < 1.3) { this.removeItem(best, 0); n.carrying++; } }
        else if (t > n.retargetAt) { n.retargetAt = t + rand(3, 7); const a = Math.random() * 6.28, r = 4 + Math.random() * 14; n.tx = camp.x + Math.cos(a) * r; n.tz = camp.z + Math.sin(a) * r; gx = n.tx; gz = n.tz; }
      }
    }
    const ox = gx - n.x, oz = gz - n.z, ol = Math.hypot(ox, oz);
    let mx = 0, mz = 0;
    if (ol > 0.8) { mx = (ox / ol) * speed; mz = (oz / ol) * speed; if (!(enemy && ed < 9)) n.yaw = Math.atan2(ox, oz); }
    else if (enemy) n.yaw = Math.atan2(enemy.x - n.x, enemy.z - n.z);
    n.vx *= 0.82; n.vz *= 0.82;
    const r = ol > 0.8 ? npcStep(n, gx, gz, speed, raidOn ? 3 : 0.8) : resolveCollision(n.x + n.vx * DT, n.z + n.vz * DT, 0.5);
    let nx = r.x, nz = r.z;
    if (enemy && inSafe(nx, nz)) { nx = n.x; nz = n.z; }
    if (heightAt(nx, nz) > 0.2 && inBounds(nx, nz)) { n.x = nx; n.z = nz; } else n.retargetAt = 0;
    n.y = Math.max(heightAt(n.x, n.z), 0);
    const sp = Math.hypot(mx, mz);
    n.anim = sp > 7 ? Anim.Run : sp > 0.5 ? Anim.Walk : Anim.Idle;
  }
}

declare module '../room' {
  interface World {
    changeFriend: typeof changeFriend;
    hitNpc: typeof hitNpc;
    onCrew: typeof onCrew;
    tickNpcs: typeof tickNpcs;
  }
}

export const crewsMethods = { changeFriend, hitNpc, onCrew, tickNpcs };
