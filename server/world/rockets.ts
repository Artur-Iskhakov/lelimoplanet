// World system: every team builds its own rocket base. A team = a clan, or all players without a clan ("Free Colonists").
// Each team has its own Planet Readiness, rocket level and Landing Pad; power works only inside a team.
// The race: who lands their ships first. Rewards are paid once per player per level (no farming by switching clans).
import { computePowerTeams, maxHpOf, FIT_MINUTES, FREE_TEAM, GYM_SECONDS, isBroken, MODULE_BY_ID, readiness, STAGES, type Placed, type TeamOf } from '../../shared/buildings';
import { r2 } from './common';
import { levelRules, rocketLevel } from '../../shared/levels';
import { DEPOSITS, ICE_PER_FUEL, MINE_REACH, RES_CAP, type TeamRes } from '../../shared/resources';
import { TICK_HZ } from '../../shared/config';
import { heightAt } from '../../shared/terrain';
import type { RaceRow, ReadyView } from '../../shared/protocol';
import { CARGO_LOAD, libiStage, onNova } from '../../shared/planets';
import { TOY_TURBO_MUL } from '../../shared/toymoon';
import { isTuned } from '../../shared/learning/tune';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import type { Player } from './common';

/** lastLanding: when this team's last ship landed (ms) */
export interface TeamState { level: number; landed: boolean; lastLanding?: number; /** ⏳ seconds of play left on a level with a deadline */ deadline?: number; /** ⛏️ the team's storage */ res?: TeamRes; /** 🪐 storage on Libi Planet (Cargo Launchers ship it home) */ libiRes?: TeamRes; /** 🚩 highest Libi colony stage reached */ libi?: number; /** ⏱️ seconds played (someone of the team online) and real time since this level began — to tune the levels */ playSecs?: number; levelSince?: number; /** 🧸🔋 a little one on Toy Moon charged the batteries: +25% at night until then (ms) */ turboUntil?: number; /** ☠️ sieges this team has had (the first one is a practice siege) */ sieges?: number; /** ⏳ seconds of play left before the first siege may come (set when the team first has enough buildings) */ siegeWait?: number; /** 🎉 stages finished once already, as "level:stage" (the celebration comes only the first time) */ stagesDone?: string[] }

// a team lands at most one ship per 10 minutes (an over-built base can't land L1, L2, L3… in a row)
const LANDING_PAUSE_MS = Number(process.env.LEO_LANDING_PAUSE ?? 600) * 1000;
// a player gets a landing reward only after building for the team for a while (no instant rewards for new joiners)
const TEAM_MIN_MS = Number(process.env.LEO_TEAM_MIN ?? 600) * 1000;
// tests: shorter level deadlines and workouts
const deadlineOf = (lv: { deadline: number }) => (lv.deadline ? Number(process.env.LEO_DEADLINE ?? lv.deadline) : undefined);
const GYM_SECS = Number(process.env.LEO_GYM_SECONDS ?? GYM_SECONDS);
const zero = (): ReadyView => ({ parts: [0, 0, 0, 0], total: 0, stage: 0, landed: false, level: 1 });

/** Function owner → team key, built from the clans right now. */
function teamFn(this: World): TeamOf {
  const by = new Map<string, string>();
  for (const c of this.clans()) for (const m of c.members) by.set(m, `c${c.id}`);
  return owner => by.get(owner.toLowerCase()) ?? FREE_TEAM;
}
function teamOf(this: World, owner: string) { return this.teamFn()(owner); }
function teamState(this: World, k: string): TeamState {
  const t = (this.save.data.teams ??= {});
  return (t[k] ??= { level: 1, landed: false });
}
function teamLabel(this: World, k: string) {
  if (k === FREE_TEAM) return { name: 'Free Colonists', tag: 'FREE', color: 0xdfe4ee };
  const c = this.clanById(Number(k.slice(1)));
  return c ? { name: c.name, tag: c.tag, color: c.color } : { name: '?', tag: '?', color: 0x888888 };
}
function teamPlayers(this: World, k: string): Player[] {
  const tf = this.teamFn();
  return [...this.players.values()].filter(p => tf(p.profile.name) === k);
}
function tellTeam(this: World, k: string, text: string) { for (const p of this.teamPlayers(k)) this.send(p, { t: 'sys', text }); }
function readyFor(this: World, p: Player): ReadyView {
  const k = this.teamOf(p.profile.name), st = this.teamState(k);
  return this.readyByTeam.get(k) ?? { ...zero(), level: st.level, landed: st.landed, deadline: st.deadline !== undefined ? Math.ceil(st.deadline) : undefined };
}
/** The team's working Landing Pad (the first one built). */
function teamPad(this: World, k: string): Placed | undefined {
  const tf = this.teamFn();
  const pads = this.save.data.modules.filter(m => m.type === 'pad' && tf(m.owner) === k && !onNova(m.x)); // the home pad is on Leo Planet
  return pads.find(m => !isBroken(m)) ?? pads[0];
}

