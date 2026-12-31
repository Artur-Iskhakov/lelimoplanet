import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { isArtifactId, MAX_LEVEL, type Owned } from '../shared/artifacts';
import { isModuleId, type Placed } from '../shared/buildings';
import { CREWS } from '../shared/crews';
import { STORY } from '../shared/missions';
import { openDb, type Db } from './db';
import { log } from './log';
import { applyTombstones, startRetention } from './retention';

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: string, len: number) => Promise<Buffer>;

export interface Profile {
  name: string; salt: string; hash: string;
  coins: number;   // carried — lost when knocked out
  vault: number;   // safe in the Vault
  arts: Owned;     // artifact -> level
  mission: import('../shared/missions').MissionProgress;
  biomes: number[];
  friends: number[]; // friendship with each rival crew
  look: { suit: number; visor: number; /** 🐸 0 = classic astronaut, then the animal astronauts (shared/species.ts) */ species?: number };
  superCharge: number;
  cd: { freeze: number; cloak: number; teleport: number }; // seconds left when the player left (no reset by rejoining)
  stats: { coins: number; zaps: number; kos: number; revives: number; bots: number };
  /** Learning: level (-1 = not chosen yet), Molly Stars, researched tech nodes, progress per topic, running research. */
  learn: {
    level: number; stars: number; starsTotal: number; nodes: string[];
    /** ⬆️ Mk II / Mk III research upgrades bought with Molly Stars (topic → 2 or 3) */
    mk?: Partial<Record<import('../shared/learning/types').TopicId, number>>;
    know: Record<string, { solved: number; tries: number; m?: number; at?: string; /** A8: last answers */ h?: import('../shared/learning/adapt').Outcome[]; /** A8: topic level shift −1..1 */ lv?: number }>;
    review?: { day: string; done: number };
    research: { node: string; done: number } | null;
    /** researches started (and paid) but set aside for another one: node → tasks done. Going back continues there, for free. */
    paused?: Record<string, number>;
  };
  storyVer?: number;
  /** 🌿 Peaceful mode: monsters and raiders leave this player alone, and the player cannot zap them */
  peace?: boolean;
  /** 🧸 has joined as a little astronaut before (the first time switches Peaceful mode on) */
  littleSeen?: boolean;
  /** set when this player attacks another base: the newbie raid shield ends */
  shieldOff?: boolean;
  banned?: boolean;
  pinReset?: boolean; // the host reset the PIN: the next login sets a new one
  createdAt: string; lastSeen: string;
  /** rocket levels this player already got the landing reward for (each level is paid once, whatever the team) */
  rocketPaid?: number[];
  /** the rocket team this player last built for, and since when (ms) — new team members get landing rewards only after a while */
  teamKey?: string; teamSince?: number;
  /** 🏃 runs faster until this time (ms) — trained at a Gym */
  fitUntil?: number;
  /** got the Nova colony reward already (paid once per player) — old saves; now libiPaid */
  novaPaid?: boolean;
  /** 🚩 highest Libi colony stage this player was paid for (each stage pays once per player) */
  libiPaid?: number;
  /** 🧸 Toy Moon (the youngest players): right answers and the hat they wear */
  junior?: { right: number; hat: number };
  /** ⚡ Molly Arcade: best score per level, wins today (for the daily star cap) */
  arcade?: { best: number[]; day: string; wins: number; played: number };
  /** 🪰 Neuro Lab achievements: kinds ever achieved (firsts pay once), stars from repeats today (daily cap) */
  neuro?: import('../shared/neuro').NeuroState;
  /** 🪰 Fly School + pet fly: finished stages, released, out, practice lessons, band, dedupe nonces (never times) */
  flyPet?: import('../shared/flypet').FlyPetState;
  /** 🔧 gear tuned with Lab knowledge: gadget → until (ms) */
  gearTuned?: Partial<Record<import('../shared/artifacts').ArtifactId, number>>;
  /** 🗓️ weekly streak: right Lab answers this week, last week that counted, streak length, freezes */
  mollyWeek?: { week: string; count: number; last?: string; streak: number; freezes: number };
  /** 🎯 this week's goal (set by the player or the linked parent) */
  goal?: import('../shared/progress').Goal;
  /** 🧑‍🏫 Cadet Coach stars earned today (helping a little one on Toy Moon) */
  coach?: { day: string; n: number };
  /** 👨‍👧 the parent account that may see this player's progress and set goals */
  parent?: string;
  /** 🐚 Tide Shore discoveries (game progress: deleted with the player) */
  shore?: import('../shared/shore').ShoreState;
  /** 🌗 pearls found on Glowside (game progress: deleted with the player) */
  glow?: import('../shared/glowFinds').GlowFinds;
}

