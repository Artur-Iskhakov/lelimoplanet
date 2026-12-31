// World system: ☠️ Monster Sieges (tower defense) — see shared/siege.ts for the rules.
import { inGlow } from '../../shared/glowside';
import { hpOf, isBroken, maxHpOf, MODULE_BY_ID, reinforceable, type Placed } from '../../shared/buildings';
import { SAFE_RADIUS } from '../../shared/config';
import { BotKind, LifeState, type ServerMsg } from '../../shared/protocol';
import { MONSTER_BUILDING_DMG, PRACTICE_HP_FLOOR, SIEGE_GRACE_SECONDS, SIEGE_MIN_BUILDINGS, SIEGE_SECONDS, SIEGE_SPAWN_DIST, SIEGE_WARN, SIEGE_WAVES, braveReward, earlyBonus, siegeReward, siegeStars, waveSize } from '../../shared/siege';
import { isSpawnable } from '../../shared/world';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import { BOT_DEF, inSafe, r2, rand, type Bot, type Player } from './common';

// tests: LEO_SIEGE_FAST=1 → 2 s warning, a wave every 4 s, 14 s long
const FAST = !!process.env.LEO_SIEGE_FAST;
const WARN = FAST ? 2 : SIEGE_WARN, LEN = FAST ? 14 : SIEGE_SECONDS, WAVE_GAP = FAST ? 4 : 60;
/** Seconds the monsters wait when no defender of the base is online (a reload, lost Wi-Fi) before they give up. */
const ALONE = FAST ? 3 : 30;
const FIRST = Number(process.env.LEO_SIEGE_FIRST ?? 900);   // first siege ~15 min after the server starts
const EVERY = Number(process.env.LEO_SIEGE_EVERY ?? 1500);  // then every ~25 min (± 5 min)
const GRACE = Number(process.env.LEO_SIEGE_GRACE ?? SIEGE_GRACE_SECONDS); // a new base is left alone for 10 min of play

export interface Siege {
  team: string; tag: string; x: number; z: number; level: number;
  startAt: number; endAt: number; wave: number; bots: Bot[];
  brokenBefore: Set<number>; nextSend: number; lastLeft: number; side: number;
  /** fixed when the siege starts: the base's buildings and the team's players (clan changes during a siege don't change it) */
  mods: Set<number>; members: Set<string>;
  /** the team's first siege: smaller waves, no Queen, tips from HQ */
  practice: boolean;
  /** practice siege: the buildings the monsters damaged (HQ repairs them for free at the end) */
  hurt: Set<number>;
  /** real time (ms) when it started — for the log (the game clock can lag behind if the computer is slow) */
  realStart: number;
  /** ⏩ seconds the waves were pulled forward by "call early", and the bonus earned by it */
  early: number; earlyBonus: number;
  /** game time when the last defender of the base went offline: the siege waits (no waves, no hits on buildings) */
  alone?: number;
}

const teamMods = (w: World, k: string) => { const tf = w.teamFn(); return w.save.data.modules.filter(m => tf(m.owner) === k); };
/** The besieged base as it was when the siege started (buildings that still exist). */
const siegeMods = (w: World) => w.save.data.modules.filter(m => w.siege!.mods.has(m.id));
const siegePlayers = (w: World) => [...w.players.values()].filter(p => w.siege!.members.has(p.profile.name.toLowerCase()));

/** A friend of another team who zapped a monster of this siege and is online: the siege goes on for them. */
const helperFights = (w: World, S: Siege) => [...w.players.values()].some(p => S.bots.some(b => b.hurtBy?.has(p.profile.name.toLowerCase())));
/** When the next wave comes (game time). */
const nextWaveAt = (S: Siege) => S.startAt + S.wave * WAVE_GAP - S.early;
/** Where wave n (1-based) comes from: one side of the base, a new side every wave. */
function waveSpawn(S: Siege, n: number) {
  const a0 = S.side + (n - 1) * 2.1;
  for (let k = 0; k < 24; k++) {
    const a = a0 + k * 0.26, r = FAST ? 16 : SIEGE_SPAWN_DIST, x = S.x + Math.cos(a) * r, z = S.z + Math.sin(a) * r;
    if (isSpawnable(x, z) && !inSafe(x, z) && Math.hypot(x, z) > SAFE_RADIUS + 6) return { x, z }; // the wave spreads ±4 m: none of it starts on the plaza
  }
  return { x: S.x, z: S.z };
}
/** Siege monsters never walk on the plaza (the safe zone). When it lies between a monster and its goal, the monster walks
 *  around it: this gives the point to walk to now (the goal itself when the straight way is free). */
