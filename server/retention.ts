// Data retention (VS-00b, spec docs/specs/vertical-slice.md §8): pruning at start and daily, `forget`, tombstones.
// Logs here carry COUNTS ONLY: never a callsign, a path with a name, or any content.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { WorldData } from './store';
import type { Db } from './db';
import { log } from './log';

const DAY = 86400_000;
/** Reversible numbers (spec §8). */
export const RETENTION = { metricsDays: 90, feedbackTextDays: 30, backupsDays: 30, leftoverDays: 30, tombstoneDays: 32 } as const;

export interface PruneCounts { metrics: number; feedbackText: number; backups: number; leftovers: number; tombstones: number }

/** One step must never stop the others, and nothing here may crash the server. */
function step(name: string, fn: () => number): number {
  try { return fn(); } catch { log.error(`[retention] step "${name}" failed (skipped)`); return 0; }
}

/** Remove regular files in `dir` that match `pick` and whose mtime is older than `days`. Directories are never touched. */
function removeOld(dir: string, pick: (name: string) => boolean, days: number, now: number): number {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isFile() || !pick(e.name)) continue;
    const f = path.join(dir, e.name);
    try { if (now - fs.statSync(f).mtimeMs > days * DAY) { fs.rmSync(f); n++; } } catch { /* one bad file does not stop the rest */ }
  }
  return n;
}

/**
 * Prune everything the retention table (§8) names, and nothing else:
 *  - `metrics` rows older than 90 days; feedback text (`info` of kind 'feedback') older than 30 days is set to NULL
 *  - EVERY file in LEO_DATA/backups/ older than 30 days (by mtime), whatever its name
 *  - `*.migrated`, `restore.db` and `restore.db.rejected` in LEO_DATA older than 30 days (by mtime)
 *  - tombstones older than 30 days
 */
export function pruneData(db: Db, dir: string, now = Date.now()): PruneCounts {
  const cut = (days: number) => new Date(now - days * DAY).toISOString();
  const c: PruneCounts = { metrics: 0, feedbackText: 0, backups: 0, leftovers: 0, tombstones: 0 };
  c.feedbackText = step('feedback text', () => {
    const q = "FROM metrics WHERE kind = 'feedback' AND info IS NOT NULL AND ts < ?";
    const n = db.prepare(`SELECT COUNT(*) AS n ${q}`).get<{ n: number }>(cut(RETENTION.feedbackTextDays))?.n ?? 0;
    if (n) db.prepare(`UPDATE metrics SET info = NULL WHERE kind = 'feedback' AND info IS NOT NULL AND ts < ?`).run(cut(RETENTION.feedbackTextDays));
    return n;
  });
  c.metrics = step('metrics', () => {
    const n = db.prepare('SELECT COUNT(*) AS n FROM metrics WHERE ts < ?').get<{ n: number }>(cut(RETENTION.metricsDays))?.n ?? 0;
    if (n) db.prepare('DELETE FROM metrics WHERE ts < ?').run(cut(RETENTION.metricsDays));
    return n;
  });
  c.backups = step('backups', () => { const b = path.join(dir, 'backups'); return fs.existsSync(b) ? removeOld(b, () => true, RETENTION.backupsDays, now) : 0; });
  c.leftovers = step('leftovers', () => removeOld(dir, f => f.endsWith('.migrated') || f === 'restore.db' || f === 'restore.db.rejected', RETENTION.leftoverDays, now));
  c.tombstones = step('tombstones', () => {
    const all = readTombstones(dir), keep = all.filter(t => now - Date.parse(t.at) <= RETENTION.tombstoneDays * DAY);
    if (keep.length !== all.length) writeTombstones(dir, keep);
    return all.length - keep.length;
  });
  log.info(`[retention] pruned metrics ${c.metrics}, feedback texts ${c.feedbackText}, backup files ${c.backups}, leftovers ${c.leftovers}, tombstones ${c.tombstones}`);
  return c;
}

