// In-process watchdog (ADR 002): on Fly a hung server is only marked unhealthy, nobody restarts it (incident 28.11:
// the proxy stopped routing for over a day). So the server watches its own tick loop and, when it is clearly stuck,
// SAVES EVERYTHING and exits with a non-zero code; Fly's restart policy (`[[restart]] on-failure` in fly.toml) starts it again.
// Off unless LEO_WATCHDOG=1 (set in fly.toml): on a Mac nothing would bring the game back, and a sleeping Mac lags.
//
// Two rules:
// - lag (this thread): `latePct` >= 80% in 3 lag reports in a row (1 report a minute) → save, exit 70.
// - stall (a worker thread, server/watchdog-worker.ts): the tick loop has not beaten for > 4 min. A worker keeps running when
//   the main thread is blocked. It asks the main thread to save and exit; no answer in 60 s = the main thread is hung →
//   the worker kills the process (SIGKILL; the last 2 s of progress may be lost, nothing could save it anyway).
// Both rules: nothing in the first 10 min after boot, and a restart budget kept in LEO_DATA/watchdog.json
// (no restart within 30 min of the last one, at most 3 in 6 h). Over budget: log loudly and leave it to the GitHub
// Watchdog or a human, so we never burn Fly's restart retries and end up with a stopped machine.
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';

export interface Lag { latePct: number; tickMs: number }

/** exit code when the watchdog restarts the server (EX_SOFTWARE); any non-zero code makes Fly's on-failure policy restart */
export const WATCHDOG_EXIT = 70;
export const GRACE_MS = 10 * 60_000;
export const COOLDOWN_MS = 30 * 60_000, BUDGET_WINDOW_MS = 6 * 3600_000, BUDGET_MAX = 3;

// ---------- restart budget (shared by the main thread and the worker) ----------
export interface Budget { load(): number[]; save(trips: number[]): void }

/** may we restart now? `trips` = times (ms) of earlier watchdog restarts */
export function allowTrip(trips: number[], now: number): { ok: boolean; why: string } {
  const recent = trips.filter(t => Number.isFinite(t) && t <= now + 60_000 && now - t < BUDGET_WINDOW_MS);
  const last = Math.max(0, ...recent);
  if (last && now - last < COOLDOWN_MS) return { ok: false, why: `the last watchdog restart was ${Math.round((now - last) / 60_000)} min ago (min. 30)` };
  if (recent.length >= BUDGET_MAX) return { ok: false, why: `already ${recent.length} watchdog restarts in the last 6 h (max. ${BUDGET_MAX})` };
  return { ok: true, why: '' };
}

/** the budget lives in <data>/watchdog.json: { "trips": [ms, …] } (times only, nothing about players) */
export function fileBudget(file: string): Budget {
  return {
    load() {
      try { const t = JSON.parse(fs.readFileSync(file, 'utf8')).trips; return Array.isArray(t) ? t.filter(Number.isFinite) : []; }
      catch { return []; } // missing or damaged file = no earlier restarts
    },
    save(trips) {
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify({ trips }));
      fs.renameSync(tmp, file);
    },
  };
}

/** check the budget and, if allowed, write this restart into it FIRST (a failing save still uses up one restart) */
export function claimTrip(budget: Budget, now: number): { ok: boolean; why: string } {
  const trips = budget.load(), a = allowTrip(trips, now);
  if (!a.ok) return a;
  budget.save([...trips.filter(t => now - t < BUDGET_WINDOW_MS), now]);
  return a;
}

/** claimTrip that never throws: a budget file that cannot be read or written (read-only /data) = do NOT restart */
export function safeClaim(budget: Budget, now: number): { ok: boolean; why: string } {
  try { return claimTrip(budget, now); }
  catch (e) { return { ok: false, why: `the restart budget file cannot be written (${(e as Error).message})` }; }
}