export const SIEGE_PLAZA_GAP = 1.5; // metres kept from the safe zone's edge (its bollards stand on the edge)
export function aroundPlaza(x: number, z: number, gx: number, gz: number): { x: number; z: number } {
  const R = SAFE_RADIUS + SIEGE_PLAZA_GAP, vx = gx - x, vz = gz - z, vv = vx * vx + vz * vz;
  const k = vv > 0 ? -(x * vx + z * vz) / vv : 0; // where the straight way comes closest to the plaza centre (0 = here, 1 = the goal)
  if (k <= 0 || k >= 1 || Math.hypot(x + vx * k, z + vz * k) >= R) return { x: gx, z: gz };
  // the shorter way round; walk to the tangent point of the circle, or along the circle when already next to it
  const d = Math.hypot(x, z), side = x * gz - z * gx < 0 ? -1 : 1;
  const a = Math.atan2(z, x) + side * Math.max(d > R ? Math.acos(R / d) : 0, 0.3);
  return { x: Math.cos(a) * R, z: Math.sin(a) * R };
}
/** The next wave can be called now: the last one is all zapped and the next is still a while away. */
function canCallEarly(w: World) {
  const S = w.siege; if (!S || w.time < S.startAt || S.wave < 1 || S.wave >= SIEGE_WAVES) return 0;
  if (S.bots.some(b => b.alive)) return 0;
  const left = nextWaveAt(S) - w.time;
  return left > 5 ? left : 0;
}

function siegeMsg(this: World, state: 'warn' | 'on' | 'won' | 'lost' | 'over', text?: string, stars?: number) {
  const S = this.siege!;
  const left = S.bots.filter(b => b.alive).length;
  const broken = siegeMods(this).filter(m => isBroken(m) && !S.brokenBefore.has(m.id)).length;
  const secsLeft = Math.max(0, Math.ceil((this.time < S.startAt ? S.startAt : S.endAt) - this.time));
  let next: Extract<ServerMsg, { t: 'siege' }>['next'];
  if ((state === 'warn' || state === 'on') && S.wave < SIEGE_WAVES) {
    const sz = waveSize(S.wave + 1, S.level, Math.max(1, siegePlayers(this).length), S.practice), sp = waveSpawn(S, S.wave + 1);
    next = { ...sz, x: r2(sp.x), z: r2(sp.z), secs: Math.max(0, Math.ceil(nextWaveAt(S) - this.time)), early: earlyBonus(canCallEarly(this)) };
  }
  return { t: 'siege' as const, state, team: S.team, tag: S.tag, x: r2(S.x), z: r2(S.z), secsLeft, wave: S.wave, waves: SIEGE_WAVES, left, broken, text, next, stars };
}

/** 🌿 Is every online player of the team in Peaceful mode? (Then its base is safe from sieges and Void Raider raids.) */
function teamPeaceful(this: World, k: string) { const ps = this.teamPlayers(k); return ps.length > 0 && ps.every(p => p.profile.peace); }

/** ⏳ A new base is left alone: the clock of a team starts when it has SIEGE_MIN_BUILDINGS working buildings for the first time
 *  and runs while somebody of the team plays. Teams that already had a siege have no clock. Called once a second. */
function tickSiegeGrace(this: World) {
  const tf = this.teamFn(), count = new Map<string, number>();
  for (const m of this.save.data.modules) if (!isBroken(m)) count.set(tf(m.owner), (count.get(tf(m.owner)) ?? 0) + 1);
  for (const k of new Set([...this.players.values()].map(p => tf(p.profile.name)))) {
    const st = this.teamState(k);
    if (st.sieges) continue;
    if (st.siegeWait === undefined) { if ((count.get(k) ?? 0) < SIEGE_MIN_BUILDINGS) continue; st.siegeWait = GRACE; }
    else if (st.siegeWait > 0) st.siegeWait = Math.max(0, st.siegeWait - 1);
    else continue;
    this.save.markDirty();
  }
}