/** Prune now (at start) and then once a day. */
export function startRetention(db: Db, dir: string): NodeJS.Timeout {
  pruneData(db, dir);
  return setInterval(() => pruneData(db, dir), DAY).unref();
}

// ---------- tombstones (R4): SHA-256 of the lower-case key + the date; kept OUTSIDE leo.db so a restore cannot bring a player back ----------
export interface Tombstone { h: string; at: string }
const tombFile = (dir: string) => path.join(dir, 'tombstones.json');
export const keyHash = (key: string) => crypto.createHash('sha256').update(key.toLowerCase()).digest('hex');

export function readTombstones(dir: string): Tombstone[] {
  try {
    const v = JSON.parse(fs.readFileSync(tombFile(dir), 'utf8'));
    return Array.isArray(v) ? v.filter((t): t is Tombstone => typeof t?.h === 'string' && typeof t?.at === 'string') : [];
  } catch { return []; }
}
function writeTombstones(dir: string, list: Tombstone[]) { fs.writeFileSync(tombFile(dir), JSON.stringify(list), { mode: 0o600 }); }
export function addTombstone(dir: string, key: string, now = Date.now()) {
  const h = keyHash(key), list = readTombstones(dir).filter(t => t.h !== h);
  list.push({ h, at: new Date(now).toISOString() });
  writeTombstones(dir, list);
}

// ---------- forget (R3) ----------
export interface ForgetCounts { profiles: number; metrics: number; attempts: number; buildings: number; clans: number; parentLinks: number }
export const emptyForget = (): ForgetCounts => ({ profiles: 0, metrics: 0, attempts: 0, buildings: 0, clans: 0, parentLinks: 0 });

/** Remove a player from the shared world data: buildings, clan membership (leadership passes on, or the clan is disbanded). Returns removed building ids. */
export function scrubWorld(data: WorldData, key: string, counts = emptyForget()): { removedModules: number[]; changed: boolean } {
  const removedModules: number[] = [];
  let changed = false;
  if (Array.isArray(data.modules)) {
    const keep = data.modules.filter(m => { if (m.owner === key) { removedModules.push(m.id); return false; } return true; });
    if (removedModules.length) { data.modules = keep; counts.buildings += removedModules.length; changed = true; }
    for (const m of data.modules) if (m.occupiers?.includes(key)) { m.occupiers = m.occupiers.filter(x => x !== key); changed = true; }
  }
  const gone: number[] = [];
  for (const c of data.clans ?? []) {
    if (!c.members.includes(key) && c.leader !== key) continue;
    changed = true; counts.clans++;
    c.members = c.members.filter(x => x !== key);
    if (c.joined) delete c.joined[key];
    if (c.roles) delete c.roles[key];
    if (c.roleAt) delete c.roleAt[key];
    if (!c.members.length) gone.push(c.id); else if (c.leader === key) c.leader = c.members[0];
  }
  if (gone.length) {
    data.clans = (data.clans ?? []).filter(c => !gone.includes(c.id));
    for (const k of Object.keys(data.rels ?? {})) if (k.split(':').map(Number).some(i => gone.includes(i))) delete data.rels![k];
    for (const m of data.modules ?? []) if (m.occupiedBy && gone.includes(m.occupiedBy)) { delete m.occupiedBy; delete m.occupiedUntil; delete m.occupiers; }
  }
  return { removedModules, changed };
}

/**
 * Database part of `forget`: the player's profile, metrics (incl. feedback), attempts, buildings and clan membership in the saved
 * world, and `parent` links of other players that point to them. Idempotent. Live in-memory copies are the caller's job.
 */
