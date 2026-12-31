// World system: combat (methods of World, split out of room.ts)
import { PLAYER, RANGE, } from '../../shared/config';
import { heightAt, } from '../../shared/terrain';
import { NOVA, onNova } from '../../shared/planets';
import { onToy } from '../../shared/toymoon';
import { inGlow } from '../../shared/glowside';
import { onTide } from '../../shared/shore';
import { CREWS, isHostile } from '../../shared/crews';
import { BotKind, ItemKind, LifeState, } from '../../shared/protocol';
import type { World } from '../room';
import { currentMission, isNewScout } from '../../shared/missions';
import { r2, inSafe, PEACE_SAY_EVERY, type Player, type Bot, type Npc, } from './common';

/** Find the closest target in a narrow cone in front of the player. */
function aim(this: World, p: Player, yaw: number, range: number, players: boolean) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let best: { d: number; bot?: Bot; pl?: Player; npc?: Npc } | null = null;
  const consider = (tx: number, tz: number, radius: number) => {
    const ox = tx - p.x, oz = tz - p.z;
    const along = ox * fx + oz * fz;
    if (along < 0 || along > range) return -1;
    const side = Math.abs(ox * fz - oz * fx);
    return side < radius + 0.6 + along * 0.06 ? along : -1;
  };
  for (const b of this.bots) {
    if (!b.alive) continue;
    const d = consider(b.x, b.z, b.kind === BotKind.Overlord ? 2.6 : b.kind === BotKind.Rocko || b.kind === BotKind.Yeti ? 1.4 : 0.8);
    if (d >= 0 && (!best || d < best.d)) best = { d, bot: b };
  }
  for (const n of this.npcs) {
    if (!n.alive) continue;
    // friendly crew members can only be hit in Battle Mode (no accidents)
    if (!p.battle && !isHostile(n.crew, p.profile.friends[n.crew], this.night)) continue;
    const d = consider(n.x, n.z, 0.5);
    if (d >= 0 && (!best || d < best.d)) best = { d, npc: n };
  }
  if (players) for (const o of this.players.values()) {
    if (o === p || !o.battle || o.life === LifeState.KO || o.invulnUntil > this.time || inSafe(o.x, o.z) || this.friendly(p, o)) continue; // clan mates and allies never hurt each other
    const d = consider(o.x, o.z, 0.5);
    if (d >= 0 && (!best || d < best.d)) best = { d, pl: o };
  }
  return { best, fx, fz };
}

function onZap(this: World, p: Player, yaw: number) {
  if (!Number.isFinite(yaw) || p.life !== LifeState.Alive || p.frozenUntil > this.time || p.hover || p.rover || p.studying) return; // a shielded student never fights
  if (this.time - p.lastZap < PLAYER.zapCooldown) return;
  p.lastZap = this.time; p.yaw = yaw; p.cloakUntil = 0;
  const range = PLAYER.zapRange * p.st.zapRangeMul;
  const canPvp = p.battle && !inSafe(p.x, p.z);
  const { best: aimed, fx, fz } = this.aim(p, yaw, range, canPvp);
  let best = aimed;
  if (p.profile.peace && best) { best = null; this.peaceSay(p); } // 🌿 the beam flies on, nobody is hit
  // raids: in Battle Mode a zap can hit an enemy clan's building (if it is closer than any creature)
  const bm = canPvp ? this.aimModule(p, yaw, range) : null;
  let modHit = false;
  // a protected building doesn't stop the shot (it flies on to the bot behind it) — it only explains why it is safe
  if (bm?.why && (!best || bm.d < best.d)) this.sayWhy(p, bm.why);
  if (bm && !bm.why && (!best || bm.d < best.d)) { best = null; modHit = this.zapModule(p, bm.m); }
  const from: [number, number, number] = [p.x + fx * 0.6, p.y + 1.2, p.z + fz * 0.6];
  const end = best ? best.d : modHit && bm ? bm.d : range;
  const to: [number, number, number] = [p.x + fx * end, p.y + 1.1, p.z + fz * end];
  if (best?.bot) {
    const b = best.bot; to[1] = b.y + 0.8;
    b.hp -= p.st.zapDmg + (this.roleOf(p.profile.name) === 'defender' ? 1 : 0); b.vx += fx * 9; b.vz += fz * 9; b.windupUntil = 0;
    if (b.siege || b.kind === BotKind.Overlord) (b.hurtBy ??= new Set()).add(p.profile.name.toLowerCase());
    p.profile.stats.zaps++; this.charge(p, b.hp <= 0 ? 25 : 10);
    if (b.kind === BotKind.Overlord) b.vx = b.vz = 0;
    if (b.hp <= 0) this.killBot(b, p);
  } else if (best?.npc) {
    to[1] = best.npc.y + 1.1;
    this.charge(p, 10);
    this.hitNpc(best.npc, p, p.st.zapDmg, fx, fz);
  } else if (best?.pl) {
    const o = best.pl; to[1] = o.y + 1; this.charge(p, 12);
    if (o.life === LifeState.Downed) this.knockOut(o, p);
    else this.hurt(o, p.st.zapDmg, fx * 10, fz * 10, p, p);
  }
  this.broadcast({ t: 'zap', id: p.id, from: from.map(r2) as any, to: to.map(r2) as any, hit: !!best || modHit });
}

