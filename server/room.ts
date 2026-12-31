
import { PLAYER, TICK_HZ, ISLAND_RADIUS, PLAZA_HEIGHT, phaseAfter, BATTLE_BONUS, VOLCANO, ICE, SAFE_RADIUS, introCamYaw } from '../shared/config';
import { heightAt, } from '../shared/terrain';
import { groves, camps, resolveCollision, setDynamicSolids } from '../shared/world';
import { moduleSolids, } from '../shared/buildings';
import { CREWS, } from '../shared/crews';
import { log } from './log';
import { stats, } from '../shared/artifacts';
import { currentMission, missionView, type TeamQuestDef } from '../shared/missions';
import { BotKind, ItemKind, LifeState, type Weather, type ItemSnap, type ReadyView, type ServerMsg, type YouState } from '../shared/protocol';
import type { Store, WorldSave } from './store';
import { landingSpot } from '../shared/plaza';
import { DT, rand, r2, COIN_TARGET, CRYSTAL_TARGET, CHEST_TARGET, ZONE_COINS, ZONE_CRYSTALS, type Player, type Bot, type Npc, type Item } from './world/common';
import { itemsMethods } from './world/items';
import { missionsMethods } from './world/missions';
import { movementMethods } from './world/movement';
import { combatMethods } from './world/combat';
import { economyMethods } from './world/economy';
import { botsMethods } from './world/bots';
import { buildingMethods, forgetBuildPlayer } from './world/building';
import { rocketsMethods } from './world/rockets';
import { siegeMethods, type Siege } from './world/siege';
import { planetsMethods } from './world/planets';
import { toyMethods } from './world/toymoon';
import { callsMethods } from './world/calls';
import { progressMethods } from './world/progress';
import { pingsMethods } from './world/pings';
import { glowsideMethods } from './world/glowside';
import { arcadeMethods } from './world/arcade';
import { neuroMethods } from './world/neuro';
import { flyPetMethods } from './world/flypet';
import { flyView } from '../shared/flypet';
import { GLOWSIDE } from '../shared/glowside';
import { NEW_LANDS, TIDE_BIOME, emptyShore } from '../shared/shore';
import { dangerMethods } from './world/danger';
import { ZONE_COIN_VALUE } from '../shared/danger';
import { effectiveStreak, WEEK_TASKS, weekKey } from '../shared/progress';
import { crewsMethods } from './world/crews';
import { eventsMethods } from './world/events';
import { playersMethods } from './world/players';
import { learningMethods } from './world/learning';
import { clansMethods, forgetClanPlayer } from './world/clans';
import { forgetRaidPlayer, raidsMethods } from './world/raids';
import { teamplayMethods } from './world/teamplay';
import type { Database } from './store';

/** 📈 length of one lag report window (ms): 60 s; tests shorten it with LEO_LAG_WINDOW (seconds) */
export const LAG_WINDOW_MS = Number(process.env.LEO_LAG_WINDOW ?? 60) * 1000;
export { newPlayer, type Player } from './world/common';

export class World {
  /** Set by server.ts: the database (for learning attempts). */
  database: Database | null = null;
  /** true while running a catch-up tick that is not the last of its batch (no snapshot then) */
  skipSnap = false;
  /** 📡 snapshots not sent because a client's connection was still busy with older ones (this minute) */
  snapSkips = 0;
  /** 📡 per player: which half of the far monsters got a position in the last snapshot sent to them, and when they last got every crew astronaut.
   *  Counted per snapshot SENT (not per tick): a catch-up batch or a busy connection skips ticks, and tick parity would then starve half the far monsters. */
  snapState = new WeakMap<Player, { odd: number; npcAt: number }>();
  nextTaskId = 1;
  players = new Map<number, Player>();
  bots: Bot[] = [];
  /** 🌋❄️ danger-zone monster packs */
  packs: import('./world/danger').Pack[] = [];
  npcs: Npc[] = [];
  items = new Map<number, Item>();
  nextItemId = 1;
  nextBotId = 1;
  time = 0;
  pendingAdd: ItemSnap[] = [];
  pendingRem: [number, number][] = [];
  startPhase = Number(process.env.LEO_PHASE ?? 0.04); // start in the morning (env for tests)
  night = false;
  /** 🌙 nights since the server started (goes up at every nightfall) */
  nightNo = 0;
  weather: Weather = Number(process.env.LEO_WEATHER ?? 0);
  nextWeatherAt = rand(120, 240);
  nextMeteorAt = Infinity;
  meteor: { x: number; z: number; at: number } | null = null;
  team: { def: TeamQuestDef; prog: number; /** lower-case names (a reload keeps them) */ who: Set<string>; endsAt: number } | null = null;
  nextTeamAt = 20;
  nextEruptAt = Number(process.env.LEO_ERUPT_AT ?? rand(120, 200));
  bombs: { x: number; z: number; at: number }[] = [];
  nextBossAt = Number(process.env.LEO_BOSS_AT ?? 600);
  boss: { bot: Bot | null; x: number; z: number; arriveAt: number; leaveAt: number; nextRain: number; nextSummon: number } | null = null;

