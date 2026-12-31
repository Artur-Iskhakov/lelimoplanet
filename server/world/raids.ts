// World system: raids on bases — building damage, repair, alarms and the fair-play rules.
import { MODULE_BY_ID, REINFORCE_ORE, SHIELD_FACTOR, SHIELD_RADIUS, hpOf, isBroken, maxHpOf, moduleSolids, reinforceable, repairCost, type Placed } from '../../shared/buildings';
import { heightAt } from '../../shared/terrain';
import { setDynamicSolids } from '../../shared/world';
import { BEACON_BONUS, BEACON_CAP, BUILDING_ZAP_DMG, CAPTURE_SHARE, NEWBIE_SHIELD_DAYS, OCCUPY_SECONDS, OCCUPY_SHARE, RAID_RADIUS } from '../../shared/raids';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import { r2, type Npc, type Player } from './common';

const key = (p: Player) => p.profile.name.toLowerCase();
/** The display name of a building's owner. */
function ownerName(this: World, m: Placed) { return this.store.get(m.owner)?.name ?? m.owner; }
const lastAlarm = new Map<string, number>();   // base owner → world time of the last alarm
const lastWhy = new Map<number, number>();     // player id → world time of the last "you can't raid" message
const lastRaidHit = new Map<string, number>(); // base owner → world time a raider last hit it
const UNDER_ATTACK = Number(process.env.LEO_UNDER_ATTACK ?? 20); // seconds: no repair / collect / demolish while under attack
/** Forget per-connection state when a player leaves. */
export function forgetRaidPlayer(p: Player) { lastWhy.delete(p.id); }
const SHIELD_DAYS = Number(process.env.LEO_SHIELD_DAYS ?? NEWBIE_SHIELD_DAYS); // 0 in tests
const DMG_MUL = Number(process.env.LEO_RAID_DMG_MUL ?? 1); // faster raids in tests

/** Why this player can't damage this building right now (null = the raid is allowed). */
function raidBlocker(this: World, p: Player, m: Placed): string | null {
  const me = key(p);
  if (m.owner === me) return 'That is your own building.';
  const theirs = this.clanOf(m.owner), mine = this.clanOf(me);
  if (theirs && mine && theirs.id === mine.id) return 'That belongs to your clan.';
  if (!theirs) return 'This base has no clan — bases without a clan can\'t be raided.';
  if (!mine) return `You are not at war with [${theirs.tag}].`;
  if (!this.night) return 'Raids happen only at night.';
  const notReady = this.warReady(me, mine, theirs);
  if (notReady) return notReady;
  const defenders = this.membersOnline(theirs).length;
  if (!defenders) return `Nobody from [${theirs.tag}] is online — sleeping bases are safe.`;
  const shield = this.shieldDaysLeft(m.owner);
  if (shield) return `${this.ownerName(m)} is new here — their base is shielded for ${shield} more day(s).`;
  // fair fight: count EVERY online raider near the base whose clan is at war with the defenders (not only one clan)
  let attackers = 0;
  for (const o of this.players.values()) {
    const oc = this.clanOf(o.profile.name);
    if (oc && oc.id !== theirs.id && this.relBetween(oc.id, theirs.id) === 'war' && Math.hypot(o.x - m.x, o.z - m.z) < RAID_RADIUS) attackers++;
  }
  if (attackers > defenders + 1) return `Fair fight: ${attackers} attackers but only ${defenders} defender(s) online — at most ${defenders + 1} may attack.`;
  return null;
}

/** Days left of a new player's raid shield (0 = not shielded). */
function shieldDaysLeft(this: World, owner: string) {
  const prof = this.store.get(owner);
  if (!prof || prof.shieldOff) return 0;
  const days = (Date.now() - Date.parse(prof.createdAt)) / 86400_000;
  return Number.isFinite(days) && days < SHIELD_DAYS ? Math.ceil(SHIELD_DAYS - days) : 0;
}
/** Seconds this base must wait after the last raider hit before repairs, collecting or demolishing (0 = free). */
function underAttack(this: World, owner: string) { return Math.max(0, Math.ceil((lastRaidHit.get(owner) ?? -1e9) + UNDER_ATTACK - this.time)); }