function onAbility(this: World, p: Player, a: string, yaw?: number) {
  const t = this.time;
  if (p.life !== LifeState.Alive) return;
  if (a === 'rover') {
    if (!p.st.roverSpeed) return this.err(p, 'You need a Moon Rover (Levi Shop).');
    if (p.ride) { p.ride = 0; return this.sendYou(p); }
    p.rover = !p.rover; p.hover = false;
    if (!p.rover) for (const o of this.players.values()) if (o.ride === p.id) { o.ride = 0; this.sendYou(o); }
    this.broadcast({ t: 'poof', x: p.x, y: p.y + 0.5, z: p.z, color: 0x38e0ff });
    return this.sendYou(p);
  }
  if (a === 'hover') {
    if (!p.st.hoverMul) return this.err(p, 'You need a Hoverboard (Levi Shop).');
    p.hover = !p.hover; p.rover = false; return this.sendYou(p);
  }
  if (a === 'cloak') {
    if (!p.st.cloakSecs) return this.err(p, 'You need an Invisibility Cloak (Levi Shop).');
    if (p.cdCloak > t) return;
    p.cloakUntil = t + p.st.cloakSecs; p.cdCloak = t + p.st.cloakCd;
    return this.sendYou(p);
  }
  if (a === 'teleport') {
    if (!p.st.teleportCd) return this.err(p, 'You need a Teleport Stone (Levi Shop).');
    if (p.cdTeleport > t) return;
    p.cdTeleport = t + p.st.teleportCd;
    this.broadcast({ t: 'poof', x: p.x, y: p.y + 1, z: p.z, color: 0xb18cff });
    this.teleport(p, this.spawnPoint());
    this.event(p, 'teleport');
    return this.sendYou(p);
  }
  if (a === 'freeze') {
    if (!p.st.freezeSecs) return this.err(p, 'You need a Freeze Ray (Levi Shop).');
    if (p.cdFreeze > t || !Number.isFinite(yaw)) return;
    if (p.profile.peace) return this.peaceSay(p);
    p.cdFreeze = t + p.st.freezeCd; p.cloakUntil = 0;
    const { best, fx, fz } = this.aim(p, yaw!, 20, p.battle && !inSafe(p.x, p.z));
    const end = best ? best.d : 20;
    const to: [number, number, number] = [r2(p.x + fx * end), r2(p.y + 1.1), r2(p.z + fz * end)];
    if (best?.bot) { best.bot.frozenUntil = t + p.st.freezeSecs; best.bot.windupUntil = 0; to[1] = r2(best.bot.y + 0.8); }
    if (best?.npc) { best.npc.frozenUntil = t + p.st.freezeSecs; to[1] = r2(best.npc.y + 1.1); }
    if (best?.pl) { const o = best.pl; o.frozenUntil = t + p.st.freezeSecs * 0.6; this.send(o, { t: 'freeze', secs: p.st.freezeSecs * 0.6 }); }
    if (best) this.event(p, 'freeze');
    this.broadcast({ t: 'zap', id: p.id, from: [r2(p.x + fx * 0.6), r2(p.y + 1.2), r2(p.z + fz * 0.6)], to, hit: !!best, kind: 'freeze' });
    return this.sendYou(p);
  }
}

function onBattle(this: World, p: Player, on: boolean) {
  if (p.battle === on || (on && p.studying)) return;
  if (on && p.profile.peace) return this.err(p, '🌿 Peaceful mode is on. Turn it off first (Esc menu), then you can use Battle Mode.');
  if (this.time - p.battleToggleAt < 3) return this.err(p, 'Wait a moment before switching Battle Mode again.');
  p.battleToggleAt = this.time;
  if (!on && this.time - p.lastHitAt < 10) return this.err(p, 'You were just in a fight — wait 10 seconds.');
  p.battle = !!on;
  this.sendYou(p);
  this.sys(on ? `⚔️ ${p.profile.name} turned Battle Mode ON` : `🕊️ ${p.profile.name} turned Battle Mode off`);
}