/** Copies of all modules with their power by day and at night (team grids). */
function dayPower(this: World): Placed[] { const c = this.save.data.modules.map(m => ({ ...m })); computePowerTeams(c, this.teamFn(), false); return c; }
function nightPower(this: World): Placed[] { const c = this.save.data.modules.map(m => ({ ...m })); computePowerTeams(c, this.teamFn(), true, this.turboMul()); return c; }
/** 🧸🔋 Toy Moon turbo: a team's batteries give +25% at night while a little one's charge lasts. */
function turboMul(this: World) { const now = Date.now(); return (k: string) => ((this.teamState(k).turboUntil ?? 0) > now ? TOY_TURBO_MUL : 1); }

/** Readiness of every team; tells teams about changes, lands ships, updates the race. */
function updateTeams(this: World, announce: boolean) {
  const tf = this.teamFn();
  const day = this.dayPower(), night = this.nightPower();
  const byTeam = new Map<string, { day: Placed[]; night: Placed[] }>();
  day.forEach((m, i) => { const k = tf(m.owner); const g = byTeam.get(k) ?? { day: [], night: [] }; g.day.push(m); g.night.push(night[i]); byTeam.set(k, g); });
  const keys = new Set([FREE_TEAM, ...byTeam.keys(), ...this.readyByTeam.keys()]);
  let raceChanged = false;
  for (const k of keys) {
    const st = this.teamState(k), lv = rocketLevel(st.level), g = byTeam.get(k) ?? { day: [], night: [] };
    const res = (st.res ??= { ore: 0, ice: 0, fuel: 0 });
    const r = readiness(g.day, lv, lv.night ? g.night : undefined, res.fuel);
    const libi = libiStage(g.day.filter(m => onNova(m.x) && !isBroken(m)).map(m => m.type));
    const view: ReadyView = { parts: r.parts, total: r.total, stage: r.stage, landed: st.landed, level: lv.n, miss: r.miss, broken: g.day.filter(isBroken).length, deadline: st.deadline !== undefined ? Math.ceil(st.deadline) : undefined, res: { ...res },
      libiRes: st.libiRes ? { ...st.libiRes } : undefined, libi: libi || undefined };
    const had = this.readyByTeam.get(k), old = had ?? zero();
    this.readyByTeam.set(k, view);
    if (!g.day.length && k !== FREE_TEAM) this.readyByTeam.delete(k);
    if (!had !== !this.readyByTeam.has(k) || old.total !== view.total || old.level !== view.level || old.libi !== view.libi) raceChanged = true;
    // 🎉 a stage finished for the first time (per rocket level): the team's players get a celebration
    for (let i = 0; i < 4; i++) if (r.parts[i] >= 25 && !(st.stagesDone ??= []).includes(`${lv.n}:${i}`)) {
      st.stagesDone.push(`${lv.n}:${i}`); this.save.markDirty();
      if (announce) for (const p of this.teamPlayers(k)) this.send(p, { t: 'stage', n: i, title: STAGES[i].name });
    }
    if (!announce) continue;
    const resChanged = JSON.stringify(old.res) !== JSON.stringify(view.res) || JSON.stringify(old.libiRes) !== JSON.stringify(view.libiRes) || old.libi !== view.libi;
    if (old.total !== view.total || old.level !== view.level || old.landed !== view.landed || old.broken !== view.broken || old.miss !== view.miss || resChanged) for (const p of this.teamPlayers(k)) this.send(p, { t: 'ready', r: view });
    if (old.level === view.level) for (let i = 0; i < 4; i++) if (old.parts[i] < 25 && r.parts[i] >= 25) {
      this.tellTeam(k, `🌍 Your base: stage ${STAGES[i].icon} ${STAGES[i].name.toUpperCase()} complete! (${r.total}%)`);
      for (const p of this.teamPlayers(k)) { this.event(p, 'stage_done'); this.sendYou(p); }
    }
    if (r.total >= 100 && Date.now() - Math.max(this.landingAt.get(k) ?? 0, st.lastLanding ?? 0) > LANDING_PAUSE_MS) this.landShip(k);
  }
  if (announce && raceChanged) this.sendRace();
}