/** Pick the base the monsters attack: a team with a real base and someone online (bigger bases are a bit more tempting).
 *  Not a team that is all peaceful, and not a new base inside its first 10 minutes (the host's `siege` command skips that wait). */
function pickSiegeTeam(this: World, host = false) {
  const tf = this.teamFn(), count = new Map<string, number>();
  for (const m of this.save.data.modules) if (!isBroken(m)) count.set(tf(m.owner), (count.get(tf(m.owner)) ?? 0) + 1);
  const waiting = (k: string) => { const st = this.teamState(k); return !st.sieges && (st.siegeWait === undefined ? GRACE > 0 : st.siegeWait > 0); };
  const cands = [...count].filter(([k, n]) => n >= SIEGE_MIN_BUILDINGS && this.teamPlayers(k).length > 0 && !this.teamPeaceful(k) && (host || !waiting(k)));
  if (!cands.length) return null;
  let sum = 0; for (const [, n] of cands) sum += n;
  let r = Math.random() * sum;
  for (const [k, n] of cands) { r -= n; if (r <= 0) return k; }
  return cands[0][0];
}

function startSiege(this: World, k: string) {
  const all = teamMods(this, k), mods = all.filter(m => !isBroken(m));
  if (mods.length < SIEGE_MIN_BUILDINGS) return false;
  // the heart of the base: the Landing Pad, the beacon, or the densest group of buildings (a team's bases can be far apart)
  const near = (a: Placed, r: number) => mods.filter(m => Math.hypot(m.x - a.x, m.z - a.z) < r);
  const heart = this.teamPad(k) ?? mods.find(m => m.type === 'beacon') ?? mods.reduce((best, m) => (near(m, 20).length > near(best, 20).length ? m : best), mods[0]);
  const group = near(heart, 30);
  const x = group.reduce((a, m) => a + m.x, 0) / group.length, z = group.reduce((a, m) => a + m.z, 0) / group.length;
  const t = this.time, l = this.teamLabel(k), tf = this.teamFn();
  const members = new Set([...all.map(m => m.owner), ...[...this.players.values()].map(p => p.profile.name.toLowerCase()).filter(n => tf(n) === k)]);
  this.siege = { team: k, tag: l.tag, x, z, level: this.teamState(k).level, startAt: t + WARN, endAt: t + WARN + LEN, wave: 0, bots: [],
    brokenBefore: new Set(all.filter(isBroken).map(m => m.id)), nextSend: 0, lastLeft: -1, side: Math.random() * Math.PI * 2,
    mods: new Set(all.map(m => m.id)), members, practice: !(this.teamState(k).sieges ?? 0), hurt: new Set(), realStart: Date.now(), early: 0, earlyBonus: 0 };
  const ts = this.teamState(k); ts.sieges = (ts.sieges ?? 0) + 1; this.save.markDirty();
  if (this.siege.practice) this.tellTeam(k, '🎓 HQ: your FIRST siege is a practice one — fewer monsters, no Queen, and nothing can break: HQ repairs your buildings for free after it. Tips: stand near your base, zap with F (or click), repair broken buildings with E, and build Laser Turrets and walls for next time!');
  this.sys(`☠️ MONSTER SIEGE! Monsters are coming for the base of [${l.tag}] ${l.name} in ${WARN} s. Survive ${Math.round(LEN / 60)} minutes — turrets, walls, zaps and repairs! Everyone can help.`);
  this.broadcast(this.siegeMsg('warn'));
  log.event(`[siege] on [${ltag(l.tag)}] (level ${this.siege.level})`);
  return true;
}

