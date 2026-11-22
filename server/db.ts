// Tiny SQLite adapter: uses the SQLite built into the runtime.
//  - Bun (the portable runtime on the Mac): bun:sqlite
//  - Node 22.13+: node:sqlite
// No native module to compile, nothing to download.
import fs from 'node:fs';
import path from 'node:path';

export interface Stmt {
  run(...params: unknown[]): void;
  get<T = any>(...params: unknown[]): T | undefined;
  all<T = any>(...params: unknown[]): T[];
}
export interface Db {
  exec(sql: string): void;
  prepare(sql: string): Stmt;
  close(): void;
  /** Run fn inside one transaction (all or nothing). */
  tx<T>(fn: () => T): T;
}

const isBun = typeof (globalThis as any).Bun !== 'undefined';

export async function openDb(file: string): Promise<Db> {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let raw: any;
  if (isBun) {
    const { Database } = await import('bun:sqlite' as string);
    raw = new Database(file, { create: true });
  } else {
    // Node prints an "experimental" warning for its built-in SQLite; it's stable enough for us, so hide that one line
    const emit = process.emitWarning;
    process.emitWarning = ((w: unknown, ...a: unknown[]) => { if (String(w).includes('SQLite')) return; return (emit as any).call(process, w, ...a); }) as typeof process.emitWarning;
    const { DatabaseSync } = await import('node:sqlite' as string);
    raw = new DatabaseSync(file);
  }
  const cache = new Map<string, any>();
  const db: Db = {
    exec: (sql) => raw.exec(sql),
    prepare(sql) {
      let s = cache.get(sql);
      if (!s) { s = raw.prepare(sql); cache.set(sql, s); }
      return {
        run: (...p) => { s.run(...p); },
        get: (...p) => s.get(...p) ?? undefined,
        all: (...p) => s.all(...p),
      };
    },
    close: () => raw.close(),
    tx(fn) {
      raw.exec('BEGIN IMMEDIATE');
      try { const r = fn(); raw.exec('COMMIT'); return r; }
      catch (e) { try { raw.exec('ROLLBACK'); } catch { /* ignore */ } throw e; }
    },
  };
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 2000;');
  // quick sanity check: refuse to run on a damaged database instead of silently losing data
  const check = db.prepare('PRAGMA quick_check').get<Record<string, string>>();
  const verdict = check ? Object.values(check)[0] : 'ok';
  if (verdict !== 'ok') throw new Error(`Database check failed (${verdict}). Restore a backup from data/backups.`);
  return db;
}