function raceRows(this: World): RaceRow[] {
  const rows: RaceRow[] = [], tf = this.teamFn();
  const freeHasBase = this.save.data.modules.some(m => tf(m.owner) === FREE_TEAM);
  for (const [k, v] of this.readyByTeam) {
    const l = this.teamLabel(k), st = this.teamState(k);
    if (k === FREE_TEAM && !v.total && !st.landed && !freeHasBase) continue;
    rows.push([k, l.name, l.tag, l.color, v.level, v.total, st.landed ? this.teamPad(k)?.id ?? 0 : 0, v.libi ?? 0]);
  }
  return rows.sort((a, b) => b[4] - a[4] || b[5] - a[5]);
}
function sendRace(this: World, to?: Player) {
  const msg = { t: 'race' as const, rows: this.raceRows() };
  if (to) this.send(to, msg); else this.broadcast(msg);
}

/** A team's ship lands: everyone sees it; the team's online players get the reward (once per player per level). */
function landShip(this: World, k: string) {
  const st = this.teamState(k), lv = rocketLevel(st.level), next = rocketLevel(lv.n + 1), l = this.teamLabel(k);
  this.landingAt.set(k, Date.now());
  st.landed = true; st.level = next.n; st.lastLanding = Date.now();
  if (lv.fuel && st.res) st.res.fuel = Math.max(0, st.res.fuel - lv.fuel); // ⛽ the ship tanks up
  st.deadline = deadlineOf(next); // ⏳ Lev's level 5: hurry!
  this.logLevelTime(k, lv.n, 'landed');
  const firsts = (this.save.data.raceFirsts ??= {});
  const first = !firsts[lv.n];
  if (first) firsts[lv.n] = l.tag;
  this.save.markDirty();
  const pad = this.teamPad(k);
  if (pad) this.broadcast({ t: 'colony', x: pad.x, y: heightAt(pad.x, pad.z), z: pad.z, lv: lv.n, pad: pad.id, team: k, tag: l.tag });
  const reward = first ? Math.round(lv.reward * 1.5) : lv.reward;
  this.sys(`${lv.icon}🎉 [${l.tag}] ${l.name} landed the ${lv.name.toUpperCase()} (level ${lv.n})!${first ? ' 🥇 FIRST in the race — +50% reward!' : ''}`);
  for (const p of this.teamPlayers(k)) {
    const paid = (p.profile.rocketPaid ??= []);
    if (lv.n === 1 && this.save.data.paidBefore && Date.parse(p.profile.createdAt) < this.save.data.paidBefore && !paid.includes(1)) paid.push(1);
    if (paid.includes(lv.n)) { this.send(p, { t: 'sys', text: `(You already got the level ${lv.n} reward before — each level pays once.)` }); continue; }
    if (Date.now() - (p.profile.teamSince ?? 0) < TEAM_MIN_MS) { this.send(p, { t: 'sys', text: '(You joined this team just now — rewards go to players who built for it for 10+ minutes.)' }); continue; }
    paid.push(lv.n); p.profile.vault += reward;
    this.send(p, { t: 'gain', amount: reward, x: p.x, y: p.y + 2.5, z: p.z, what: lv.name.toUpperCase() }); this.sendYou(p);
  }
  this.store.markDirty();
  this.tellTeam(k, `${next.icon} NEW ORDER from HQ — Level ${next.n}: build the base for the ${next.name}. ${next.story} ${levelRules(next).join(' ')}`);
  log.info(`[level] [${ltag(l.tag)}] landed; now level ${next.n}`);
  this.recompute(); // readiness is counted again for the new level (the bar drops, so it can't land twice)
}

