// World system: building (methods of World, split out of room.ts)
import { RANGE, } from '../../shared/config';
import { heightAt, } from '../../shared/terrain';
import { camps, setDynamicSolids } from '../../shared/world';
import { canBuild, nodeForModule } from '../../shared/learning/tech';
import { isTuned, TUNE_MUL, TURRET_RANGE, TURRET_TUNED_RANGE } from '../../shared/learning/tune';
import { mkTopicOf } from '../../shared/upgrades';
import { buildPrice, greenhouseGrowth, hpOf, isBroken, maxHpOf, isModuleId, wattsOf, turretRange, MODULE_BY_ID, MODULE_INDEX, MAX_MODULES_ON_PLANET, computePowerTeams, moduleSolids, placementError, snap, type ModuleId, type Placed } from '../../shared/buildings';
import { isHostile, } from '../../shared/crews';
import { currentMission, wants, type MissionEvent } from '../../shared/missions';
import { LifeState, type ModSnap, } from '../../shared/protocol';
import type { World } from '../room';
import { r2, type Player, } from './common';

function listModules(this: World, owner: string) { return this.save.data.modules.filter(m => m.owner === owner); }

function adminRemoveModule(this: World, id: number) {
  const mods = this.save.data.modules, i = mods.findIndex(m => m.id === id);
  if (i < 0) return false;
  const m = mods[i]; mods.splice(i, 1); this.save.markDirty();
  setDynamicSolids(m.id, null);
  this.broadcast({ t: 'mods', rem: [m.id] });
  this.recompute();
  return true;
}

// ---------- building ----------
function modSnap(this: World, m: Placed): ModSnap {
  return [m.id, MODULE_INDEX[m.type], m.x, m.z, m.rot, m.owner, m.powered ? 1 : 0, Math.round((hpOf(m) / maxHpOf(m)) * 100), m.occupiedBy ?? 0, Math.floor(m.store ?? 0), m.lvl ?? 1, isTuned(m) ? 1 : 0, m.mk ?? 1];
}

/** Recompute power (team grids) and every team's readiness; tell players about changes. */
function recompute(this: World, announce = true) {
  const mods = this.save.data.modules;
  const before = new Map(mods.map(m => [m.id, !!m.powered]));
  computePowerTeams(mods, this.teamFn(), this.night, this.turboMul()); // what really runs right now (batteries at night)
  const changed = mods.filter(m => before.get(m.id) !== !!m.powered);
  if (announce && changed.length) this.broadcast({ t: 'mods', add: changed.map(m => this.modSnap(m)) });
  // readiness counts the daytime setup (so it doesn't drop every night); on 🌙 levels machines must also run at night
  this.updateTeams(announce);
  if (announce) { this.checkPowerMissions(); this.checkNovaColonies(); }
}

/** State missions about watts and machines (measured, not counted): "4 machines on ONE panel" (by day), "machines running at night",
 *  "1200 W used at night", "a Greenhouse with full light, water and CO₂". Checked only for players whose mission waits for one. */
const POWER_EVENTS: MissionEvent[] = ['panel_load', 'night_machines', 'night_watts', 'perfect_greenhouse'];
function checkPowerMissions(this: World) {
  const want = new Map<string, Player[]>();
  for (const p of this.players.values()) {
    const m = currentMission(p.profile.mission);
    if (!POWER_EVENTS.some(ev => wants(m, p.profile.mission, ev))) continue;
    const k = p.profile.name.toLowerCase();
    want.set(k, [...(want.get(k) ?? []), p]);
  }
  if (!want.size) return;
  const day = this.save.data.modules.map(m => ({ ...m }));
  const rep = computePowerTeams(day, this.teamFn(), false);
  for (const [owner, ps] of want) for (const p of ps) {
    const before = JSON.stringify(p.profile.mission);
    let best = 0;
    for (const m of day) { const g = rep.get(m.id); if (m.type === 'solar' && m.owner === owner && g?.sources === 1) best = Math.max(best, g.count); }
    if (best) this.event(p, 'panel_load', best);
    // 🌱 limiting factor: the best own greenhouse by day (growth 1 = light, water and CO₂ all full)
    if (day.some(m => m.type === 'greenhouse' && m.owner === owner && !isBroken(m) && greenhouseGrowth(m, day).growth >= 1)) this.event(p, 'perfect_greenhouse', 1);
    if (this.night) {
      const running = this.save.data.modules.filter(m => m.owner === owner && MODULE_BY_ID[m.type].needsPower && m.powered);
      if (running.length) {
        this.event(p, 'night_machines', running.length);
        this.event(p, 'night_watts', running.reduce((a, m) => a + wattsOf(m), 0)); // ⚡ real watts: what the machines draw from the batteries
      }
    }
    if (JSON.stringify(p.profile.mission) !== before) this.sendYou(p);
  }
}