// ---------- lag rule (main thread) ----------
export interface WatchdogOpts {
  /** a report counts as bad when latePct >= this (default 80) */
  pct?: number;
  /** this many bad reports in a row trip the watchdog (default 3: with 1-minute reports = 3 minutes) */
  windows?: number;
  /** reports in the first graceMs after boot are ignored (default 10 min) */
  graceMs?: number;
  bootAt?: number;
  budget: Budget;
  /** writes every save and closes the database; must THROW if it could not save (then the process keeps running) */
  save: () => void;
  /** ends the process (process.exit in the server) */
  exit: (code: number) => void;
  log: { warn: (...a: unknown[]) => void; error: (...a: unknown[]) => void };
}

export class Watchdog {
  readonly pct: number;
  readonly windows: number;
  readonly graceMs: number;
  readonly bootAt: number;
  /** bad reports in a row */
  bad = 0;
  tripped = false;

  constructor(private o: WatchdogOpts) {
    this.pct = o.pct ?? 80;
    this.windows = Math.max(1, Math.floor(o.windows ?? 3));
    this.graceMs = o.graceMs ?? GRACE_MS;
    this.bootAt = o.bootAt ?? Date.now();
  }

  /** one report from the tick loop (the same numbers as `lag` on /health) */
  report(lag: Lag) {
    if (this.tripped || Date.now() - this.bootAt < this.graceMs) return; // starting up: loading and warming up may lag
    if (lag.latePct >= this.pct) {
      this.bad++;
      this.o.log.warn(`[watchdog] ${lag.latePct}% of ticks late (${this.bad} of ${this.windows} bad reports in a row before a restart)`);
      if (this.bad >= this.windows) this.trip(`${lag.latePct}% of ticks late in ${this.bad} reports in a row (${lag.tickMs} ms per tick)`);
    } else this.bad = 0;
  }

  /** budget → save → exit. Returns false (and keeps running) when over budget or when saving failed: never exits unsaved. */
  trip(why: string): boolean {
    if (this.tripped) return false;
    this.bad = 0;
    const claim = safeClaim(this.o.budget, Date.now());
    if (!claim.ok) {
      this.o.log.error(`[watchdog] !!! THE GAME LOOP IS STUCK (${why}) but NOT restarting: ${claim.why}. The GitHub Watchdog or a human must restart it (Actions → Fly ops → restart).`);
      return false;
    }
    this.tripped = true;
    this.o.log.error(`[watchdog] the game loop is stuck: ${why}. Saving and restarting the server.`);
    try { this.o.save(); }
    catch (e) {
      this.o.log.error('[watchdog] !!! SAVING FAILED (database locked?), NOT restarting; the next bad streak tries again', e);
      this.tripped = false;
      return false;
    }
    this.o.exit(WATCHDOG_EXIT);
    return true;
  }
}

// ---------- stall rule (runs inside the worker; pure, so tests can drive it with fake timers) ----------
export interface StallCfg {
  stallMs: number; hardMs: number; graceMs: number; bootAt: number;
  /** false when node runs as PID 1: the kernel ignores SIGKILL sent to PID 1 by itself, so the kill is never armed */
  canKill?: boolean;
}
export interface StallDeps {
  /** time (ms) of the tick loop's last beat */
  lastBeat(): number;
  /** ask the main thread to save and exit */
  ask(quietMs: number): void;
  /** budget check + record for the hard kill */
  claim(now: number): { ok: boolean; why: string };
  kill(): void;
  say(msg: string): void;
}

export class StallWatch {
  /** when we asked the main thread (0 = not asked) */
  askedAt = 0;
  /** no new question before this time (after a "no" or a refused budget) */
  quietUntil = 0;
  constructor(private c: StallCfg, private d: StallDeps) {}