/** Host: set a team's rocket level (1 = Colony Ship). */
/** ⏱️ Remember how long a team played a level (for tuning the level rules — e.g. Lev's 60-minute deadline on level 5). */
function logLevelTime(this: World, k: string, level: number, how: 'landed' | 'out of time') {
  const st = this.teamState(k), l = this.teamLabel(k);
  const play = Math.round((st.playSecs ?? 0) / 60), real = st.levelSince ? Math.round((Date.now() - st.levelSince) / 60000) : undefined;
  const list = (this.save.data.levelTimes ??= []);
  list.push({ team: l.tag, level, how, playMin: play, realMin: real, at: new Date().toISOString() });
  if (list.length > 200) list.splice(0, list.length - 200);
  log.info(`[level-time] [${ltag(l.tag)}] level ${level} ${how}: ${play} min of play${real !== undefined ? `, ${real} min real time` : ''}`);
  st.playSecs = 0; st.levelSince = Date.now(); this.save.markDirty();
}

function setLevel(this: World, k: string, n: number) {
  const st = this.teamState(k);
  st.level = Math.max(1, Math.floor(n)); st.landed = st.landed || n > 1; st.deadline = deadlineOf(rocketLevel(st.level)); this.save.markDirty();
  this.recompute();
  for (const p of this.teamPlayers(k)) this.send(p, { t: 'ready', r: this.readyFor(p) });
}

/** Remember which team each online player builds for, and since when (rewards need 10+ minutes in a team). */
function trackTeams(this: World) {
  const tf = this.teamFn();
  for (const p of this.players.values()) {
    const k = tf(p.profile.name);
    if (p.profile.teamKey === k) continue;
    // first time (saves from before v2.0): count from when they joined their clan, or from the start for players without a clan
    const since = p.profile.teamKey === undefined ? (k === FREE_TEAM ? Date.parse(p.profile.createdAt) : this.clanOf(p.profile.name)?.joined?.[p.profile.name.toLowerCase()]) : undefined;
    p.profile.teamKey = k; p.profile.teamSince = since || Date.now(); this.store.markDirty(p.profile.name);
  }
}

/** Clans changed (founded, joined, left, merged, disbanded): power grids and readiness change with them. */
function teamsChanged(this: World) {
  this.trackTeams();
  const live = new Set(this.clans().map(c => `c${c.id}`));
  for (const k of Object.keys(this.save.data.teams ?? {})) if (k !== FREE_TEAM && !live.has(k)) delete this.save.data.teams![k];
  for (const k of [...this.readyByTeam.keys()]) if (k !== FREE_TEAM && !live.has(k)) this.readyByTeam.delete(k);
  this.recompute();
  for (const p of this.players.values()) this.send(p, { t: 'ready', r: this.readyFor(p) });
  this.sendRace();
}

/** Every 30 s: Mines dig their deposits; Fuel Plants turn ice into rocket fuel; 🪐 on Libi Planet everything goes into the
 *  Libi storage — Crystal Refineries add fuel there, and Cargo Launchers fly it home to the team's storage. */