/** The closest building in a narrow cone in front of the player (not their own clan's). `why` = the rule that protects it. */
function aimModule(this: World, p: Player, yaw: number, range: number): { m: Placed; d: number; why: string | null } | null {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), me = key(p), mine = this.clanOf(me);
  let best: { m: Placed; d: number } | null = null;
  for (const m of this.save.data.modules) {
    if (m.owner === me || mine?.members.includes(m.owner) || isBroken(m)) continue;
    const ox = m.x - p.x, oz = m.z - p.z, along = ox * fx + oz * fz;
    if (along < 0 || along > range) continue;
    const side = Math.abs(ox * fz - oz * fx);
    if (side < MODULE_BY_ID[m.type].radius + 0.4 + along * 0.05 && (!best || along < best.d)) best = { m, d: along };
  }
  return best ? { ...best, why: this.raidBlocker(p, best.m) } : null;
}
/** Tell a player (at most every 4 s) why that building is protected. */
function sayWhy(this: World, p: Player, why: string) {
  if (this.time - (lastWhy.get(p.id) ?? -99) > 4) { lastWhy.set(p.id, this.time); this.err(p, `🛡️ ${why}`); }
}

/** A player's zap hits a building: apply the raid rules, then damage it. Returns false if the rules stopped it. */
function zapModule(this: World, p: Player, m: Placed): boolean {
  const why = this.raidBlocker(p, m);
  if (why) { this.sayWhy(p, why); return false; }
  if (!p.profile.shieldOff) { p.profile.shieldOff = true; this.store.markDirty(p.profile.name); this.send(p, { t: 'sys', text: '⚔️ You attacked a base — your own newbie shield is gone.' }); }
  this.damageModule(m, BUILDING_ZAP_DMG * p.st.zapDmg * DMG_MUL, p.profile.name, p);
  return true;
}

/** Damage a building (raid). At 0 HP it breaks: no power, no readiness, walls open. */
function damageModule(this: World, m: Placed, dmg: number, by: string, attacker?: Player, npc?: Npc) {
  const before = hpOf(m);
  if (before <= 0) return;
  // 🛡️ a working Shield Generator of the same team nearby halves the damage
  const team = this.teamOf(m.owner);
  if (this.save.data.modules.some(g => g.type === 'shieldgen' && g.powered && !isBroken(g) && Math.hypot(g.x - m.x, g.z - m.z) <= SHIELD_RADIUS && this.teamOf(g.owner) === team)) {
    dmg *= SHIELD_FACTOR;
    this.broadcast({ t: 'poof', x: m.x, y: heightAt(m.x, m.z) + 1.5, z: m.z, color: 0x38e0ff });
  }
  m.hp = Math.max(0, before - dmg);
  if (attacker || npc) lastRaidHit.set(m.owner, this.time);
  this.save.markDirty();
  this.broadcast({ t: 'mods', add: [this.modSnap(m)] });
  const def = MODULE_BY_ID[m.type];
  let lost = '';
  if (m.hp <= 0) {
    setDynamicSolids(m.id, moduleSolids(m));
    this.broadcast({ t: 'poof', x: m.x, y: heightAt(m.x, m.z) + 1, z: m.z, color: 0xff4f6a });
    const was = this.readyByTeam.get(team)?.total ?? 0;
    this.recompute();
    const now = this.readyByTeam.get(team)?.total ?? 0;
    if (now < was) lost = ` 🚀 Rocket readiness ${was}% → ${now}%.`;
    log.event(`[raid] ${ltag(by)} broke ${ltag(m.owner)}'s ${m.type} #${m.id}`);
    if (m.type === 'beacon' && (attacker || npc)) this.capture(m, by, attacker, npc); // a meteor breaks it but steals nothing
  }
  this.alarm(m, by, m.hp <= 0 ? `💥 ${by} broke your ${def.name}! Repair it with E.${lost}` : `🚨 ${by} ${npc ? 'are' : 'is'} attacking your ${def.name}!`);
}