/** Spam guard: at most 12 build tries per 3 s per player (there is no building limit, but the server must stay fast). */
const buildTimes = new Map<number, number[]>();
/** Forget per-connection state when a player leaves (player ids are new on every join). */
export function forgetBuildPlayer(p: Player) { buildTimes.delete(p.id); }
const BUILD_RATE = Number(process.env.LEO_BUILD_RATE ?? 12);
const INCOME_EVERY = Number(process.env.LEO_INCOME_EVERY ?? 30); // greenhouses pay, mines dig, fuel plants work (seconds)

function onBuild(this: World, p: Player, type: ModuleId, x: number, z: number, rot: number) {
  const now = Date.now(), recent = (buildTimes.get(p.id) ?? []).filter(x0 => now - x0 < 3000);
  if (recent.length >= BUILD_RATE) return this.err(p, 'Slow down a little — building too fast.');
  recent.push(now); buildTimes.set(p.id, recent);
  const def = isModuleId(type) ? MODULE_BY_ID[type] : undefined;
  if (!def || ![x, z, rot].every(Number.isFinite) || p.life !== LifeState.Alive) return;
  if (!canBuild(type, p.profile.learn.nodes)) {
    const n = nodeForModule(type)!;
    return this.err(p, `🔬 Learn it first: research "${n.icon} ${n.title}" in the Molly Institute (plaza).`);
  }
  x = snap(x); z = snap(z); rot = ((Math.round(rot) % 4) + 4) % 4;
  if (Math.hypot(x - p.x, z - p.z) > RANGE.build + 0.5) return this.err(p, 'Walk closer to where you want to build.');
  const owner = p.profile.name.toLowerCase();
  const mods = this.save.data.modules;
  if (mods.length >= MAX_MODULES_ON_PLANET) return this.err(p, 'The planet is full of buildings!');
  if (type === 'beacon' && mods.some(m => m.type === 'beacon' && m.owner === owner)) return this.err(p, 'You already have a Command Beacon (one per player).');
  const e = placementError(type, x, z, mods, camps);
  if (e) return this.err(p, e);
  // don't build on top of a player or bot
  for (const o of this.players.values()) if (Math.hypot(o.x - x, o.z - z) < def.radius + 0.6 && type !== 'pad') return this.err(p, 'Someone is standing there.');
  const owned = mods.reduce((n, o) => n + (o.owner === owner ? 1 : 0), 0);
  const price = buildPrice(type, owned, this.roleOf(p.profile.name) === 'engineer'); // 🔧 engineers build 10% cheaper; 🧮 +2% per building after 60
  if (p.profile.coins + p.profile.vault < price) return this.err(p, `Need ${price - p.profile.coins - p.profile.vault} more Levi Coins.`);
  this.pay(p, price);
  this.metric(p, 'build_coins', price, type);
  const m: Placed = { id: this.save.data.nextId++, type, x, z, rot, owner };
  const mkT = mkTopicOf(type), mk = mkT ? p.profile.learn.mk?.[mkT] ?? 1 : 1;
  if (mk > 1) m.mk = mk; // ⬆️ the owner's Mk II / Mk III research
  mods.push(m); this.save.markDirty();
  setDynamicSolids(m.id, moduleSolids(m));
  const was = new Map(mods.map(o => [o.id, !!o.powered]));
  computePowerTeams(mods, this.teamFn(), this.night, this.turboMul());
  const dayOn = new Map(this.dayPower().map(d => [d.id, !!d.powered]));
  this.broadcast({ t: 'mods', add: [this.modSnap(m)] });
  // every machine the new building switched on or off (a Solar Panel built AFTER its machines: recompute() below sees no change any more)
  const flipped = mods.filter(o => o !== m && was.get(o.id) !== !!o.powered);
  if (flipped.length) this.broadcast({ t: 'mods', add: flipped.map(o => this.modSnap(o)) });
  this.broadcast({ t: 'poof', x, y: heightAt(x, z) + 0.5, z, color: 0x38e0ff });
  this.event(p, 'build_any');
  if (type === 'solar') this.event(p, 'build_solar');
  if (type === 'oxygen' && dayOn.get(m.id)) this.event(p, 'build_oxygen');
  if (type === 'solar') for (const o of mods) if (o.type === 'oxygen' && o.owner === owner && dayOn.get(o.id)) { this.event(p, 'build_oxygen'); break; }
  this.recompute();
  if (def.needsPower && !dayOn.get(m.id)) this.send(p, { t: 'sys', text: `⚡ ${def.name} has no power: it needs ${wattsOf(m)} W, and no Solar Panel within 14 m has ${wattsOf(m)} W to spare (one panel = 900 W).` });
  else if (def.needsPower && !m.powered) this.send(p, { t: 'sys', text: `🌙 ${def.name} is off for the night — a Battery near a Solar Panel gives 600 W at night.` });
  this.dirty(p);
}