function produceResources(this: World) {
  const tf = this.teamFn();
  let changed = false;
  const store = (m: Placed) => { const st = this.teamState(tf(m.owner)); return onNova(m.x) ? (st.libiRes ??= { ore: 0, ice: 0, fuel: 0 }) : (st.res ??= { ore: 0, ice: 0, fuel: 0 }); };
  for (const m of this.save.data.modules) {
    if (m.type !== 'mine' || !m.powered) continue;
    const dep = DEPOSITS.find(d => Math.hypot(d.x - m.x, d.z - m.z) <= MINE_REACH + 0.5); if (!dep) continue;
    const res = store(m);
    res[dep.kind] = Math.max(res[dep.kind], Math.min(RES_CAP, res[dep.kind] + (dep.rich ? 2 : 1) + (isTuned(m) ? 1 : 0))); changed = true; // 🔧 a tuned mine digs +1; a stock above the cap (two clans merged) stays
  }
  for (const m of this.save.data.modules) {
    if (!m.powered || (m.type !== 'fuelplant' && m.type !== 'refinery')) continue;
    const res = store(m);
    if (res.fuel >= RES_CAP) continue;
    if (m.type === 'refinery') { res.fuel++; changed = true; }
    else for (let k = isTuned(m) ? 2 : 1; k > 0 && res.ice >= ICE_PER_FUEL && res.fuel < RES_CAP; k--) { res.ice -= ICE_PER_FUEL; res.fuel++; changed = true; } // 🔧 tuned: twice as fast
  }
  for (const m of this.save.data.modules) {
    if (m.type !== 'cargo' || !m.powered || !onNova(m.x)) continue;
    const st = this.teamState(tf(m.owner)), from = st.libiRes, to = (st.res ??= { ore: 0, ice: 0, fuel: 0 });
    if (!from) continue;
    let load = CARGO_LOAD;
    for (const kind of ['fuel', 'ore', 'ice'] as const) { const n = Math.max(0, Math.min(load, from[kind], RES_CAP - to[kind])); from[kind] -= n; to[kind] += n; load -= n; }
    if (load < CARGO_LOAD) { changed = true; this.broadcast({ t: 'cargo', x: m.x, z: m.z }); }
  }
  if (changed) { this.save.markDirty(); this.updateTeams(true); }
}

/** Every tick: level deadlines (counted only while someone of the team plays) and Gym workouts. */
let lastDeadlineSend = 0;
function tickRockets(this: World) {
  const tf = this.teamFn(), online = new Set([...this.players.values()].map(p => tf(p.profile.name)));
  const dt = 1 / TICK_HZ;
  for (const [k, st] of Object.entries(this.save.data.teams ?? {})) {
    if (!online.has(k)) continue;
    st.playSecs = (st.playSecs ?? 0) + dt; st.levelSince ??= Date.now();
    if (st.deadline === undefined) continue;
    st.deadline -= dt;
    if (st.deadline <= 0) {
      const lv = rocketLevel(st.level);
      this.logLevelTime(k, lv.n, 'out of time');
      st.deadline = undefined; st.level = lv.fallTo; this.save.markDirty();
      this.tellTeam(k, `⏳ Time is up! The ${lv.name} could not wait any longer — your team falls back to level ${lv.fallTo}. Build faster next time!`);
      this.sys(`⏳ [${this.teamLabel(k).tag}] ran out of time on level ${lv.n} and falls back to level ${lv.fallTo}.`);
      this.recompute();
    }
  }
  if (Date.now() - lastDeadlineSend > 10_000) { // the HUD timer is refreshed every 10 s (the client counts down in between)
    lastDeadlineSend = Date.now();
    for (const [k, st] of Object.entries(this.save.data.teams ?? {})) if (st.deadline !== undefined && online.has(k)) {
      const v = this.readyByTeam.get(k); if (!v) continue;
      v.deadline = Math.ceil(st.deadline);
      for (const p of this.teamPlayers(k)) this.send(p, { t: 'ready', r: v });
    }
  }
  // 🏃 Gym workouts: stay next to the gym until the time is up
  for (const p of this.players.values()) {
    const tr = p.training; if (!tr) continue;
    const g = this.save.data.modules.find(m => m.id === tr.id);
    if (!g || isBroken(g) || !g.powered || Math.hypot(g.x - p.x, g.z - p.z) > 5) { p.training = null; this.err(p, '🏃 Workout stopped — stay next to a working Gym.'); this.sendYou(p); continue; }
    if (this.time >= tr.until) {
      p.training = null; p.profile.fitUntil = Date.now() + FIT_MINUTES * 60_000;
      this.send(p, { t: 'sys', text: `🏃 Great workout! You run 15% faster for ${FIT_MINUTES} minutes.` });
      this.broadcast({ t: 'poof', x: r2(p.x), y: r2(p.y + 1), z: r2(p.z), color: 0x5cff9d });
      this.dirty(p);
    }
  }
}