  /** 🚀 each team's readiness (team = clan, or 'free' for players without a clan) and its last landing (ms) */
  readyByTeam = new Map<string, ReadyView>();
  landingAt = new Map<string, number>();
  nextIncomeAt = Number(process.env.LEO_INCOME_EVERY ?? 30);
  turretNext = new Map<number, number>();
  /** ☄️ Meteor Shield fund (a public good) */
  shield: { endsAt: number; target: number; fund: Map<string, number>; nextPing: number; team: Set<string> } | null = null;
  nextShieldAt = -1;
  /** ☠️ Monster Siege (tower defense) */
  siege: Siege | null = null;
  nextSiegeAt = -1;
  /** when the current (or last) night began, ms since 1970 — wars and clan members count for raids only if older */
  nightStartMs = 0;

  constructor(public store: Store, public findOnline: (name: string) => Player | undefined, public save: WorldSave) {
    for (const m of save.data.modules) setDynamicSolids(m.id, moduleSolids(m));
    this.recompute(false);
    for (let i = 0; i < 12; i++) { const p = this.randomSpot(40, ISLAND_RADIUS - 15); this.addBot(BotKind.Gloop, p.x, p.z); }
    for (let i = 0; i < 5; i++) { const p = this.randomSpot(30, ISLAND_RADIUS - 15); this.addBot(BotKind.Zip, p.x, p.z); }
    for (const g of groves) this.addBot(BotKind.Rocko, g.x, g.z);
    this.spawnPacks(); // 🌋❄️ monster packs in the Volcano and the Ice Caves
    for (const z of [VOLCANO, ICE]) {
      for (let i = 0; i < ZONE_COINS; i++) this.spawnItem(ItemKind.Coin, this.zoneSpot(z, 18, z.r - 16), ZONE_COIN_VALUE);
      for (let i = 0; i < ZONE_CRYSTALS; i++) this.spawnItem(ItemKind.Crystal, this.zoneSpot(z, 18, z.r - 16), z === VOLCANO ? 15 : 12);
    }
    for (let i = 0; i < COIN_TARGET; i++) this.spawnItem(ItemKind.Coin);
    for (let i = 0; i < CRYSTAL_TARGET; i++) this.spawnItem(ItemKind.Crystal);
    for (let i = 0; i < CHEST_TARGET; i++) this.spawnItem(ItemKind.Chest);
    this.spawnItem(ItemKind.Diamond);
    let nid = 100000;
    CREWS.forEach((c, ci) => c.names.forEach((name, k) => {
      const cp = camps[ci], a = k * Math.PI;
      const x = cp.x + Math.cos(a) * 4, z = cp.z + Math.sin(a) * 4;
      this.npcs.push({ id: nid++, crew: ci, name, x, y: heightAt(x, z), z, yaw: 0, anim: 0, hp: 6, maxHp: 6, alive: true, respawnAt: 0, carrying: 0,
        follow: 0, followUntil: 0, nextZap: 0, tx: x, tz: z, retargetAt: 0, vx: 0, vz: 0, frozenUntil: 0 });
    }));
    this.pendingAdd = [];
    // fixed time step that keeps up with REAL time: if the computer runs the timer late (a busy or sleepy Mac),
    // the missing ticks are run at once (at most 10), so sieges, deadlines and days keep their real length.
    const STEP = 1000 / TICK_HZ;
    let last = performance.now(), acc = 0, behind = 0, ticks = 0, busy = 0, lastReport = Date.now();
    setInterval(() => {
      const now = performance.now(); acc += Math.min(2000, now - last); last = now;
      let n = 0;
      while (acc >= STEP && n < 10) { acc -= STEP; n++; this.skipSnap = acc >= STEP && n < 10; this.tick(); } // a catch-up batch sends one snapshot (the last)
      this.skipSnap = false;
      if (acc >= STEP) acc = 0; // too far behind (the Mac slept): skip ahead
      this.onTick?.(); // heartbeat for the stall watchdog (not reached when tick() throws)
      ticks += n; if (n > 1) behind += n - 1; busy += performance.now() - now;
      if (Date.now() - lastReport > LAG_WINDOW_MS) {
        // 📈 last minute's numbers for /health: share of late ticks and the average time one tick takes
        this.lag = { latePct: ticks ? Math.round((behind / ticks) * 100) : 0, tickMs: ticks ? Math.round((busy / ticks) * 100) / 100 : 0, snapSkips: this.snapSkips };
        this.snapSkips = 0;
        if (ticks && behind / ticks > 0.2) log.warn(`[lag] the server ran ${this.lag.latePct}% of its ticks late in the last minute (slow or sleepy computer; ${this.lag.tickMs} ms per tick; ${JSON.stringify(this.counts())})`);
        behind = ticks = busy = 0; lastReport = Date.now();
        this.onLag?.(this.lag); // the in-process watchdog (server/watchdog.ts) restarts a stuck server
      }
    }, STEP);
    setInterval(() => this.refill(), 2500);
    // 📊 one 'min' metric per online player per minute (survives crashes; the host's `stats` adds them up)
    setInterval(() => {
      const now = Date.now();
      for (const p of this.players.values()) {
        this.metric(p, p.little ? 'min_little' : 'min');
        const gt = p.profile.gearTuned; // 🔧 gear tuning wears off
        if (gt && Object.values(gt).some(u => (u ?? 0) <= now)) { for (const [k, u] of Object.entries(gt)) if ((u ?? 0) <= now) delete gt[k as keyof typeof gt]; this.refreshStats(p); this.sendYou(p); }
      }
    }, 60_000).unref?.();
  }