/** A wave comes from one side of the base (it changes every wave), so defenders can get ready. */
function spawnWave(this: World) {
  const S = this.siege!;
  S.wave++;
  const defenders = siegePlayers(this).length;
  const size = waveSize(S.wave, S.level, Math.max(1, defenders), S.practice);
  const { x: sx, z: sz } = waveSpawn(S, S.wave);
  const add = (kind: BotKind, hp: number) => {
    const b = this.addBot(kind, sx + rand(-4, 4), sz + rand(-4, 4), true);
    b.alive = true; b.respawnAt = Infinity; b.hp = b.maxHp = hp;
    b.siege = { team: S.team, target: 0, hitAt: 0, stuck: this.time, lastX: b.x, lastZ: b.z };
    S.bots.push(b);
  };
  for (let i = 0; i < size.mites; i++) add(BotKind.Mite, Math.round(BOT_DEF[BotKind.Mite].hp * (1 + 0.15 * (S.level - 1))));
  for (let i = 0; i < size.brutes; i++) add(BotKind.Brute, BOT_DEF[BotKind.Brute].hp + 4 * (S.level - 1));
  if (size.queen) add(BotKind.Queen, BOT_DEF[BotKind.Queen].hp + 25 * defenders + 15 * (S.level - 1));
  this.broadcast({ t: 'poof', x: sx, y: 1, z: sz, color: 0xc8ff3a });
  this.sys(`☠️ Wave ${S.wave}/${SIEGE_WAVES}: ${size.mites} Mites${size.brutes ? `, ${size.brutes} Brute${size.brutes > 1 ? 's' : ''}` : ''}${size.queen ? ' and the HIVE QUEEN' : ''} → [${S.tag}] base!`);
  this.broadcast(this.siegeMsg('on'));
}

function tickSiege(this: World) {
  const t = this.time;
  if (this.nextSiegeAt < 0) this.nextSiegeAt = t + FIRST;
  if (t >= this.nextGraceAt) { this.nextGraceAt = t + 1; this.tickSiegeGrace(); }
  const S = this.siege;
  if (!S) {
    if (t < this.nextSiegeAt) return;
    if (this.boss || this.shield) { this.nextSiegeAt = t + 60; return; } // one big event at a time
    const k = this.pickSiegeTeam();
    if (!k || !this.startSiege(k)) this.nextSiegeAt = t + 60;
    return;
  }
  // Nobody of the base is online: the siege waits a little for a reconnect, then the monsters leave — no damage, no result.
  if (!siegePlayers(this).length && !this.teamPlayers(S.team).length && !helperFights(this, S)) { S.alone ??= t; if (t - S.alone >= ALONE) this.endSiege(false, true); return; }
  if (S.alone !== undefined) { S.startAt += t - S.alone; S.endAt += t - S.alone; S.alone = undefined; } // a defender is back: go on where it stopped
  if (t >= this.nextPeaceCheck) { this.nextPeaceCheck = t + 1; if (this.teamPeaceful(S.team)) return this.calmSiege(); }
  if (t < S.startAt) { if (t >= S.nextSend) { S.nextSend = t + 5; this.broadcast(this.siegeMsg('warn')); } return; }
  if (S.wave < SIEGE_WAVES && t >= nextWaveAt(S)) this.spawnWave();
  const left = S.bots.filter(b => b.alive).length;
  if (S.wave >= SIEGE_WAVES && !left) return this.endSiege(true);
  if (t >= S.endAt) return this.endSiege(false);
  if (t >= S.nextSend || left !== S.lastLeft) { S.nextSend = t + 3; S.lastLeft = left; this.broadcast(this.siegeMsg('on')); }
}

/** 🌿 Everybody of the team who is online switched to Peaceful mode: the monsters go home. No prize, no stars; a practice siege can come again. */
function calmSiege(this: World) {
  const S = this.siege!;
  for (const b of S.bots) if (b.alive) { b.alive = false; this.broadcast({ t: 'poof', x: b.x, y: b.y + 1, z: b.z, color: 0xc8ff3a }); }
  this.bots = this.bots.filter(b => !S.bots.includes(b));
  if (S.practice) {
    const ts = this.teamState(S.team); ts.sieges = Math.max(0, (ts.sieges ?? 1) - 1); this.save.markDirty();
    this.repairPractice();
  }
  const text = `🌿 Peaceful mode is on: the monsters went home and leave the base of [${S.tag}] alone.`;
  this.sys(text); this.broadcast(this.siegeMsg('over', text));
  log.event(`[siege] [${ltag(S.tag)}] called off: Peaceful mode`);
  this.siege = null; this.nextSiegeAt = this.time + EVERY * rand(0.8, 1.2);
}
/** 🎓 Practice siege: HQ repairs every building the monsters damaged, for free. */
function repairPractice(this: World) {
  const S = this.siege!, fixed = siegeMods(this).filter(m => S.hurt.has(m.id) && !isBroken(m) && hpOf(m) < maxHpOf(m));
  for (const m of fixed) delete m.hp;
  if (fixed.length) { this.save.markDirty(); this.broadcast({ t: 'mods', add: fixed.map(m => this.modSnap(m)) }); }
  return fixed;
}