/** Tell the owner's clan (or the owner) that their base is under attack — at most every 8 s per base. */
function alarm(this: World, m: Placed, by: string, text: string) {
  const t = this.time;
  const broke = isBroken(m);
  if (!broke && t - (lastAlarm.get(m.owner) ?? -99) < 8) return;
  lastAlarm.set(m.owner, t);
  const clan = this.clanOf(m.owner);
  const who = clan ? this.membersOnline(clan) : [this.findOnline(m.owner)].filter((x): x is Player => !!x);
  for (const o of who) this.send(o, { t: 'alarm', x: r2(m.x), z: r2(m.z), text: o.profile.name.toLowerCase() === m.owner ? text : `${text.replace('your', `${this.ownerName(m)}'s`)}`, by });
}

/** A Command Beacon was broken: the raiders take a share of its coins; a raiding clan occupies the base for a game day. */
function capture(this: World, m: Placed, by: string, attacker?: Player, npc?: Npc) {
  const loot = Math.floor((m.store ?? 0) * CAPTURE_SHARE);
  m.store = (m.store ?? 0) - loot;
  if (npc) { npc.carrying += loot; this.sys(`🏴‍☠️ Void Raiders broke ${this.ownerName(m)}'s Command Beacon and stole ${loot} coins!`); }
  else if (attacker) {
    const clan = this.clanOf(attacker.profile.name);
    const crew = clan ? this.membersOnline(clan).filter(o => Math.hypot(o.x - m.x, o.z - m.z) < RAID_RADIUS) : [attacker];
    const each = crew.length ? Math.floor(loot / crew.length) : 0;
    for (const o of crew) if (each) { o.profile.coins += each; this.send(o, { t: 'gain', amount: each, x: o.x, y: o.y + 2.4, z: o.z, what: 'captured coins' }); this.dirty(o); }
    if (clan) {
      m.occupiedBy = clan.id; m.occupiedUntil = Date.now() + OCCUPY_SECONDS * 1000;
      m.occupiers = [...clan.members]; // only the clan members of this moment share the income (no clan hopping)
      this.sys(`🏴 [${clan.tag}] captured ${this.ownerName(m)}'s base and took ${loot} coins! They get half of its greenhouse income for a day — unless the beacon is repaired.`);
    }
  }
  this.save.markDirty();
  this.broadcast({ t: 'mods', add: [this.modSnap(m)] });
}

/** The occupation of a base ends (time is over, or the owners repaired the beacon). */
function endOccupation(this: World, m: Placed, why: string) {
  const clan = m.occupiedBy ? this.clanById(m.occupiedBy) : undefined;
  delete m.occupiedBy; delete m.occupiedUntil; delete m.occupiers;
  this.save.markDirty();
  this.broadcast({ t: 'mods', add: [this.modSnap(m)] });
  this.sys(`🕊️ ${this.ownerName(m)}'s base is free again${clan ? ` from [${clan.tag}]` : ''}. ${why}`);
}

/** Income of a base (greenhouses): into the Command Beacon (+50%) if it works, otherwise into the Vault. Occupiers take their share. */
function payBase(this: World, owner: string, coins: number) {
  const mods = this.save.data.modules;
  const beacon = mods.find(b => b.type === 'beacon' && b.owner === owner);
  let n = coins;
  if (beacon?.occupiedBy) {
    const who = (beacon.occupiers ?? this.clanById(beacon.occupiedBy)?.members ?? []).filter(k => this.store.get(k));
    const share = Math.floor(coins * OCCUPY_SHARE), each = who.length ? Math.floor(share / who.length) : 0;
    if (each) {
      n -= each * who.length; // what can't be split evenly stays with the owner
      for (const k of who) { const prof = this.store.get(k)!; prof.vault += each; this.store.markDirty(k); const o = this.findOnline(k); if (o) this.sendYou(o); }
    }
  }
  if (beacon && !isBroken(beacon)) {
    beacon.store = Math.min(BEACON_CAP, (beacon.store ?? 0) + Math.round(n * BEACON_BONUS));
    this.save.markDirty();
    this.broadcast({ t: 'mods', add: [this.modSnap(beacon)] });
  } else {
    const prof = this.store.get(owner); if (!prof) return;
    prof.vault += n; this.store.markDirty(owner);
  }
  const pl = this.findOnline(owner); if (pl) this.sendYou(pl);
}

/** Nightfall: Void Raiders may raid the base of an online player who isn't their friend (tests the defenses — even without a clan). */
function startNpcRaids(this: World, only?: string) {
  const chance = only ? 1 : Number(process.env.LEO_NPC_RAID_CHANCE ?? 0.5);
  const raiders = this.npcs.filter(n => n.crew === 2 && n.alive && !n.follow && !n.raid);
  for (const p of this.players.values()) {
    if (!raiders.length) break;
    const k = key(p);
    if (only && k !== only) continue;
    if (this.teamPeaceful(this.teamOf(k))) continue; // 🌿 a team whose online players are all peaceful is left alone
    if (p.profile.friends[2] >= 20 || this.shieldDaysLeft(k) || this.save.data.modules.filter(m => m.owner === k).length < (only ? 1 : 4) || Math.random() >= chance) continue;
    const party = raiders.splice(0, 2);
    for (const n of party) n.raid = { owner: k, until: this.time + 150, nextHit: 0 };
    const m = this.save.data.modules.find(x => x.owner === k);
    if (m) this.alarm(m, 'Void Raiders', '🏴‍☠️ Void Raiders are coming to raid your base! Turrets, walls and friends can stop them — or befriend them.');
    log.event(`[raid] Void Raiders raid ${ltag(k)}`);
  }
}

/** The building a raiding NPC goes for (nearest working one of the target), or null when the raid is over. */
function npcRaidTarget(this: World, n: Npc): Placed | null {
  const r = n.raid; if (!r) return null;
  const owner = this.findOnline(r.owner);
  if (!this.night || this.time > r.until || !owner || this.teamPeaceful(this.teamOf(r.owner))) { n.raid = undefined; return null; }
  if (owner.profile.friends[2] >= 20) { n.raid = undefined; this.send(owner, { t: 'sys', text: `🏴‍☠️ ${n.name}: "Friends of the Raiders are left alone." The raid is over.` }); return null; }
  let best: Placed | null = null, bd = Infinity;
  for (const m of this.save.data.modules) {
    if (m.owner !== r.owner || isBroken(m)) continue;
    const d = Math.hypot(m.x - n.x, m.z - n.z); if (d < bd) { bd = d; best = m; }
  }
  if (!best) { n.raid = undefined; this.sys(`🏴‍☠️ The Void Raiders leave ${this.store.get(r.owner)?.name ?? r.owner}'s broken base.`); }
  return best;
}

/** A raiding NPC next to a building zaps it. */
function npcHitModule(this: World, n: Npc, m: Placed) {
  const r = n.raid!;
  if (this.time < r.nextHit) return;
  r.nextHit = this.time + 2;
  n.yaw = Math.atan2(m.x - n.x, m.z - n.z);
  this.broadcast({ t: 'zap', id: n.id, from: [r2(n.x), r2(n.y + 1.2), r2(n.z)], to: [r2(m.x), r2(heightAt(m.x, m.z) + 1), r2(m.z)], hit: true, kind: 'npc' });
  this.damageModule(m, 3, 'Void Raiders', undefined, n);
}

/** Move the coins stored in your Command Beacon to your Vault (safe). */
function onCollect(this: World, p: Player, id: number) {
  const m = this.save.data.modules.find(x => x.id === id);
  if (m?.type !== 'beacon' || m.owner !== key(p)) return;
  if (Math.hypot(m.x - p.x, m.z - p.z) > 6) return this.err(p, 'Walk closer to your beacon.');
  if (isBroken(m)) return this.err(p, 'Repair the beacon first.');
  const busy = this.underAttack(m.owner);
  if (busy) return this.err(p, `Your base is under attack — you can empty the beacon in ${busy} s.`);
  const n = Math.floor(m.store ?? 0);
  if (!n) return;
  m.store = 0; p.profile.vault += n;
  this.save.markDirty();
  this.broadcast({ t: 'mods', add: [this.modSnap(m)] });
  this.send(p, { t: 'gain', amount: n, x: m.x, y: heightAt(m.x, m.z) + 3, z: m.z, what: 'to your Vault' });
  this.dirty(p);
}

/** Repair a building (owner or clan mate, next to it). Costs half its price × the damaged part. */
/** 🧱 E next to your team's full-health wall or gate: reinforce it with ore from the team's storage (level 2, then 3). */
function onReinforce(this: World, p: Player, id: number) {
  const m = this.save.data.modules.find(x => x.id === id);
  if (!m || !reinforceable(m.type)) return;
  const k = this.teamOf(p.profile.name);
  if (this.teamOf(m.owner) !== k) return this.err(p, 'You can reinforce only your team\'s walls.');
  if (Math.hypot(m.x - p.x, m.z - p.z) > 6) return this.err(p, 'Walk closer.');
  const lvl = m.lvl ?? 1;
  if (lvl >= 3) return this.err(p, 'This wall is already as strong as it gets (level 3).');
  if (hpOf(m) < maxHpOf(m)) return this.err(p, 'Repair it first (E).');
  const res = (this.teamState(k).res ??= { ore: 0, ice: 0, fuel: 0 }), need = REINFORCE_ORE[lvl];
  if (res.ore < need) return this.err(p, `Reinforcing needs ${need} ⛏️ ore (your team has ${res.ore}). Build a Mine on an ore deposit.`);
  res.ore -= need; m.lvl = lvl + 1; delete m.hp; this.save.markDirty();
  this.broadcast({ t: 'mods', add: [this.modSnap(m)] });
  this.broadcast({ t: 'poof', x: m.x, y: heightAt(m.x, m.z) + 1, z: m.z, color: 0xffb06a });
  this.send(p, { t: 'sys', text: `🧱 ${MODULE_BY_ID[m.type].name} reinforced to level ${m.lvl} (${maxHpOf(m)} HP, −${need} ore).` });
  this.updateTeams(true);
}

function onRepair(this: World, p: Player, id: number) {
  const m = this.save.data.modules.find(x => x.id === id);
  if (!m) return;
  const mine = this.clanOf(p.profile.name);
  if (m.owner !== key(p) && !mine?.members.includes(m.owner)) return this.err(p, 'You can repair only your own or your clan\'s buildings.');
  if (Math.hypot(m.x - p.x, m.z - p.z) > 6) return this.err(p, 'Walk closer to repair it.');
  const cost = this.roleOf(p.profile.name) === 'engineer' ? Math.ceil(repairCost(m) / 2) : repairCost(m); // 🔧 engineers repair for half
  if (!cost) return;
  const busy = this.underAttack(m.owner);
  if (busy) return this.err(p, `Under attack — repairs are possible ${busy} s after the last hit.`);
  if (p.profile.coins + p.profile.vault < cost) return this.err(p, `Repair costs ${cost} Levi Coins.`);
  const wasBroken = isBroken(m);
  this.pay(p, cost);
  delete m.hp; delete m.hqPaid;
  this.save.markDirty();
  this.broadcast({ t: 'mods', add: [this.modSnap(m)] });
  this.broadcast({ t: 'poof', x: m.x, y: heightAt(m.x, m.z) + 0.5, z: m.z, color: 0x5cff9d });
  if (wasBroken) { setDynamicSolids(m.id, moduleSolids(m)); this.recompute(); }
  if (m.type === 'beacon' && m.occupiedBy) this.endOccupation(m, `${p.profile.name} repaired the beacon!`);
  this.send(p, { t: 'sys', text: `🔧 ${MODULE_BY_ID[m.type].name} repaired (−${cost} coins).` });
  this.dirty(p);
}

declare module '../room' {
  interface World {
    raidBlocker: typeof raidBlocker; onReinforce: typeof onReinforce; aimModule: typeof aimModule; zapModule: typeof zapModule;
    shieldDaysLeft: typeof shieldDaysLeft; underAttack: typeof underAttack; sayWhy: typeof sayWhy;
    damageModule: typeof damageModule; alarm: typeof alarm; onRepair: typeof onRepair;
    capture: typeof capture; endOccupation: typeof endOccupation; payBase: typeof payBase; onCollect: typeof onCollect;
    startNpcRaids: typeof startNpcRaids; ownerName: typeof ownerName; npcRaidTarget: typeof npcRaidTarget; npcHitModule: typeof npcHitModule;
  }
}

export const raidsMethods = { shieldDaysLeft, underAttack, sayWhy, ownerName, raidBlocker, aimModule, zapModule, damageModule, alarm, onRepair, onReinforce, capture, endOccupation, payBase, onCollect, startNpcRaids, npcRaidTarget, npcHitModule };
