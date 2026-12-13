// In-process watchdog (ADR 002): on Fly a hung server is only marked unhealthy, nobody restarts it (incident 28.11:
// the proxy stopped routing for over a day). So the server watches its own tick loop and, when it is clearly stuck,
// SAVES EVERYTHING and exits with a non-zero code; Fly's restart policy (`[[restart]] on-failure` in fly.toml) starts it again.
// Off unless LEO_WATCHDOG=1 (set in fly.toml): on a Mac nothing would bring the game back, and a sleeping Mac lags.

export interface Lag { latePct: number; tickMs: number }

export interface WatchdogOpts {
  /** a report counts as bad when latePct >= this (default 80) */
  pct?: number;
  /** this many bad reports in a row trip the watchdog (default 3: with 1-minute reports = 3 minutes) */
  windows?: number;
  /** how often the tick loop reports (ms, default 60 000); also the period of the stall check */
  periodMs?: number;
  /** writes every save and closes the database; must THROW if it could not save (then the process keeps running) */
  save: () => void;
  /** ends the process (process.exit in the server) */
  exit: (code: number) => void;
  log: { warn: (...a: unknown[]) => void; error: (...a: unknown[]) => void };
}

/** exit code when the watchdog restarts the server (EX_SOFTWARE); any non-zero code makes Fly's on-failure policy restart */
export const WATCHDOG_EXIT = 70;

export class Watchdog {
  readonly pct: number;
  readonly windows: number;
  readonly periodMs: number;
  /** bad reports in a row */
  bad = 0;
  tripped = false;
  private lastReport = Date.now();
  private lastCheck = Date.now();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private o: WatchdogOpts) {
    this.pct = o.pct ?? 80;
    this.windows = Math.max(1, Math.floor(o.windows ?? 3));
    this.periodMs = o.periodMs ?? 60_000;
  }

  /** start the stall check: the tick loop must report at least every `windows + 1` periods */
  start() {
    this.lastReport = this.lastCheck = Date.now();
    this.timer = setInterval(() => this.check(), this.periodMs);
    this.timer.unref?.();
    return this;
  }

  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  /** one report from the tick loop (the same numbers as `lag` on /health) */
  report(lag: Lag) {
    this.lastReport = Date.now();
    if (this.tripped) return;
    if (lag.latePct >= this.pct) {
      this.bad++;
      this.o.log.warn(`[watchdog] ${lag.latePct}% of ticks late (${this.bad} of ${this.windows} bad reports in a row before a restart)`);
      if (this.bad >= this.windows) this.trip(`${lag.latePct}% of ticks late in ${this.bad} reports in a row (${lag.tickMs} ms per tick)`);
    } else this.bad = 0;
  }

  /** stall check (timer): no report for too long while this timer itself ran on time = the tick loop stopped */
  check() {
    const now = Date.now(), gap = now - this.lastCheck;
    this.lastCheck = now;
    // our own timer was very late too: the whole process was paused (a sleeping computer), not the tick loop. Start over.
    if (gap > 2 * this.periodMs) { this.lastReport = now; return; }
    if (now - this.lastReport > (this.windows + 1) * this.periodMs) this.trip(`no tick report for ${Math.round((now - this.lastReport) / 1000)} s`);
  }

  /** save, then exit. Never exits without a successful save: if saving fails, it logs and keeps running (tries again later). */
  trip(why: string) {
    if (this.tripped) return;
    this.tripped = true;
    this.o.log.error(`[watchdog] the game loop is stuck: ${why}. Saving and restarting the server.`);
    try { this.o.save(); }
    catch (e) {
      this.o.log.error('[watchdog] could not save, NOT restarting (the next bad reports try again)', e);
      this.tripped = false; this.bad = 0; this.lastReport = Date.now();
      return;
    }
    this.stop();
    this.o.exit(WATCHDOG_EXIT);
  }
}

/** reads LEO_WATCHDOG* from the environment; null when the watchdog is off */
export function watchdogFromEnv(env: NodeJS.ProcessEnv, periodMs: number, deps: Pick<WatchdogOpts, 'save' | 'exit' | 'log'>): Watchdog | null {
  if (env.LEO_WATCHDOG !== '1') return null;
  const num = (v: string | undefined, d: number) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
  return new Watchdog({ pct: num(env.LEO_WATCHDOG_PCT, 80), windows: num(env.LEO_WATCHDOG_WINDOWS, 3), periodMs, ...deps });
}