  /** 📈 tick health of the last minute (see the tick loop) */
  lag = { latePct: 0, tickMs: 0, snapSkips: 0 };
  /** called with every lag report (once per LAG_WINDOW_MS) */
  onLag?: (lag: { latePct: number; tickMs: number }) => void;
  /** called after every batch of ticks (the watchdog's heartbeat) */
  onTick?: () => void;
  /** 📈 sizes of the collections that live in memory (shown on /health; a number that only grows is a leak) */
  counts() {
    let loot = 0, lootCapped = 0; // all dropped items / the dropped coins + crystals the cap (LOOT_MAX) applies to
    for (const it of this.items.values()) if (it.dropAt !== undefined) { loot++; if ((it.kind === ItemKind.Coin || it.kind === ItemKind.Crystal) && !it.keep) lootCapped++; }
    return { players: this.players.size, items: this.items.size, loot, lootCapped, bots: this.bots.length, npcs: this.npcs.length, bombs: this.bombs.length,
      mods: this.save.data.modules.length, turretTimers: this.turretNext.size };
  }

  get phase() {
    if (process.env.LEO_FREEZE_PHASE) return Number(process.env.LEO_FREEZE_PHASE); // for screenshots/tests only
    return phaseAfter(this.startPhase, this.time); // the night runs faster than the day (shared/config.ts)
  }