/** 🌿 The kind "you cannot zap now" message (not more often than every PEACE_SAY_EVERY seconds). */
function peaceSay(this: World, p: Player) {
  if (this.time - (p.peaceSaidAt ?? -99) < PEACE_SAY_EVERY) return;
  p.peaceSaidAt = this.time;
  this.err(p, '🌿 Peaceful mode is on: you cannot zap monsters or astronauts. Turn it off in the menu (Esc) if you want to fight.');
}

/** 🌿 Once on, Peaceful mode stays on for at least this many seconds. */
export const PEACE_MIN = 30;
/** 🌿 Peaceful mode: monsters, the boss, siege monsters, meteors, lava bombs and hostile raiders leave the player alone,
 *  and the player cannot zap, freeze, super or ram them. Saved in the profile. Switching it on switches Battle Mode off. */
function onPeace(this: World, p: Player, on: boolean) {
  if (!!p.profile.peace === on) return;
  const since = this.time - (p.peaceToggleAt ?? -99), wait = on ? 2 : PEACE_MIN; // it is a way to play, not a shield for one hit
  if (since < wait) return this.err(p, on ? 'Wait a moment before switching Peaceful mode again.' : `🌿 You can switch Peaceful mode off in ${Math.ceil(wait - since)} s.`);
  if (on && p.battle) {
    if (this.time - p.lastHitAt < 10) return this.err(p, 'You were just in a fight — wait 10 seconds.');
    p.battle = false; p.battleToggleAt = this.time;
    this.sys(`🕊️ ${p.profile.name} turned Battle Mode off`);
  }
  p.peaceToggleAt = this.time;
  p.profile.peace = on;
  p.hunter = undefined;
  this.send(p, { t: 'sys', text: on ? '🌿 Peaceful mode is ON: monsters and raiders leave you alone, and you cannot zap them. Coins, chests, building and labs work as always.' : '🌿 Peaceful mode is off: monsters can hurt you again, and you can zap them.' });
  const m = currentMission(p.profile.mission), goal = this.radioGoal(p, m);
  if (on && goal !== this.radioGoal(p, m, false)) this.send(p, { t: 'radio', title: m.title, text: `${m.radio} This mission needs zapping: switch Peaceful mode off when you are ready.`, goal }); // the story is never blocked silently
  this.dirty(p);
}

function onEmote(this: World, p: Player) {
  const t = this.time;
  if (p.emoteUntil > t) return;
  p.emoteUntil = t + 1.4;
  let five: number | undefined;
  for (const o of this.players.values()) {
    if (o === p || o.emoteUntil <= t || Math.hypot(o.x - p.x, o.z - p.z) > 3.5) continue;
    five = o.id;
    if ((p.lastFive.get(o.id) ?? -99) + 30 < t) {
      p.lastFive.set(o.id, t); o.lastFive.set(p.id, t);
      for (const q of [p, o]) { q.profile.coins += 2; this.send(q, { t: 'gain', amount: 2, x: q.x, y: q.y + 2.4, z: q.z, what: 'high five' }); this.event(q, 'highfive'); this.sendYou(q); }
    }
    break;
  }
  if (!five) { // no scout here: a friendly crew astronaut gives the high-five (so 'Team Spirit' works alone too; no coins)
    const n = this.npcs.find(n => n.alive && Math.hypot(n.x - p.x, n.z - p.z) <= 3.5 && !isHostile(n.crew, p.profile.friends[n.crew], this.night));
    if (n) {
      five = n.id;
      if ((p.lastFive.get(n.id) ?? -99) + 30 < t) { p.lastFive.set(n.id, t); n.yaw = Math.atan2(p.x - n.x, p.z - n.z); this.send(p, { t: 'sys', text: `✋ ${n.name} of the ${CREWS[n.crew].name} gives you a high-five!` }); this.event(p, 'highfive'); this.sendYou(p); }
    }
  }
  this.broadcast({ t: 'emote', id: p.id, five });
}

function onRide(this: World, p: Player, id: number) {
  if (!id) { if (p.ride) { p.ride = 0; this.sendYou(p); } return; }
  const d = this.players.get(id);
  if (!d || d === p || !d.rover || p.rover || p.life !== LifeState.Alive) return;
  if (Math.hypot(d.x - p.x, d.z - p.z) > RANGE.ride + 0.5) return this.err(p, 'Walk next to the rover.');
  if ([...this.players.values()].some(o => o.ride === id)) return this.err(p, 'The rover is full.');
  p.ride = id; p.hover = false;
  this.send(d, { t: 'sys', text: `${p.profile.name} jumped into your rover!` });
  this.sendYou(p);
}