/** The timer ran out (or every monster is gone): did the base survive? `nobody`: no defender was online, it ends without a result. */
function endSiege(this: World, cleared: boolean, nobody = false) {
  const S = this.siege!;
  for (const b of S.bots) if (b.alive) { b.alive = false; this.broadcast({ t: 'poof', x: b.x, y: b.y + 1, z: b.z, color: 0xc8ff3a }); }
  this.bots = this.bots.filter(b => !S.bots.includes(b));
  const mods = siegeMods(this);
  if (nobody || !mods.length) { // nobody is home, or the base is gone (all removed): nothing to defend any more
    if (nobody && S.practice) { this.teamState(S.team).sieges = 0; this.save.markDirty(); } // the practice siege was not played: the next one is the practice
    if (nobody) log.event(`[siege] [${ltag(S.tag)}] called off: no defender online`);
    this.broadcast(this.siegeMsg('over', nobody ? '☠️ The monsters left — nobody was home at the base.' : '☠️ The monsters left — there was no base to attack any more.'));
    this.siege = null; this.nextSiegeAt = this.time + EVERY * rand(0.8, 1.2);
    return;
  }
  const fixed = S.practice ? this.repairPractice() : [];
  const broken = mods.filter(m => isBroken(m) && !S.brokenBefore.has(m.id)).length;
  const key = mods.find(m => m.type === 'pad' && !isBroken(m)) ?? mods.find(m => m.type === 'pad') ?? mods.find(m => m.type === 'beacon');
  const survived = (!key || !isBroken(key)) && broken < mods.length / 2;
  const helpers = new Map<number, Player>();
  for (const p of siegePlayers(this)) if (!inGlow(p.x)) helpers.set(p.id, p); // 🌗 waiting safely on the other side is not defending (whoever hit a monster is still paid, next line)
  for (const b of S.bots) for (const k of b.hurtBy ?? []) { const p = this.findOnline(k); if (p) helpers.set(p.id, p); }
  let text: string;
  const stars = siegeStars(survived, broken, cleared);
  if (survived) {
    const reward = siegeReward(S.level, cleared) + S.earlyBonus;
    for (const p of helpers.values()) {
      p.profile.vault += reward;
      this.send(p, { t: 'gain', amount: reward, x: p.x, y: p.y + 2.5, z: p.z, what: 'SIEGE SURVIVED' });
      this.event(p, 'siege'); this.sendYou(p);
    }
    this.store.markDirty();
    if (S.practice) text = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} 🎓 WELL DONE, [${S.tag}]! Your base came through its practice siege${cleared ? ' and you zapped every monster (+50%)' : ''}. ${helpers.size ? `${helpers.size} defender${helpers.size === 1 ? ' gets' : 's get'} +${reward} Levi Coins.` : ''}${fixed.length ? ` HQ repaired ${fixed.length} damaged building${fixed.length === 1 ? '' : 's'} for free this time.` : ''} Real sieges come later and CAN break buildings: build Laser Turrets and walls, and repair with E.`;
    else text = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} 🛡️ [${S.tag}] SURVIVED the siege${cleared ? ' and zapped every monster (+50%)' : ''}${S.earlyBonus ? ` (⏩ +${S.earlyBonus} for calling waves early)` : ''}! ${helpers.size ? `${helpers.size} defender${helpers.size === 1 ? ' gets' : 's get'} +${reward} Levi Coins.` : ''}${broken ? ` ${broken} building${broken === 1 ? ' is' : 's are'} broken — repair with E.` : ''}`;
  } else {
    const brave = braveReward(S.level);
    for (const p of helpers.values()) { p.profile.vault += brave; this.send(p, { t: 'gain', amount: brave, x: p.x, y: p.y + 2.5, z: p.z, what: 'BRAVE DEFENDER' }); this.sendYou(p); }
    if (helpers.size) this.store.markDirty();
    text = `💀 The monsters wrecked the base of [${S.tag}]: ${broken} buildings broken${key && isBroken(key) ? `, the ${MODULE_BY_ID[key.type].name} too` : ''}. Brave defenders get +${brave}. Repair (E), build turrets and walls — they will be back!`;
  }
  this.sys(text);
  this.broadcast(this.siegeMsg(survived ? 'won' : 'lost', text, stars));
  for (const p of helpers.values()) this.metric(p, survived ? 'siege_won' : 'siege_lost', 1, S.tag);
  log.event(`[siege] [${ltag(S.tag)}] ${survived ? 'survived' : 'lost'} ${stars}★ (broken ${broken}, early ${Math.round(S.early)} s, cleared ${cleared}, defenders ${helpers.size}, ${S.practice ? 'practice, ' : ''}${Math.round((Date.now() - S.realStart) / 1000)} s real time)`);
  this.siege = null;
  this.nextSiegeAt = this.time + EVERY * rand(0.8, 1.2);
}