  check(now = Date.now()) {
    if (now - this.c.bootAt < this.c.graceMs || now < this.quietUntil) return;
    const quiet = now - Math.max(this.d.lastBeat(), this.c.bootAt + this.c.graceMs); // counted from the end of the grace
    if (quiet <= this.c.stallMs) { this.askedAt = 0; return; }
    if (!this.askedAt) {
      this.askedAt = now;
      this.d.say(`[watchdog] no game tick for ${Math.round(quiet / 1000)} s: asking the server to save and restart`);
      this.d.ask(quiet);
      return;
    }
    if (now - this.askedAt < this.c.hardMs) return;
    // the main thread did not answer: it is hung, nothing can save any more
    this.askedAt = 0;
    if (this.c.canKill === false) {
      this.d.say(`[watchdog] !!! THE SERVER IS HUNG (no tick for ${Math.round(quiet / 1000)} s) and cannot kill itself (PID 1). The GitHub Watchdog or a human must restart it.`);
      this.quietUntil = now + this.c.stallMs;
      return;
    }
    const claim = this.d.claim(now);
    if (!claim.ok) {
      this.d.say(`[watchdog] !!! THE SERVER IS HUNG (no tick for ${Math.round(quiet / 1000)} s) but NOT restarting: ${claim.why}. The GitHub Watchdog or a human must restart it.`);
      this.quietUntil = now + this.c.stallMs;
      return;
    }
    this.d.say(`[watchdog] the server is hung (no tick for ${Math.round(quiet / 1000)} s, no answer for ${Math.round(this.c.hardMs / 1000)} s): killing it, Fly restarts it (progress since the last save may be lost)`);
    this.d.kill();
  }

  /** the main thread answered "not now" (over budget or saving failed) */
  declined(now = Date.now()) { this.askedAt = 0; this.quietUntil = now + this.c.stallMs; }
}

export interface WorkerData { sab: SharedArrayBuffer; baseSec: number; stallMs: number; hardMs: number; graceMs: number; bootAt: number; dataDir: string; canKill: boolean }

/** main thread: start the stall worker. `beat()` goes into the tick loop (one Atomics.store, no message). */
export function startStallWorker(url: URL, cfg: Omit<WorkerData, 'sab' | 'baseSec' | 'canKill'>, onStall: (quietMs: number) => boolean, log: WatchdogOpts['log']) {
  const sab = new SharedArrayBuffer(4), hb = new Int32Array(sab), baseSec = Math.floor(Date.now() / 1000);
  const beat = () => { Atomics.store(hb, 0, Math.floor(Date.now() / 1000) - baseSec); };
  beat();
  // node as PID 1 ignores SIGKILL from itself: then the hung-main-thread path cannot work, say so loudly and never arm it
  const canKill = process.pid !== 1;
  if (!canKill) log.error('[watchdog] !!! node runs as PID 1: the stall kill (SIGKILL) cannot work. A blocked main thread is NOT caught in-process; lag rule (and asking a live main thread) only. Run node under an init (Fly does, see Dockerfile).');
  const data: WorkerData = { sab, baseSec, ...cfg, canKill };
  const w = new Worker(url, { workerData: data });
  w.unref();
  w.on('message', (m: { t: string; quietMs: number }) => { if (m?.t === 'stall' && !onStall(m.quietMs)) w.postMessage({ t: 'declined' }); });
  w.on('error', e => log.error('[watchdog] the stall worker failed (the lag rule still works)', e));
  return { beat, worker: w };
}

/** reads LEO_WATCHDOG* from the environment; null when the watchdog is off */
export function watchdogEnv(env: NodeJS.ProcessEnv) {
  if (env.LEO_WATCHDOG !== '1') return null;
  const num = (v: string | undefined, d: number) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    pct: num(env.LEO_WATCHDOG_PCT, 80),
    windows: num(env.LEO_WATCHDOG_WINDOWS, 3),
    graceMs: num(env.LEO_WATCHDOG_GRACE, GRACE_MS / 1000) * 1000,
    stallMs: num(env.LEO_WATCHDOG_STALL, 240) * 1000,
    hardMs: num(env.LEO_WATCHDOG_HARD, 60) * 1000,
  };
}

/** path of today's log file (the worker appends to it directly: the main thread's logger may be stuck) */
export const logFile = (dataDir: string) => path.join(dataDir, 'logs', `leo-${new Date().toISOString().slice(0, 10)}.log`);