export interface WorldData {
  /** landed = some ship has landed already; level = the rocket being built now (1 = Colony Ship) */
  modules: Placed[]; nextId: number; landed: boolean; level?: number;
  /** 🚀 rocket progress per team ('free' = players without a clan, 'c<id>' = a clan); first team to land each level (tag) */
  teams?: Record<string, import('./world/rockets').TeamState>; raceFirsts?: Record<number, string>;
  /** players created before this time (ms) already got the level 1 reward from the old shared Colony Ship */
  paidBefore?: number;
  /** 🚩 teams that founded a colony on Nova (in order) */
  novaColonies?: string[];
  /** Habitat Domes that already founded a Nova colony (a dome founds only once, whatever its team) */
  novaHabs?: number[];
  /** ⏱️ how long teams played each rocket level (newest last, at most 200) */
  levelTimes?: { team: string; level: number; how: string; playMin: number; realMin?: number; at: string }[];
  /** player clans and the relations between them ("a:b" → state) */
  clans?: import('../shared/clans').Clan[]; rels?: Record<string, import('../shared/clans').RelState>; nextClanId?: number;
}

const SCHEMA_VERSION = 3;

/** Opens data/leo.db, migrates old JSON saves, and keeps hourly/daily backups. */
export class Database {
  /** the daily prune timer (cleared by close()) */
  pruneTimer?: NodeJS.Timeout;
  private constructor(public db: Db, public dir: string) {}
  /** the 2-second save timers of Store and WorldSave (cleared by close(), so nothing writes to a closed database) */
  readonly saveTimers: NodeJS.Timeout[] = [];
  close() { clearInterval(this.pruneTimer); clearInterval(this.hourlyTimer); for (const t of this.saveTimers) clearInterval(t); this.db.close(); }
  private hourlyTimer?: NodeJS.Timeout;