/** Where a siege monster walks this tick (and its attacks on buildings and on players right next to it). */
function monsterGoal(this: World, b: Bot, alive: Player[]): { x: number; z: number; speed: number } {
  const s = b.siege!, d = BOT_DEF[b.kind], t = this.time;
  // a player right next to it gets hit (the usual wind-up — they can dodge)
  for (const p of alive) {
    const dd = Math.hypot(p.x - b.x, p.z - b.z);
    if (dd < d.reach && !inSafe(p.x, p.z) && p.life === LifeState.Alive) {
      if (t >= b.attackReadyAt && !b.windupUntil) { b.windupUntil = t + d.wind; b.windTarget = p.id; }
      return { x: p.x, z: p.z, speed: 0 };
    }
  }
  const mods = this.save.data.modules;
  let m = mods.find(x => x.id === s.target);
  if (!m || isBroken(m)) { m = this.chooseTarget(b); s.target = m?.id ?? 0; }
  if (!m) return { x: b.x, z: b.z, speed: 0 };
  const def = MODULE_BY_ID[m.type];
  const dist = Math.hypot(m.x - b.x, m.z - b.z) - def.radius;
  if (dist <= d.reach) {
    if (t >= s.hitAt && this.siege?.alone === undefined) { // no hits while the base waits for its defenders
      s.hitAt = t + (b.kind === BotKind.Queen ? 1.6 : b.kind === BotKind.Brute ? 1.4 : 1.0);
      const base = b.kind === BotKind.Queen ? MONSTER_BUILDING_DMG.queen : b.kind === BotKind.Brute ? MONSTER_BUILDING_DMG.brute : MONSTER_BUILDING_DMG.mite;
      let dmg = b.kind === BotKind.Brute && (reinforceable(m.type) || m.type === 'turret') ? base * 2 : base;
      const S = this.siege;
      if (S?.practice) { dmg = Math.min(dmg, hpOf(m) - Math.ceil(maxHpOf(m) * PRACTICE_HP_FLOOR)); if (dmg > 0) S.hurt.add(m.id); } // 🎓 a practice siege never breaks a building
      this.broadcast({ t: 'poof', x: m.x, y: 1.2, z: m.z, color: 0xc8ff3a });
      if (dmg > 0) this.damageModule(m, dmg, '☠️ A monster');
    }
    b.yaw = Math.atan2(m.x - b.x, m.z - b.z);
    return { x: m.x, z: m.z, speed: 0 };
  }
  // blocked by a wall for a while → smash the wall in the way
  if (t - s.stuck > 1.5) {
    const moved = Math.hypot(b.x - s.lastX, b.z - s.lastZ);
    s.stuck = t; s.lastX = b.x; s.lastZ = b.z;
    if (moved < 0.8) {
      let wall: Placed | undefined, wd = 4;
      for (const w of mods) if (reinforceable(w.type) && !isBroken(w) && this.siege?.mods.has(w.id)) { const dd = Math.hypot(w.x - b.x, w.z - b.z); if (dd < wd) { wd = dd; wall = w; } }
      if (wall) s.target = wall.id;
    }
  }
  return { ...aroundPlaza(b.x, b.z, m.x, m.z), speed: d.speed * (this.night ? 1.1 : 1) };
}