/** E next to a Gym of your team: start a workout. */
function onGym(this: World, p: Player, id: number) {
  const g = this.save.data.modules.find(m => m.id === id);
  if (g?.type !== 'gym') return;
  if (this.teamOf(g.owner) !== this.teamOf(p.profile.name)) return this.err(p, 'This Gym belongs to another team.');
  if (isBroken(g)) return this.err(p, 'The Gym is broken — repair it first (E).');
  if (!g.powered) return this.err(p, `The Gym has no power (it needs ${MODULE_BY_ID.gym.watts} W).`);
  if (Math.hypot(g.x - p.x, g.z - p.z) > 5) return this.err(p, 'Walk to the Gym.');
  if (p.training) return;
  p.training = { id, until: this.time + GYM_SECS };
  this.send(p, { t: 'sys', text: `🏃 Training… stay next to the Gym for ${GYM_SECS} seconds.` });
  this.sendYou(p);
}

/** ☄️ Lev's level 4+: at nightfall a meteor storm hits the bases of teams on those levels (if someone of the team plays). */
function nightMeteors(this: World) {
  const tf = this.teamFn(), online = new Set([...this.players.values()].map(p => tf(p.profile.name)));
  for (const k of online) {
    const lv = rocketLevel(this.teamState(k).level);
    if (!lv.meteors) continue;
    const mods = this.save.data.modules.filter(m => tf(m.owner) === k && !isBroken(m)).sort(() => Math.random() - 0.5).slice(0, 3 + 2 * (lv.n - 4));
    if (!mods.length) continue;
    this.tellTeam(k, `☄️ METEOR STORM over your base tonight (${mods.length} meteors)! Repair the damage with E when it passes.`);
    mods.forEach((m, i) => {
      setTimeout(() => {
        if (!this.save.data.modules.includes(m) || isBroken(m)) return;
        this.broadcast({ t: 'meteor', x: r2(m.x), y: r2(heightAt(m.x, m.z)), z: r2(m.z), eta: 2 });
        setTimeout(() => {
          if (!this.save.data.modules.includes(m) || isBroken(m)) return;
          this.broadcast({ t: 'impact', x: r2(m.x), y: r2(heightAt(m.x, m.z)), z: r2(m.z) });
          this.damageModule(m, Math.ceil(maxHpOf(m) * 0.35), 'the meteor storm');
        }, 2000);
      }, 4000 + i * 9000);
    });
  }
}

declare module '../room' {
  interface World {
    teamFn: typeof teamFn; teamOf: typeof teamOf; teamState: typeof teamState; teamLabel: typeof teamLabel; teamPlayers: typeof teamPlayers;
    tellTeam: typeof tellTeam; readyFor: typeof readyFor; teamPad: typeof teamPad; dayPower: typeof dayPower; nightPower: typeof nightPower;
    updateTeams: typeof updateTeams; raceRows: typeof raceRows; sendRace: typeof sendRace; landShip: typeof landShip; setLevel: typeof setLevel;
    teamsChanged: typeof teamsChanged; trackTeams: typeof trackTeams; tickRockets: typeof tickRockets; onGym: typeof onGym; nightMeteors: typeof nightMeteors; produceResources: typeof produceResources; logLevelTime: typeof logLevelTime; turboMul: typeof turboMul;
  }
}

export const rocketsMethods = { teamFn, teamOf, teamState, teamLabel, teamPlayers, tellTeam, readyFor, teamPad, dayPower, nightPower, updateTeams, raceRows, sendRace, landShip, setLevel, teamsChanged, trackTeams, tickRockets, onGym, nightMeteors, produceResources, logLevelTime, turboMul };