  static async open(dir: string): Promise<Database> {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'leo.db');
    const existed = fs.existsSync(file);
    const db = await openDb(file);
    const d = new Database(db, dir);
    d.migrate();
    if (!existed) d.importJson();
    applyTombstones(db, dir); // R4: a restored save must not bring a forgotten player back
    d.pruneTimer = startRetention(db, dir);  // R2: prune at start and daily (never throws)
    d.backup('start');
    d.hourlyTimer = setInterval(() => d.backup('hourly'), 3600_000).unref();
    return d;
  }

  private migrate() {
    const v = this.db.prepare('PRAGMA user_version').get<{ user_version: number }>()?.user_version ?? 0;
    if (v > SCHEMA_VERSION) throw new Error(`data/leo.db was made by a newer version of the game (schema ${v}). Update the game.`);
    if (v < 1) {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS players (key TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        PRAGMA user_version = 1;`);
    }
    if (v < 2) {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS attempts (
          id INTEGER PRIMARY KEY AUTOINCREMENT, player TEXT NOT NULL, ts TEXT NOT NULL,
          topic TEXT NOT NULL, level INTEGER NOT NULL, mode TEXT NOT NULL, ok INTEGER NOT NULL,
          task TEXT NOT NULL, resp TEXT NOT NULL, stars INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS attempts_player ON attempts(player, ts);
        PRAGMA user_version = 2;`);
    }
    if (v < 3) {
      // 📊 small play metrics (to see if learning and fun are in balance): one row per event
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS metrics (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, player TEXT NOT NULL, kind TEXT NOT NULL, value REAL NOT NULL DEFAULT 1, info TEXT);
        CREATE INDEX IF NOT EXISTS metrics_ts ON metrics(ts);
        PRAGMA user_version = 3;`);
    }
  }

  /** First start after the update: copy players.json / world.json into the database (originals are kept, renamed). */
  private importJson() {
    const pj = path.join(this.dir, 'players.json'), wj = path.join(this.dir, 'world.json');
    let n = 0;
    this.db.tx(() => {
      if (fs.existsSync(pj)) {
        const all = JSON.parse(fs.readFileSync(pj, 'utf8')) as Record<string, any>;
        for (const [k, p] of Object.entries(all)) { this.db.prepare('INSERT OR REPLACE INTO players (key, data, updated_at) VALUES (?, ?, ?)').run(k, JSON.stringify(migrateProfile(p)), new Date().toISOString()); n++; }
      }
      if (fs.existsSync(wj)) this.db.prepare('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)').run('world', fs.readFileSync(wj, 'utf8'));
    });
    for (const f of [pj, wj]) if (fs.existsSync(f)) fs.renameSync(f, f + '.migrated');
    if (n) log.info(`[db] imported ${n} players from players.json`);
  }

  /** Remember one answered task (for the Library and the progress report). */
  logAttempt(a: { player: string; topic: string; level: number; mode: string; ok: boolean; task: unknown; resp: unknown; stars: number }) {
    try {
      this.db.prepare('INSERT INTO attempts (player, ts, topic, level, mode, ok, task, resp, stars) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(a.player, new Date().toISOString(), a.topic, a.level, a.mode, a.ok ? 1 : 0, JSON.stringify(a.task), JSON.stringify(a.resp), a.stars);
    } catch (e) { log.error('[db] attempt not saved', e); }
  }
  /** 📊 One play event (session minutes, coins spent on gear, stars earned, a Toy Moon answer…). */
  metric(player: string, kind: string, value = 1, info?: string) {
    try { this.db.prepare('INSERT INTO metrics (ts, player, kind, value, info) VALUES (?, ?, ?, ?, ?)').run(new Date().toISOString(), player.toLowerCase(), kind, value, info ?? null); }
    catch (e) { log.error('[db] metric not saved', e); }
  }
  /** 📊 Has this player any row of this kind? (inst_open is written once per player) */
  hasMetric(player: string, kind: string) {
    try { return !!this.db.prepare('SELECT 1 AS x FROM metrics WHERE player = ? AND kind = ? LIMIT 1').get(player.toLowerCase(), kind); } catch { return true; }
  }
  /** 📊 Sums per player and kind since a time (ISO). */
  metricSums(since: string) {
    return this.db.prepare('SELECT player, kind, SUM(value) AS total, COUNT(*) AS n FROM metrics WHERE ts >= ? GROUP BY player, kind')
      .all<{ player: string; kind: string; total: number; n: number }>(since);
  }
  /** 💬 Latest playtest feedback. */
  feedback(limit = 20) { return this.db.prepare("SELECT ts, player, value, info FROM metrics WHERE kind = 'feedback' ORDER BY id DESC LIMIT ?").all<{ ts: string; player: string; value: number; info: string | null }>(limit); }
  /** 📊 Wrong answers per topic of one player since a time (the typical mistakes in the progress view). */
  mistakeTopics(player: string, since: string) {
    return this.db.prepare('SELECT topic, COUNT(*) AS n FROM attempts WHERE player = ? AND ts >= ? AND ok = 0 GROUP BY topic ORDER BY n DESC LIMIT 3').all<{ topic: string; n: number }>(player, since);
  }
  /** 📊 The same, for one player (the progress view). */
  metricSumsOf(player: string, since: string) {
    return this.db.prepare('SELECT player, kind, SUM(value) AS total, COUNT(*) AS n FROM metrics WHERE player = ? AND ts >= ? GROUP BY kind').all<{ player: string; kind: string; total: number; n: number }>(player, since);
  }
  attemptSumsOf(player: string, since: string) {
    return this.db.prepare('SELECT player, COUNT(*) AS tries, SUM(ok) AS correct, SUM(stars) AS stars FROM attempts WHERE player = ? AND ts >= ?').get<{ player: string; tries: number; correct: number; stars: number }>(player, since);
  }
  /** 📊 Lab answers per player since a time (all modes). */
  attemptSums(since: string) {
    return this.db.prepare('SELECT player, COUNT(*) AS tries, SUM(ok) AS correct, SUM(stars) AS stars FROM attempts WHERE ts >= ? GROUP BY player')
      .all<{ player: string; tries: number; correct: number; stars: number }>(since);
  }
  /** Latest answered tasks of a player (newest first). */
  attempts(player: string, limit = 60) {
    return this.db.prepare('SELECT ts, topic, level, mode, ok, task, resp, stars FROM attempts WHERE player = ? ORDER BY id DESC LIMIT ?')
      .all<{ ts: string; topic: string; level: number; mode: string; ok: number; task: string; resp: string; stars: number }>(player, limit);
  }
  /** Totals per topic for the progress report. */
  attemptStats(player: string) {
    return this.db.prepare('SELECT topic, COUNT(*) AS tries, SUM(ok) AS correct, MAX(ts) AS last FROM attempts WHERE player = ? GROUP BY topic')
      .all<{ topic: string; tries: number; correct: number; last: string }>(player);
  }

  /** Copy the whole database to data/backups. Keeps 24 hourly copies and 14 daily copies. */
  backup(kind: 'start' | 'hourly' | 'manual') {
    try {
      const dir = path.join(this.dir, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const stamp = new Date().toISOString().slice(0, 13).replace('T', '-');
      const file = path.join(dir, `leo-${stamp}${kind === 'hourly' ? '' : '-' + kind}.db`);
      if (fs.existsSync(file)) fs.rmSync(file);
      this.db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
      const files = fs.readdirSync(dir).filter(f => /^leo-\d{4}-\d\d-\d\d-\d\d.*\.db$/.test(f)).sort().reverse();
      const keep = new Set(files.slice(0, 24));        // the last 24 copies
      const days = new Set<string>();
      for (const f of files) { const day = f.slice(4, 14); if (!days.has(day) && days.size < 14) { days.add(day); keep.add(f); } } // + newest copy of each of the last 14 days
      for (const f of files) if (!keep.has(f)) fs.rmSync(path.join(dir, f));
      return file;
    } catch (e) { log.error('[db] backup failed', e); return null; }
  }
}

/** Login sessions that live through a server restart (a crash or the watchdog must not make every child type the PIN again).
 *  Only the SHA-256 of a token is kept (in memory and in the `sessions` table), with the name and the end time: a copy of the
 *  database gives nobody a way in. Used like a Map from that hash: every set / delete is written at once. Never logs a token. */
export class Sessions extends Map<string, { name: string; exp: number }> {
  static hash(token: string) { return crypto.createHash('sha256').update(token).digest('hex'); }
  private d?: Database;
  constructor(d: Database, store: Store, now = Date.now()) {
    super();
    // outside the schema version on purpose: an older server can still open this save (it just ignores the table)
    d.db.exec('CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, name TEXT NOT NULL, exp INTEGER NOT NULL)');
    for (const r of d.db.prepare('SELECT hash, name, exp FROM sessions').all<{ hash: string; name: string; exp: number }>()) {
      const p = store.get(r.name);
      if (r.exp > now && p && !p.banned && !p.pinReset) super.set(r.hash, { name: r.name, exp: r.exp }); // forgotten (also by a restored save), banned, reset or too old: gone
    }
    this.d = d;
    this.write(() => { d.db.exec('DELETE FROM sessions'); for (const [h, s] of this) d.db.prepare('INSERT INTO sessions (hash, name, exp) VALUES (?, ?, ?)').run(h, s.name, s.exp); });
  }
  private write(fn: () => void) { try { this.d?.db.tx(fn); } catch (e) { log.error('[db] session not saved', (e as Error)?.message); } }
  override set(hash: string, s: { name: string; exp: number }) {
    this.write(() => this.d!.db.prepare('INSERT INTO sessions (hash, name, exp) VALUES (?, ?, ?) ON CONFLICT(hash) DO UPDATE SET name = excluded.name, exp = excluded.exp').run(hash, s.name, s.exp));
    return super.set(hash, s);
  }
  override delete(hash: string) { this.write(() => this.d!.db.prepare('DELETE FROM sessions WHERE hash = ?').run(hash)); return super.delete(hash); }
  override clear() { this.write(() => this.d!.db.exec('DELETE FROM sessions')); super.clear(); }
}

export class Store {
  private profiles: Record<string, Profile> = {};
  private dirtyKeys = new Set<string>();

  constructor(private d: Database) {
    for (const row of d.db.prepare('SELECT key, data FROM players').all<{ key: string; data: string }>()) {
      this.profiles[row.key] = migrateProfile(JSON.parse(row.data));
    }
    d.saveTimers.push(setInterval(() => this.flush(), 2000).unref());
  }

  private async hashPin(pin: string, salt: string) { return (await scrypt(pin, salt, 32)).toString('hex'); }

  count() { return Object.keys(this.profiles).length; }
  all() { return Object.values(this.profiles); }
  get(key: string): Profile | undefined { return this.profiles[key.toLowerCase()]; }

  /** `forget`: drop a player from memory (the saved rows are removed by the caller). Links that point to them are cleared. */
  forget(key: string): number {
    key = key.toLowerCase();
    delete this.profiles[key]; this.dirtyKeys.delete(key);
    let links = 0;
    for (const [k, p] of Object.entries(this.profiles)) if (p.parent?.toLowerCase() === key) { p.parent = undefined; this.dirtyKeys.add(k); links++; }
    return links;
  }

  /** True when `pin` is this player's PIN (the same scrypt check as login; never creates or changes anything). */
  async verifyPin(key: string, pin: string): Promise<boolean> {
    const p = this.profiles[key.toLowerCase()];
    if (!p || p.pinReset) return false;
    const h = await this.hashPin(pin, p.salt);
    return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(p.hash, 'hex'));
  }

  /** Log in or register. Returns the profile, or an error text. `created` tells if this is a new player. */
  async login(name: string, pin: string, canCreate: () => string | null): Promise<{ p: Profile; created: boolean } | string> {
    const key = name.toLowerCase();
    let p = this.profiles[key];
    if (!p) {
      const why = canCreate(); if (why) return why;
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = await this.hashPin(pin, salt);
      if (this.profiles[key]) return 'This name was just taken. Try again.';
      p = this.profiles[key] = migrateProfile({ name, salt, hash, createdAt: new Date().toISOString() });
      this.markDirty(key);
      return { p, created: true };
    }
    if (p.banned) return 'This name is not allowed on this server.';
    if (p.pinReset) { // the host reset the PIN: this login sets the new one
      p.salt = crypto.randomBytes(16).toString('hex'); p.hash = await this.hashPin(pin, p.salt); p.pinReset = false;
      this.markDirty(key);
      return { p, created: false };
    }
    const h = await this.hashPin(pin, p.salt);
    if (!crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(p.hash, 'hex'))) return 'Wrong PIN for this name. (New player? Pick another name.)';
    p.lastSeen = new Date().toISOString();
    this.markDirty(key);
    return { p, created: false };
  }

  /** Mark a profile as changed (it is written to disk within 2 s). Without a key: all online changes are flushed by the caller. */
  markDirty(key?: string) { if (key) this.dirtyKeys.add(key.toLowerCase()); else this.allDirty = true; }
  private allDirty = false;
  /** Profiles of players online right now — always saved on flush. */
  online: () => Profile[] = () => [];

  /** write changed profiles; false = something could not be written (database locked or closed), kept dirty for the next try */
  flush(): boolean {
    if (this.allDirty) { for (const p of this.online()) this.dirtyKeys.add(p.name.toLowerCase()); this.allDirty = false; }
    if (!this.dirtyKeys.size) return true;
    const keys = [...this.dirtyKeys];
    try {
      const now = new Date().toISOString();
      this.d.db.tx(() => {
        for (const k of keys) {
          const p = this.profiles[k];
          if (!p) { this.d.db.prepare('DELETE FROM players WHERE key = ?').run(k); continue; }
          sanitizeMoney(p);
          this.d.db.prepare('INSERT INTO players (key, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').run(k, JSON.stringify(p), now);
        }
      });
      for (const k of keys) this.dirtyKeys.delete(k);
      return true;
    } catch (e) { log.error('[db] saving players failed (will retry)', e); return false; }
  }
}

/** Built modules and colony progress, shared by everyone. */
export class WorldSave {
  data: WorldData = { modules: [], nextId: 1, landed: false };
  private dirty = false;
  constructor(private d: Database) {
    const row = d.db.prepare('SELECT value FROM kv WHERE key = ?').get<{ value: string }>('world');
    if (row) {
      try { this.data = { ...this.data, ...JSON.parse(row.value) }; }
      catch (_e) { throw new Error('The saved world in data/leo.db is damaged. Restore a backup from data/backups.'); }
    }
    // drop anything that isn't a real module (old bugs could have saved junk)
    const ok = (m: any) => m && isModuleId(m.type) && [m.id, m.x, m.z, m.rot].every(Number.isFinite) && typeof m.owner === 'string';
    const before = this.data.modules.length;
    this.data.modules = (Array.isArray(this.data.modules) ? this.data.modules : []).filter(ok);
    if (this.data.modules.length !== before) { log.warn(`[world] removed ${before - this.data.modules.length} broken modules`); this.dirty = true; }
    // clans: keep only well-formed ones
    const okClan = (c: any) => c && Number.isInteger(c.id) && typeof c.name === 'string' && typeof c.tag === 'string' && Array.isArray(c.members) && c.members.length > 0 && c.members.every((m: unknown) => typeof m === 'string') && typeof c.leader === 'string';
    this.data.clans = (Array.isArray(this.data.clans) ? this.data.clans : []).filter(okClan);
    if (!this.data.rels || typeof this.data.rels !== 'object') this.data.rels = {};
    // rocket levels (v1.9): a world whose Colony Ship already landed goes on with level 2
    if (!Number.isInteger(this.data.level) || this.data.level! < 1) { this.data.level = this.data.landed ? 2 : 1; this.dirty = true; }
    // clan rockets (v2.0): the old shared rocket becomes the rocket of the players without a clan
    if (!this.data.teams || typeof this.data.teams !== 'object') {
      this.data.teams = { free: { level: this.data.level!, landed: !!this.data.landed } }; this.dirty = true;
      // the old shared Colony Ship already paid level 1 to the players of that time
      if (this.data.landed) this.data.paidBefore = Date.now();
    }
    this.data.nextClanId = Math.max(this.data.nextClanId ?? 1, ...this.data.clans.map(c => c.id + 1));
    d.saveTimers.push(setInterval(() => this.flush(), 2000).unref());
  }
  markDirty() { this.dirty = true; }
  /** false = could not be written (database locked or closed), stays dirty for the next try */
  flush(): boolean {
    if (!this.dirty) return true;
    try {
      this.d.db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('world', JSON.stringify(this.data));
      this.dirty = false;
      return true;
    } catch (e) { log.error('[db] saving world failed (will retry)', e); return false; }
  }
}

function sanitizeMoney(p: Profile) {
  if (!Number.isFinite(p.coins) || p.coins < 0) p.coins = 0;
  if (!Number.isFinite(p.vault) || p.vault < 0) p.vault = 0;
  p.coins = Math.floor(p.coins); p.vault = Math.floor(p.vault);
}

/** Upgrade old saves to the current format and repair damage from old bugs. */
export function migrateProfile(p: any): Profile {
  p.coins ??= 0;
  if (p.vault === undefined) { p.vault = p.coins; p.coins = 0; } // v1 saves: old coins go to the safe Vault
  if (!p.arts) { p.arts = {}; for (const a of p.artifacts ?? []) p.arts[a] = 1; }
  delete p.artifacts;
  p.mission ??= { i: 0, p: 0 };
  p.biomes ??= [];
  p.friends ??= CREWS.map(c => c.startFriendship);
  p.look ??= { suit: Math.floor(Math.random() * 8), visor: 0 };
  p.superCharge ??= 0;
  p.cd = { freeze: 0, cloak: 0, teleport: 0, ...(p.cd ?? {}) };
  p.stats = { coins: 0, zaps: 0, kos: 0, revives: 0, bots: 0, ...(p.stats ?? {}) };
  // story v2 inserted two Lab missions before 'Power Up' (index 16): players past it move forward by 2
  if ((p.storyVer ?? 1) < 2) { if (p.mission.i >= 17) p.mission.i += 2; p.storyVer = 2; }
  // story v3 inserted 'Smart Grid' + 'Night Shift' after 'First Breath' (index 19): players past it move forward by 2
  if (p.storyVer < 3) { if (p.mission.i >= 20) p.mission.i += 2; p.storyVer = 3; }
  // v4 (mission engine v2) added bonus missions: the bonus a player is on may now be a different one, so its progress starts again
  if (p.storyVer < 4) { if (p.mission.i >= STORY.length) p.mission = { i: p.mission.i, p: 0 }; p.storyVer = 4; }
  // v5: 'Team Spirit' now comes after 'First Contact', and 'Upgrade!' after 'Super Scout' (it needs research). Same mission for everyone
  // past them; players on 'Upgrade!', 'Team Spirit' or 'First Contact' (index 12-14) go on with 'First Contact'
  if (p.storyVer < 5) { const i = p.mission.i; if (i >= 15 && i <= 22) p.mission.i = i - 1; else if (i === 13 || i === 14) p.mission = { i: 12, p: 0 }; p.storyVer = 5; }
  // v6: 'Power Up' and 'Treasure Hunter' changed places (EARLY_BUILD): the progress of one does not count for the other
  if (p.storyVer < 6) { if (['m5', 'm17'].includes(STORY[p.mission.i]?.id)) p.mission = { i: p.mission.i, p: 0 }; p.storyVer = 6; }
  p.learn = { level: -1, stars: 0, starsTotal: 0, nodes: [], know: {}, research: null, ...(p.learn ?? {}) };
  if (!Number.isFinite(p.learn.stars) || p.learn.stars < 0) p.learn.stars = 0;
  p.lastSeen ??= new Date().toISOString();
  sanitizeMoney(p);
  const arts: Owned = {};
  for (const [k, v] of Object.entries(p.arts ?? {})) if (isArtifactId(k) && Number.isInteger(v) && (v as number) >= 1) arts[k] = Math.min(MAX_LEVEL, v as number);
  p.arts = arts;
  return p as Profile;
}