function onRevive(this: World, p: Player, id: number) {
  const o = this.players.get(id);
  if (!o || o === p || o.life !== LifeState.Downed || p.life !== LifeState.Alive) return;
  if (Math.hypot(o.x - p.x, o.z - p.z) > RANGE.revive + 0.5) return;
  o.life = LifeState.Alive; o.hearts = 3; o.invulnUntil = this.time + 2;
  p.profile.coins += 5; p.profile.stats.revives++;
  this.event(p, 'revive');
  this.dirty(o); this.dirty(p);
  this.send(p, { t: 'gain', amount: 5, x: o.x, y: o.y + 2, z: o.z, what: 'revive bonus' });
  this.sys(`${p.profile.name} revived ${o.profile.name}! 💚`);
}

function charge(this: World, p: Player, n: number) {
  const before = p.profile.superCharge;
  p.profile.superCharge = Math.min(100, before + n);
  if (before < 100 && p.profile.superCharge >= 100) this.send(p, { t: 'sys', text: '💥 SUPER READY — press 1!' });
  if (p.profile.superCharge !== before) this.sendYou(p); // the SUPER bar updates right away
}

/** Super: a shockwave around the player (Brawl Stars style). */
function onSuper(this: World, p: Player) {
  if (p.life !== LifeState.Alive || p.profile.superCharge < 100 || p.studying) return;
  if (p.profile.peace) return this.peaceSay(p);
  p.profile.superCharge = 0;
  const R = 9, dmg = 2 + Math.floor(p.st.zapDmg / 2);
  this.broadcast({ t: 'super', id: p.id, x: r2(p.x), y: r2(p.y), z: r2(p.z) });
  for (const b of this.bots) {
    if (!b.alive) continue;
    const d = Math.hypot(b.x - p.x, b.z - p.z); if (d > R) continue;
    const nx = (b.x - p.x) / (d || 1), nz = (b.z - p.z) / (d || 1);
    b.hp -= dmg; b.vx += nx * 22; b.vz += nz * 22; b.windupUntil = 0;
    if (b.siege || b.kind === BotKind.Overlord) (b.hurtBy ??= new Set()).add(p.profile.name.toLowerCase()); // the Super counts as hunting the boss too
    if (b.hp <= 0) this.killBot(b, p);
  }
  for (const n of this.npcs) {
    if (!n.alive || !isHostile(n.crew, p.profile.friends[n.crew], this.night)) continue;
    const d = Math.hypot(n.x - p.x, n.z - p.z); if (d > R) continue;
    this.hitNpc(n, p, dmg, (n.x - p.x) / (d || 1), (n.z - p.z) / (d || 1));
  }
  if (p.battle && !inSafe(p.x, p.z)) for (const o of this.players.values()) {
    if (o === p || !o.battle || o.life !== LifeState.Alive || inSafe(o.x, o.z) || o.invulnUntil > this.time || this.friendly(p, o)) continue; // never clan mates or allies
    const d = Math.hypot(o.x - p.x, o.z - p.z); if (d > R) continue;
    this.hurt(o, dmg, ((o.x - p.x) / (d || 1)) * 18, ((o.z - p.z) / (d || 1)) * 18, p, p);
  }
  this.event(p, 'super');
  this.dirty(p);
}

// ---------- combat ----------
/** from = where the attacker stands (monster, raider, player, boss, meteor, bomb): the client points an arrow at it. Lava has none. */
function hurt(this: World, p: Player, dmg: number, kx: number, kz: number, by?: Player, from?: { x: number; z: number }) {
  if (p.life !== LifeState.Alive || p.invulnUntil > this.time || p.studying) return; // studying at the Lab = shielded
  if (p.profile.peace && from) return; // 🌿 Peaceful mode: no attacker hurts (lava still burns)
  if (inSafe(p.x, p.z) && !by) return;
  if (!by && this.answeringCall(p)) return; // 📻 nobody bites while Molly's question is open
  if (onToy(p.x, p.z) || onTide(p.x, p.z) || inGlow(p.x)) return; // 🧸🐚🌗 nobody gets hurt on Toy Moon, on Tide Shore and on the other side
  p.hearts -= dmg;
  p.invulnUntil = this.time + (!by && isNewScout(p.profile.mission) ? PLAYER.invulnNewScout : PLAYER.invulnAfterHit);
  p.lastHitAt = this.time; p.cloakUntil = 0;
  if (by) { p.lastHitBy = by.id; by.lastHitAt = this.time; }
  p.kbBudget = Math.max(p.kbBudget, Math.hypot(kx, kz) * 0.45 + 3);
  this.send(p, from ? { t: 'kb', vx: kx, vy: 6, vz: kz, from: [r2(from.x), r2(from.z)] } : { t: 'kb', vx: kx, vy: 6, vz: kz });
  if (p.hearts <= 0) {
    p.hearts = 0; p.hover = false;
    p.life = LifeState.Downed; const friends = [...this.players.values()].some(o => o !== p && o.life === LifeState.Alive);
    p.lifeUntil = this.time + (friends ? PLAYER.downedSeconds : PLAYER.downedAlone);
    if (friends) this.sys(`${p.profile.name} is down! Stand next to them and press E to revive.`);
  }
  this.sendYou(p);
}