function onDemolish(this: World, p: Player, id: number) {
  const mods = this.save.data.modules;
  const i = mods.findIndex(m => m.id === id);
  if (i < 0) return;
  const m = mods[i];
  if (m.owner !== p.profile.name.toLowerCase()) return this.err(p, 'You can only remove your own buildings.');
  if (Math.hypot(m.x - p.x, m.z - p.z) > RANGE.build + 0.5) return this.err(p, 'Walk closer.');
  const busy = this.underAttack(m.owner);
  if (busy) return this.err(p, `Your base is under attack — you can remove buildings in ${busy} s.`);
  if (m.type === 'beacon' && m.store) { p.profile.vault += Math.floor(m.store); this.send(p, { t: 'sys', text: `📡 The ${Math.floor(m.store)} coins from the beacon went to your Vault.` }); }
  mods.splice(i, 1); this.save.markDirty();
  setDynamicSolids(m.id, null);
  const refund = Math.floor((MODULE_BY_ID[m.type].price / 2) * (hpOf(m) / maxHpOf(m))); // broken buildings give nothing back
  p.profile.coins += refund;
  this.broadcast({ t: 'mods', rem: [m.id] });
  this.broadcast({ t: 'poof', x: m.x, y: heightAt(m.x, m.z) + 0.5, z: m.z, color: 0xffa040 });
  this.recompute();
  this.send(p, { t: 'sys', text: `Removed ${MODULE_BY_ID[m.type].name}. Refund: ${refund} coins.` });
  this.dirty(p);
}