  send(p: Player, msg: ServerMsg) { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); }
  broadcast(msg: ServerMsg, except?: number) {
    const s = JSON.stringify(msg);
    for (const p of this.players.values()) if (p.id !== except && p.ws.readyState === 1) p.ws.send(s);
  }
  sys(text: string) { this.broadcast({ t: 'sys', text }); }
  err(p: Player, msg: string) { this.send(p, { t: 'err', msg }); }

  refreshStats(p: Player) { const now = Date.now(), t = p.profile.gearTuned ?? {}; p.st = stats(p.profile.arts, Object.fromEntries(Object.entries(t).filter(([, u]) => (u ?? 0) > now).map(([k]) => [k, true]))); }
  maxHearts(p: Player) { return PLAYER.baseHearts + p.st.extraHearts + (this.roleOf(p.profile.name) === 'defender' ? 2 : 0); }

  you(p: Player): YouState {
    const t = this.time;
    return {
      coins: p.profile.coins, vault: p.profile.vault, arts: p.profile.arts, hearts: p.hearts, maxHearts: this.maxHearts(p),
      life: p.life, lifeUntil: Math.max(0, p.lifeUntil - t), battle: p.battle, peace: !!p.profile.peace, bag: this.bagOf(p),
      cd: { freeze: Math.max(0, p.cdFreeze - t), cloak: Math.max(0, p.cdCloak - t), teleport: Math.max(0, p.cdTeleport - t) },
      cloakLeft: Math.max(0, p.cloakUntil - t),
      mission: missionView(p.profile.mission, p.profile.biomes, p.profile.peace),
      friends: p.profile.friends,
      superCharge: p.profile.superCharge,
      ride: p.ride, rover: p.rover,
      learn: this.learnView(p), studying: p.studying,
      fitLeft: Math.max(0, Math.round(((p.profile.fitUntil ?? 0) - Date.now()) / 1000)), training: p.training ? Math.max(0, Math.ceil(p.training.until - t)) : 0,
      junior: { right: p.profile.junior?.right ?? 0, hat: p.profile.junior?.hat ?? 0 },
      week: { count: p.profile.mollyWeek?.week === weekKey() ? p.profile.mollyWeek.count : 0, need: WEEK_TASKS, streak: effectiveStreak(p.profile.mollyWeek) },
      gearTuned: Object.fromEntries(Object.entries(p.profile.gearTuned ?? {}).filter(([, u]) => (u ?? 0) > Date.now()).map(([k, u]) => [k, Math.round(((u ?? 0) - Date.now()) / 1000)])),
      pet: flyView(p.profile.flyPet),
      shore: NEW_LANDS ? { ...(p.profile.shore ?? emptyShore()), visited: p.profile.biomes.includes(TIDE_BIOME) } : undefined,
      glow: GLOWSIDE ? { pearls: p.profile.glow?.pearls ?? [] } : undefined,
      team: this.team ? { title: this.team.def.title, goal: this.team.def.goal, prog: this.team.prog, count: this.team.def.count, reward: this.team.def.reward, secsLeft: Math.max(0, Math.round(this.team.endsAt - t)) } : null,
    };
  }
  /** 👜 The player's newest lost coin bag that still lies on the ground (items keep the order they were dropped in). */
  bagOf(p: Player): YouState['bag'] {
    const me = p.profile.name.toLowerCase();
    let bag: Item | undefined;
    for (const it of this.items.values()) if (it.kind === ItemKind.Bag && it.owner === me) bag = it;
    return bag ? { x: r2(bag.x), z: r2(bag.z), value: bag.value } : null;
  }
  sendYou(p: Player) { this.send(p, { t: 'you', you: this.you(p) }); }
  dirty(p: Player) { this.store.markDirty(p.profile.name); this.sendYou(p); }

  spawnPoint() {
    const s = landingSpot(Math.random);
    return { x: s.x, y: PLAZA_HEIGHT + 0.5, z: s.z };
  }

  addCoins(p: Player, n: number) {
    let v = n;
    if (p.battle) { p.coinFrac += n * (BATTLE_BONUS - 1); const extra = Math.floor(p.coinFrac); p.coinFrac -= extra; v += extra; }
    p.profile.coins += v;
    p.profile.stats.coins += v;
    return v;
  }


  /** 🐣 A brand-new scout sees a line of coins right in front: walking straight on is the first success. Never more than one line lies on the plaza. */
  private firstCoinsFor = new Set<string>(); // once per scout: rejoining gives no second line
  private firstCoins(name: string, from: { x: number; z: number }) {
    if (this.firstCoinsFor.has(name)) return;
    for (const it of this.items.values()) if (it.kind === ItemKind.Coin && Math.hypot(it.x, it.z) < SAFE_RADIUS) return;
    this.firstCoinsFor.add(name);
    const yaw = introCamYaw(from.x, from.z);
    for (let d = 6, n = 0; d < 22 && n < 5; d += 2) {
      const x = from.x + Math.sin(yaw) * d, z = from.z + Math.cos(yaw) * d, c = resolveCollision(x, z, 0.8);
      if (Math.hypot(c.x - x, c.z - z) > 0.01 || Math.hypot(x, z) > SAFE_RADIUS - 1) continue;
      this.spawnItem(ItemKind.Coin, { x, z }); n++;
    }
  }

  // ---------- lifecycle ----------
  add(p: Player, session = '') {
    const s = this.spawnPoint();
    Object.assign(p, s);
    p.prevX = s.x; p.prevZ = s.z;
    this.refreshStats(p);
    p.hearts = this.maxHearts(p);
    p.lastInputAt = this.time; p.riseLeft = this.riseBudget(p); p.moveAllowance = this.maxSpeed(p) * 1.3 + 3.5;
    // cooldowns continue where they were when the player left (rejoining doesn't reset them)
    const cd = p.profile.cd, t = this.time;
    p.cdFreeze = t + cd.freeze; p.cdCloak = t + cd.cloak; p.cdTeleport = t + cd.teleport;
    this.players.set(p.id, p);
    if (this.nextMeteorAt === Infinity) this.nextMeteorAt = this.time + Number(process.env.LEO_FIRST_METEOR ?? 75); // first meteor ~1 min after someone arrives
    this.send(p, { t: 'welcome', id: p.id, session, you: this.you(p), spawn: [s.x, s.y, s.z], phase: this.phase, weather: this.weather,
      mods: this.save.data.modules.map(m => this.modSnap(m)), ready: this.readyFor(p), newLands: NEW_LANDS || undefined, glowside: GLOWSIDE || undefined,
      items: [...this.items.values()].map(it => [it.id, it.kind, r2(it.x), r2(it.y), r2(it.z), it.value] as ItemSnap) });
    const m = currentMission(p.profile.mission);
    this.send(p, { t: 'radio', title: m.title, text: m.radio, goal: this.radioGoal(p, m) });
    this.vaultCounts(p);
    if (p.profile.mission.i === 0 && p.profile.mission.p === 0) this.firstCoins(p.profile.name, s);
    this.trackTeams();
    this.sendClans(p); this.offersFor(p); this.sendRace(p);
    if (this.shield) this.send(p, this.shieldView(p));
    if (this.boss && !this.boss.bot) { const B = this.boss; this.send(p, { t: 'boss', state: 'incoming', x: r2(B.x), y: r2(heightAt(B.x, B.z)), z: r2(B.z), eta: r2(Math.max(0, B.arriveAt - this.time)) }); } // joined during the warning: the meteor is on its way
    this.sys(`${p.profile.name} landed on Leo Planet!`);
  }

  /** 📊 Record a play metric for the balance report (host: stats). */
  metric(p: Player | string, kind: string, value = 1, info?: string) { this.database?.metric(typeof p === 'string' ? p : p.profile.name, kind, value, info); }

  remove(p: Player) {
    if (!this.players.has(p.id)) return;
    // leaving while knocked down counts as a knockout (the carried coins drop) — no escaping by closing the tab
    if (p.life === LifeState.Downed) this.knockOut(p);
    const t = this.time;
    p.profile.cd = { freeze: Math.max(0, p.cdFreeze - t), cloak: Math.max(0, p.cdCloak - t), teleport: Math.max(0, p.cdTeleport - t) };
    this.players.delete(p.id);
    forgetClanPlayer(p); forgetRaidPlayer(p); forgetBuildPlayer(p);
    for (const o of this.players.values()) if (o.ride === p.id) { o.ride = 0; this.sendYou(o); }
    for (const o of this.players.values()) if (o.offer?.fromId === p.id) o.offer = null;
    this.store.markDirty(p.profile.name);
    this.sys(`${p.profile.name} left.`);
  }














  nextOfferId = 1;

























  // ---------- simulation ----------
  tick() {
    try { this.tickInner(); } catch (e) { console.error('[error] tick', e); }
  }
  tickInner() {
    this.time += DT;
    this.updateEnv();
    this.tickPlayers();
    this.tickBots();
    this.tickNpcs();
    this.tickBuildings();
    this.tickShield();
    this.tickSiege();
    this.tickRockets();
    this.tickCalls();
    if (!this.skipSnap) this.sendSnapshots();
  }



}

// attach the methods that live in server/world/*.ts
Object.assign(World.prototype, clansMethods, raidsMethods, teamplayMethods, learningMethods, itemsMethods, missionsMethods, movementMethods, combatMethods, economyMethods, botsMethods, buildingMethods, rocketsMethods, siegeMethods, planetsMethods, toyMethods, callsMethods, progressMethods, pingsMethods, arcadeMethods, neuroMethods, flyPetMethods, dangerMethods, crewsMethods, eventsMethods, playersMethods, glowsideMethods);