/** Knocked out: drop the carried coins in a bag, HQ sends a med-kit, respawn at your Habitat on this planet, or at the plaza (on Libi Planet: the spaceport).
 *  🐣 A new scout drops only half (rounded down) and keeps the rest. Every bag stays on the ground until somebody takes it. */
function knockOut(this: World, p: Player, by?: Player) {
  const had = p.profile.coins, lost = isNewScout(p.profile.mission) ? Math.floor(had / 2) : had, kept = had - lost;
  if (lost > 0) { this.dropItem(ItemKind.Bag, { x: p.x, z: p.z }, lost).owner = p.profile.name.toLowerCase(); p.profile.coins = kept; }
  p.nightWatch = false; p.rover = false; p.ride = 0; p.studying = false; p.task = null;
  for (const o of this.players.values()) if (o.ride === p.id) { o.ride = 0; this.sendYou(o); }
  const killer = by ?? (this.time - p.lastHitAt < 15 ? this.players.get(p.lastHitBy) : undefined);
  if (killer && killer !== p && killer.battle) {
    killer.profile.coins += 10; killer.profile.stats.kos++;
    this.send(killer, { t: 'gain', amount: 10, x: p.x, y: p.y + 2, z: p.z, what: 'knockout bounty' });
    this.sendYou(killer);
    this.sys(`⚔️ ${killer.profile.name} knocked out ${p.profile.name}!`);
  }
  this.broadcast({ t: 'poof', x: p.x, y: p.y + 1, z: p.z, color: 0xff4f6a });
  const home = this.save.data.modules.find(m => m.type === 'habitat' && m.owner === p.profile.name.toLowerCase() && onNova(m.x) === onNova(p.x)); // no free flights by dying
  const a = Math.random() * Math.PI * 2, port = { x: NOVA.x + Math.cos(a) * 6, z: NOVA.z + Math.sin(a) * 6 }; // the bag stays on this planet, so the player must too
  const s = home ? { x: home.x + 2.8, y: heightAt(home.x + 2.8, home.z) + 0.5, z: home.z } : onNova(p.x) ? { ...port, y: Math.max(heightAt(port.x, port.z), 0) + 0.5 } : this.spawnPoint();
  p.life = LifeState.Alive; p.hearts = this.maxHearts(p); p.invulnUntil = this.time + 3;
  this.teleport(p, s);
  const coins = (n: number) => `${n} ${n === 1 ? 'coin' : 'coins'}`;
  this.send(p, { t: 'sys', text: lost > 0 ? `💊 HQ sent a med-kit. ${kept > 0 ? `You kept ${coins(kept)}. ` : ''}Your bag with ${coins(lost)} lies where you fell: follow the 👜 marker and get it!` : `💊 HQ sent a med-kit. You are back at the ${home ? 'base' : onNova(s.x) ? 'spaceport' : 'plaza'}.` });
  this.dirty(p);
}

declare module '../room' {
  interface World {
    aim: typeof aim;
    onZap: typeof onZap;
    onAbility: typeof onAbility;
    onBattle: typeof onBattle;
    onEmote: typeof onEmote;
    onRide: typeof onRide;
    onRevive: typeof onRevive;
    charge: typeof charge;
    onSuper: typeof onSuper;
    hurt: typeof hurt;
    onPeace: typeof onPeace;
    peaceSay: typeof peaceSay;
    knockOut: typeof knockOut;
  }
}

export const combatMethods = { onPeace, peaceSay, aim, onZap, onAbility, onBattle, onEmote, onRide, onRevive, charge, onSuper, hurt, knockOut };