function tickBuildings(this: World) {
  const t = this.time;
  const mods = this.save.data.modules;
  // laser turrets
  for (const m of mods) {
    if (m.type !== 'turret' || !m.powered) continue;
    if ((this.turretNext.get(m.id) ?? 0) > t) continue;
    const y = heightAt(m.x, m.z) + 2.1;
    let target: { x: number; y: number; z: number; hit: () => void } | null = null, bd = turretRange(m) + (isTuned(m) ? TURRET_TUNED_RANGE - TURRET_RANGE : 0); // ⬆️ Mk and 🔧 tuning reach farther
    for (const b of this.bots) {
      if (!b.alive || (b.siege && this.siege?.alone !== undefined)) continue; // a paused siege is paused for both sides
      const d = Math.hypot(b.x - m.x, b.z - m.z);
      if (d < bd) { bd = d; target = { x: b.x, y: b.y + 0.8, z: b.z, hit: () => { b.hp -= 1; if (b.hp <= 0) { const owner = this.findOnline(m.owner); this.killBot(b, owner); } } }; }
    }
    const owner = this.findOnline(m.owner);
    // enemy raiders: players of a clan at war with the owner's clan, in Battle Mode, at night
    const ownerClan = this.clanOf(m.owner);
    if (ownerClan && this.night) for (const o of this.players.values()) {
      if (o.life !== LifeState.Alive || !o.battle) continue;
      const oc = this.clanOf(o.profile.name);
      if (!oc || this.relBetween(ownerClan.id, oc.id) !== 'war') continue;
      const d = Math.hypot(o.x - m.x, o.z - m.z);
      if (d < bd) { bd = d; target = { x: o.x, y: o.y + 1.1, z: o.z, hit: () => this.hurt(o, 1, (o.x - m.x) / Math.max(d, 0.1) * 6, (o.z - m.z) / Math.max(d, 0.1) * 6, undefined, m) }; }
    }
    if (owner) for (const n of this.npcs) {
      if (!n.alive || !isHostile(n.crew, owner.profile.friends[n.crew], this.night)) continue;
      const d = Math.hypot(n.x - m.x, n.z - m.z);
      if (d < bd) { bd = d; target = { x: n.x, y: n.y + 1.1, z: n.z, hit: () => this.hitNpc(n, owner, 1, 0, 0, true) }; }
    }
    if (!target) continue;
    this.turretNext.set(m.id, t + 1.5);
    target.hit();
    this.broadcast({ t: 'zap', id: m.id, from: [m.x, r2(y), m.z], to: [r2(target.x), r2(target.y), r2(target.z)], hit: true, kind: 'turret' });
  }
  // greenhouses pay their owners
  if (t >= this.nextIncomeAt) {
    this.nextIncomeAt = t + INCOME_EVERY;
    for (const [id, at] of this.turretNext) if (at <= t) this.turretNext.delete(id); // ready turrets need no entry (demolished ones neither)
    const pay = new Map<string, number>();
    const tf = this.teamFn(), team = new Map<string, Placed[]>();
    for (const m of mods) { const k = tf(m.owner); const g = team.get(k); if (g) g.push(m); else team.set(k, [m]); }
    for (const m of mods) if (m.type === 'greenhouse' && m.powered) { const c = greenhouseGrowth(m, team.get(tf(m.owner))!).coins + ((m.mk ?? 1) - 1); /* ⬆️ Mk: +1 / +2 */ pay.set(m.owner, Math.min(25, (pay.get(m.owner) ?? 0) + (isTuned(m) ? Math.ceil(c * TUNE_MUL) : c))); }
    // 🔧 tuning wears off
    const now = Date.now(), ended = mods.filter(m => m.tunedUntil !== undefined && m.tunedUntil <= now);
    for (const m of ended) delete m.tunedUntil;
    if (ended.length) { this.save.markDirty(); this.broadcast({ t: 'mods', add: ended.map(m => this.modSnap(m)) }); this.recompute(); }
    for (const [owner, n] of pay) this.payBase(owner, n);
    this.produceResources();
    if (pay.size) this.store.markDirty();
  }
  // occupations end after a game day
  for (const m of mods) if (m.occupiedBy && (m.occupiedUntil ?? 0) < Date.now()) this.endOccupation(m, 'The occupation is over.');
}

declare module '../room' {
  interface World {
    listModules: typeof listModules;
    adminRemoveModule: typeof adminRemoveModule;
    modSnap: typeof modSnap;
    checkPowerMissions: typeof checkPowerMissions;
    recompute: typeof recompute;
    onBuild: typeof onBuild;
    onDemolish: typeof onDemolish;
    tickBuildings: typeof tickBuildings;
  }
}

export const buildingMethods = { checkPowerMissions, listModules, adminRemoveModule, modSnap, recompute, onBuild, onDemolish, tickBuildings };