/** Monsters choose: Mites go for machines, Brutes for walls and turrets, the Queen for the Landing Pad (then the beacon). */
function chooseTarget(this: World, b: Bot): Placed | undefined {
  const S = this.siege; if (!S) return undefined;
  const mods = siegeMods(this).filter(m => !isBroken(m));
  const near = (list: Placed[]) => { let best: Placed | undefined, bd = Infinity; for (const m of list) { const dd = Math.hypot(m.x - b.x, m.z - b.z); if (dd < bd) { bd = dd; best = m; } } return best; };
  if (b.kind === BotKind.Queen) return near(mods.filter(m => m.type === 'pad')) ?? near(mods.filter(m => m.type === 'beacon')) ?? near(mods);
  if (b.kind === BotKind.Brute) return near(mods.filter(m => m.type === 'turret' || reinforceable(m.type))) ?? near(mods);
  return near(mods.filter(m => MODULE_BY_ID[m.type].needsPower || MODULE_BY_ID[m.type].stage !== undefined)) ?? near(mods);
}

/** ⏩ A defender calls the next wave now (only when the last wave is all zapped): shorter siege, bonus coins if it survives. */
function onSiegeEarly(this: World, p: Player) {
  const S = this.siege; if (!S) return;
  const mine = S.members.has(p.profile.name.toLowerCase()) || Math.hypot(p.x - S.x, p.z - S.z) < 70;
  if (!mine) return this.err(p, 'Only defenders of this base can call the next wave.');
  const skip = canCallEarly(this);
  if (!skip) return this.err(p, S.bots.some(b => b.alive) ? 'Zap the monsters of this wave first!' : 'The next wave is almost here.');
  const bonus = earlyBonus(skip);
  S.early += skip; S.endAt -= skip; S.earlyBonus += bonus;
  this.sys(`⏩ ${p.profile.name} called wave ${S.wave + 1} EARLY! +${bonus} coins for every defender if the base survives.`);
  this.metric(p, 'siege_early', Math.round(skip), S.tag);
  this.spawnWave();
}

/** Host: start a siege now on a team (or a random one). */
function adminSiege(this: World, k?: string) {
  if (this.siege) return 'A siege is already on.';
  const team = k ?? this.pickSiegeTeam(true);
  if (!team) return `No team has ${SIEGE_MIN_BUILDINGS}+ buildings and a player online.`;
  if (!this.startSiege(team)) return `[${this.teamLabel(team).tag}] needs ${SIEGE_MIN_BUILDINGS}+ working buildings for a siege.`;
  return `Siege on [${this.teamLabel(team).tag}] starts in ${WARN} s.`;
}

declare module '../room' {
  interface World {
    teamPeaceful: typeof teamPeaceful; tickSiegeGrace: typeof tickSiegeGrace; nextGraceAt: number; nextPeaceCheck: number; calmSiege: typeof calmSiege; repairPractice: typeof repairPractice;
    siegeMsg: typeof siegeMsg; pickSiegeTeam: typeof pickSiegeTeam; startSiege: typeof startSiege; spawnWave: typeof spawnWave;
    tickSiege: typeof tickSiege; endSiege: typeof endSiege; onSiegeEarly: typeof onSiegeEarly; monsterGoal: typeof monsterGoal; chooseTarget: typeof chooseTarget; adminSiege: typeof adminSiege;
  }
}

export const siegeMethods = { nextGraceAt: 0, nextPeaceCheck: 0, calmSiege, repairPractice, teamPeaceful, tickSiegeGrace, onSiegeEarly, siegeMsg, pickSiegeTeam, startSiege, spawnWave, tickSiege, endSiege, monsterGoal, chooseTarget, adminSiege };