export function forgetInDb(db: Db, rawKey: string, counts = emptyForget(), before?: string): ForgetCounts {
  const key = rawKey.toLowerCase();
  db.exec('PRAGMA secure_delete = ON');
  db.tx(() => { // one transaction: all or nothing
    // `before` (tombstone re-apply): only what existed before the tombstone date; a player who registered the name later is a new person
    const row = db.prepare('SELECT data FROM players WHERE key = ?').get<{ data: string }>(key);
    let newer = false;
    if (row && before) { try { const ca = JSON.parse(row.data)?.createdAt; newer = typeof ca !== 'string' || ca >= before; } catch { newer = true; } }
    const tsCut = before ? ' AND ts < ?' : '';
    const args = before ? [key, before] : [key];
    if (row && !newer) { counts.profiles++; db.prepare('DELETE FROM players WHERE key = ?').run(key); }
    counts.metrics += db.prepare(`SELECT COUNT(*) AS n FROM metrics WHERE lower(player) = ?${tsCut}`).get<{ n: number }>(...args)?.n ?? 0;
    db.prepare(`DELETE FROM metrics WHERE lower(player) = ?${tsCut}`).run(...args);
    counts.attempts += db.prepare(`SELECT COUNT(*) AS n FROM attempts WHERE lower(player) = ?${tsCut}`).get<{ n: number }>(...args)?.n ?? 0;
    db.prepare(`DELETE FROM attempts WHERE lower(player) = ?${tsCut}`).run(...args);
    if (newer) return; // buildings, clan seat and parent links now belong to the new player
    for (const r of db.prepare('SELECT key, data FROM players').all<{ key: string; data: string }>()) {
      let p: any; try { p = JSON.parse(r.data); } catch { continue; }
      const linked = typeof p?.parent === 'string' && p.parent.toLowerCase() === key;
      const goal = typeof p?.goal?.by === 'string' && p.goal.by.toLowerCase() === key; // a goal holds the name and the words of whoever set it
      if (linked || goal) {
        if (linked) { delete p.parent; counts.parentLinks++; }
        if (goal) delete p.goal;
        db.prepare('UPDATE players SET data = ? WHERE key = ?').run(JSON.stringify(p), r.key);
      }
    }
    const wrow = db.prepare('SELECT value FROM kv WHERE key = ?').get<{ value: string }>('world');
    if (wrow) {
      let w: WorldData | null = null; try { w = JSON.parse(wrow.value); } catch { /* damaged world: WorldSave refuses it anyway */ }
      if (w && scrubWorld(w, key, counts).changed) db.prepare('UPDATE kv SET value = ? WHERE key = ?').run(JSON.stringify(w), 'world');
    }
  });
  try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* best effort: old pages leave the WAL file */ }
  return counts;
}

/** After a restore (or any start): forget again every player whose hashed key has a tombstone. Returns the number of players forgotten. */
export function applyTombstones(db: Db, dir: string): number {
  try {
    const tombs = new Map(readTombstones(dir).map(t => [t.h, t.at] as const));
    if (!tombs.size) return 0;
    const keys = new Set<string>();
    for (const r of db.prepare('SELECT key FROM players').all<{ key: string }>()) keys.add(r.key.toLowerCase());
    for (const r of db.prepare('SELECT DISTINCT lower(player) AS k FROM metrics').all<{ k: string }>()) keys.add(r.k);
    for (const r of db.prepare('SELECT DISTINCT lower(player) AS k FROM attempts').all<{ k: string }>()) keys.add(r.k);
    const row = db.prepare('SELECT value FROM kv WHERE key = ?').get<{ value: string }>('world');
    try {
      const w = row ? JSON.parse(row.value) as WorldData : null;
      for (const m of w?.modules ?? []) if (typeof m.owner === 'string') keys.add(m.owner.toLowerCase());
      for (const c of w?.clans ?? []) for (const k of c.members) if (typeof k === 'string') keys.add(k.toLowerCase());
    } catch { /* ignore */ }
    let n = 0;
    for (const k of keys) { const at = tombs.get(keyHash(k)); if (at) { const c = forgetInDb(db, k, emptyForget(), at); if (c.profiles + c.metrics + c.attempts + c.buildings + c.clans + c.parentLinks) n++; } }
    if (n) log.info(`[retention] tombstones re-applied: ${n} player(s) forgotten again`);
    return n;
  } catch { log.error('[retention] re-applying tombstones failed'); return 0; }
}
