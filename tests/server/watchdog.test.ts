// 🩺 In-process watchdog (ADR 002): a server whose tick loop is stuck saves everything and exits non-zero, so Fly's
// restart policy brings it back, within a restart budget. Unit tests use fake timers (deterministic); the last tests run
// the real server end to end (lag rule, a stopped tick loop, a main thread blocked by a busy loop).
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Budget, COOLDOWN_MS, GRACE_MS, StallWatch, WATCHDOG_EXIT, Watchdog, allowTrip, claimTrip, fileBudget, safeClaim, watchdogEnv } from '../../server/watchdog';
import { Client, startServer, type TestServer } from '../helpers';

const MIN = 60_000, HOUR = 60 * MIN;
const BAD = { latePct: 90, tickMs: 48 }, OK = { latePct: 5, tickMs: 3 };
const T0 = new Date('2026-12-13T12:00:00Z').getTime();

const memBudget = (trips: number[] = []): Budget & { trips: number[] } => {
  const b = { trips, load: () => [...b.trips], save: (t: number[]) => { b.trips = [...t]; } };
  return b;
};

function make(over: Partial<ConstructorParameters<typeof Watchdog>[0]> = {}) {
  const calls: string[] = [], errors: string[] = [];
  const budget = memBudget();
  const w = new Watchdog({
    budget, graceMs: 0,
    save: () => { calls.push('save'); },
    exit: code => { calls.push(`exit ${code}`); },
    log: { warn: () => {}, error: (...a: unknown[]) => { errors.push(String(a[0])); } },
    ...over,
  });
  return { w, calls, errors, budget };
}
const bad = (w: Watchdog, n: number) => { for (let i = 0; i < n; i++) { vi.advanceTimersByTime(MIN); w.report(BAD); } };

describe('watchdog lag rule (fake timers)', () => {
  beforeEach(() => { vi.useFakeTimers({ now: T0 }); });
  afterEach(() => { vi.useRealTimers(); });

  it('defaults: 80% late ticks, 3 reports in a row, 10 min grace after boot', () => {
    const { w } = make({ graceMs: undefined });
    expect([w.pct, w.windows, w.graceMs]).toEqual([80, 3, GRACE_MS]);
  });

  it('saves FIRST, then exits non-zero after 3 bad minutes in a row, and writes the restart into the budget', () => {
    const { w, calls, budget } = make();
    bad(w, 2);
    expect(calls).toEqual([]);
    bad(w, 1);
    expect(calls).toEqual(['save', `exit ${WATCHDOG_EXIT}`]);
    expect(WATCHDOG_EXIT).not.toBe(0); // Fly's on-failure policy only restarts on a non-zero exit
    expect(budget.trips).toEqual([Date.now()]);
    bad(w, 5);
    expect(calls).toHaveLength(2); // once only
  });

  it('ignores every report in the first 10 minutes after boot', () => {
    const { w, calls } = make({ graceMs: GRACE_MS, bootAt: Date.now() });
    bad(w, 9); // minutes 1..9: all ignored
    expect(calls).toEqual([]);
    expect(w.bad).toBe(0);
    bad(w, 3); // minutes 10..12
    expect(calls).toEqual(['save', `exit ${WATCHDOG_EXIT}`]);
  });

  it('80% exactly counts as bad; a good minute in between starts the count over', () => {
    const { w, calls } = make();
    w.report({ latePct: 80, tickMs: 40 }); w.report(BAD); w.report(OK);
    w.report(BAD); w.report(BAD);
    expect(calls).toEqual([]);
    expect(w.bad).toBe(2);
    w.report({ latePct: 79, tickMs: 30 });
    expect(w.bad).toBe(0);
  });

  it('never exits when the save fails (locked database); tries again on the next bad streak', () => {
    let fail = true;
    const { w, calls, errors } = make({ save: () => { calls.push('save'); if (fail) throw new Error('database is locked'); } });
    bad(w, 3);
    expect(calls).toEqual(['save']); // tried to save, did NOT exit
    expect(w.tripped).toBe(false);
    expect(errors.some(e => /SAVING FAILED/.test(e))).toBe(true);
    fail = false;
    vi.advanceTimersByTime(COOLDOWN_MS); // the failed try used up a restart: the next one waits 30 min
    bad(w, 3);
    expect(calls).toEqual(['save', 'save', `exit ${WATCHDOG_EXIT}`]);
  });

  it('restart budget: no restart within 30 min of the last one, only a loud log', () => {
    const { w, calls, errors, budget } = make();
    budget.trips = [Date.now() - 10 * MIN]; // restarted 10 min ago (the file survives the restart)
    bad(w, 3);
    expect(calls).toEqual([]);
    expect(errors.at(-1)).toMatch(/NOT restarting: the last watchdog restart was 13 min ago/);
    expect(w.tripped).toBe(false);
    vi.advanceTimersByTime(COOLDOWN_MS - 16 * MIN); // 30 min after the last restart are up
    bad(w, 3);
    expect(calls).toEqual(['save', `exit ${WATCHDOG_EXIT}`]);
  });

  it('restart budget: at most 3 restarts in 6 hours', () => {
    const { w, calls, errors, budget } = make();
    budget.trips = [Date.now() - 5 * HOUR, Date.now() - 3 * HOUR, Date.now() - 1 * HOUR];
    bad(w, 3);
    expect(calls).toEqual([]);
    expect(errors.at(-1)).toMatch(/already 3 watchdog restarts in the last 6 h/);
    bad(w, 3); // still stuck: logs again, never exits
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(HOUR); // the oldest one is now more than 6 h ago
    bad(w, 3);
    expect(calls).toEqual(['save', `exit ${WATCHDOG_EXIT}`]);
    expect(budget.trips).toHaveLength(3); // old entries are dropped
  });

  it('budget file cannot be written (read-only /data): no save, no exit, a loud line', () => {
    const { w, calls, errors } = make({ budget: { load: () => [], save: () => { throw new Error('EROFS: read-only file system'); } } });
    bad(w, 3);
    expect(calls).toEqual([]);
    expect(w.tripped).toBe(false);
    expect(errors.at(-1)).toMatch(/!!! THE GAME LOOP IS STUCK .*NOT restarting: the restart budget file cannot be written \(EROFS/);
  });

  it('allowTrip / claimTrip / fileBudget', () => {
    const now = T0;
    expect(allowTrip([], now).ok).toBe(true);
    expect(allowTrip([now - 29 * MIN], now).ok).toBe(false);
    expect(allowTrip([now - 31 * MIN], now).ok).toBe(true);
    expect(allowTrip([now - 7 * HOUR, now - 6.5 * HOUR, now - 6.1 * HOUR], now).ok).toBe(true);
    expect(allowTrip([now + 2 * HOUR], now).ok).toBe(true); // a damaged timestamp from the future is ignored
    const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'leo-wd-'));
    const f = path.join(dir, 'watchdog.json'), fb = fileBudget(f);
    expect(fb.load()).toEqual([]); // no file yet
    expect(claimTrip(fb, now).ok).toBe(true);
    expect(JSON.parse(fs.readFileSync(f, 'utf8'))).toEqual({ trips: [now] });
    expect(claimTrip(fb, now + MIN).ok).toBe(false); // persisted: the next process sees it
    fs.writeFileSync(f, 'not json');
    expect(fb.load()).toEqual([]);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('is off unless LEO_WATCHDOG=1; reads the numbers from the environment', () => {
    expect(watchdogEnv({})).toBeNull();
    expect(watchdogEnv({ LEO_WATCHDOG: '0' })).toBeNull();
    expect(watchdogEnv({ LEO_WATCHDOG: '1' })).toEqual({ pct: 80, windows: 3, graceMs: GRACE_MS, stallMs: 4 * MIN, hardMs: MIN });
    expect(watchdogEnv({ LEO_WATCHDOG: '1', LEO_WATCHDOG_PCT: '95', LEO_WATCHDOG_WINDOWS: '5', LEO_WATCHDOG_GRACE: '0', LEO_WATCHDOG_STALL: '2', LEO_WATCHDOG_HARD: '1' }))
      .toEqual({ pct: 95, windows: 5, graceMs: 0, stallMs: 2000, hardMs: 1000 });
    expect(watchdogEnv({ LEO_WATCHDOG: '1', LEO_WATCHDOG_PCT: 'lots', LEO_WATCHDOG_WINDOWS: '' })).toMatchObject({ pct: 80, windows: 3 });
  });
});

describe('saves report failure (a locked or closed database is never a silent "Saved.")', () => {
  it('Store.flush and WorldSave.flush return false instead of pretending, and keep the data dirty', async () => {
    const { Database, Store, WorldSave } = await import('../../server/store');
    const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'leo-wd-db-'));
    const db = await Database.open(dir), store = new Store(db), ws = new WorldSave(db);
    store.markDirty('ghost'); ws.markDirty();
    expect(store.flush()).toBe(true); expect(ws.flush()).toBe(true);
    db.db.close();
    store.markDirty('ghost'); ws.markDirty();
    expect(store.flush()).toBe(false); expect(ws.flush()).toBe(false);
    expect(store.flush()).toBe(false); // still dirty: tried again, still refused, no throw
    try { db.close(); } catch { /* the handle is already closed; close() still stops the 2 s save timers */ }
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('watchdog stall rule (worker logic, fake timers)', () => {
  beforeEach(() => { vi.useFakeTimers({ now: T0 }); });
  afterEach(() => { vi.useRealTimers(); });

  function stall(trips: number[] = [], canKill = true) {
    const ev: string[] = [], budget = memBudget(trips);
    let beat = Date.now();
    const s = new StallWatch({ stallMs: 4 * MIN, hardMs: MIN, graceMs: GRACE_MS, bootAt: Date.now(), canKill }, {
      lastBeat: () => beat, ask: () => ev.push('ask'), claim: now => claimTrip(budget, now), kill: () => ev.push('kill'), say: m => ev.push(m),
    });
    const tick = () => { beat = Date.now(); };
    // the worker checks every 10 s
    const run = (ms: number) => { for (let t = 0; t < ms; t += 10_000) { vi.advanceTimersByTime(10_000); s.check(); } };
    return { s, ev, tick, run, budget };
  }

  it('nothing during the 10 min grace, even with no tick at all', () => {
    const { ev, run } = stall();
    run(GRACE_MS - 10_000);
    expect(ev).toEqual([]);
  });

  it('a beating tick loop is never stuck', () => {
    const { ev, run, tick } = stall();
    for (let i = 0; i < 60; i++) { run(MIN); tick(); }
    expect(ev).toEqual([]);
  });

  it('no tick for > 4 min: asks the main thread; the main thread saves and exits (here: it declines, over budget)', () => {
    const { s, ev, run, tick } = stall();
    run(GRACE_MS); tick();
    run(4 * MIN);
    expect(ev.filter(e => e === 'ask')).toHaveLength(0);
    run(10_000);
    expect(ev).toContain('ask');
    s.declined(); // main thread is alive and said no (over budget / save failed): no kill, no new question for 4 min
    run(4 * MIN - 10_000);
    expect(ev.filter(e => e === 'ask')).toHaveLength(1);
    expect(ev).not.toContain('kill');
  });

  it('main thread hung (no answer in 60 s): the worker kills the process and writes the restart into the budget', () => {
    const { ev, run, tick, budget } = stall();
    run(GRACE_MS); tick();
    run(4 * MIN + 10_000);
    expect(ev).toContain('ask');
    run(50_000);
    expect(ev).not.toContain('kill');
    run(10_000);
    expect(ev.at(-1)).toBe('kill');
    expect(budget.trips).toEqual([Date.now()]);
  });

  it('main thread hung but over budget: no kill, a loud line, asks again later', () => {
    const { ev, run, tick } = stall([T0 + GRACE_MS - 5 * MIN]); // the last restart was 5 min before the hang began
    run(GRACE_MS); tick();
    run(5 * MIN + 10_000);
    expect(ev).not.toContain('kill');
    expect(ev.some(e => /HUNG .* NOT restarting: the last watchdog restart/.test(e))).toBe(true);
  });

  it('node as PID 1 (SIGKILL ignored): the kill is never armed, a loud line instead, the budget is untouched', () => {
    const { ev, run, tick, budget } = stall([], false);
    run(GRACE_MS); tick();
    run(4 * MIN + 10_000 + MIN);
    expect(ev).toContain('ask'); // a live main thread can still save and exit
    expect(ev).not.toContain('kill');
    expect(ev.some(e => /cannot kill itself \(PID 1\)/.test(e))).toBe(true);
    expect(budget.trips).toEqual([]);
  });

  it('budget file cannot be written (read-only /data): no kill, a loud line', () => {
    const ev: string[] = [];
    const ro: Budget = { load: () => [], save: () => { throw new Error('EROFS: read-only file system'); } };
    const s = new StallWatch({ stallMs: 4 * MIN, hardMs: MIN, graceMs: 0, bootAt: Date.now() }, {
      lastBeat: () => T0, ask: () => ev.push('ask'), claim: now => safeClaim(ro, now), kill: () => ev.push('kill'), say: m => ev.push(m),
    });
    for (let t = 0; t < 6 * MIN; t += 10_000) { vi.advanceTimersByTime(10_000); s.check(); }
    expect(ev).toContain('ask');
    expect(ev).not.toContain('kill');
    expect(ev.some(e => /NOT restarting: the restart budget file cannot be written \(EROFS/.test(e))).toBe(true);
  });

  it('ticks coming back before the hard limit cancel the question', () => {
    const { ev, run, tick } = stall();
    run(GRACE_MS); tick();
    run(4 * MIN + 10_000);
    tick(); run(2 * MIN);
    expect(ev).not.toContain('kill');
  });
});

describe('watchdog in the real server', () => {
  const servers: TestServer[] = [];
  afterEach(async () => { for (const s of servers.splice(0)) await s.stop(); });
  const exitOf = (s: TestServer) => new Promise<{ code: number | null; signal: string | null }>(res => s.proc.once('exit', (code, signal) => res({ code, signal })));
  const trips = (s: TestServer) => JSON.parse(fs.readFileSync(path.join(s.dir, 'watchdog.json'), 'utf8')).trips as number[];

  it('lag rule: writes the saves, exits with the watchdog code, and the progress is there after the restart', async () => {
    // 1-second lag reports, every report counts as bad (0%+), 8 in a row: the server restarts itself ~8 s after the start
    const srv = await startServer({ LEO_WATCHDOG: '1', LEO_WATCHDOG_GRACE: '0', LEO_LAG_WINDOW: '1', LEO_WATCHDOG_PCT: '0', LEO_WATCHDOG_WINDOWS: '8', LEO_NO_BOTS: '1' });
    servers.push(srv);
    const exited = exitOf(srv);
    const c = await Client.open(srv.port);
    expect((await c.join('Sleepy', '2468')).t).toBe('welcome');
    const before = c.you.vault as number;
    expect(await srv.admin('give Sleepy 777')).toMatch(/now has \d+ in the Vault/);
    expect((await exited).code).toBe(WATCHDOG_EXIT);
    const out = srv.out.join('');
    expect(out).toMatch(/\[watchdog\] the game loop is stuck/);
    expect(out.indexOf('Saved.')).toBeGreaterThan(out.indexOf('[watchdog] the game loop is stuck'));
    expect(trips(srv)).toHaveLength(1);
    c.close();

    // the budget survives the restart: a second trip within 30 min only logs
    await srv.restart({ LEO_WATCHDOG_WINDOWS: '2' });
    const d = await Client.open(srv.port);
    expect((await d.join('Sleepy', '2468')).t).toBe('welcome');
    expect(d.you.vault).toBe(before + 777);
    await new Promise(r => setTimeout(r, 4000));
    expect(srv.proc.exitCode).toBeNull(); // still running
    expect(srv.out.join('')).toMatch(/NOT restarting: the last watchdog restart was 0 min ago/);
    d.close();
  }, 60_000);

  it('stall rule, main thread alive: the tick loop stops beating → the worker asks, the server saves and exits 70', async () => {
    const srv = await startServer({ LEO_WATCHDOG: '1', LEO_WATCHDOG_GRACE: '0', LEO_WATCHDOG_STALL: '2', LEO_WATCHDOG_HARD: '5', LEO_TEST_HANG: 'ticks', LEO_TEST_HANG_AFTER: '1', LEO_NO_BOTS: '1' });
    servers.push(srv);
    const e = await exitOf(srv);
    expect(e.code).toBe(WATCHDOG_EXIT);
    const out = srv.out.join('');
    expect(out).toMatch(/no game tick for \d+ s: asking the server to save/);
    expect(out.indexOf('Saved.')).toBeGreaterThan(out.indexOf('[watchdog] the game loop is stuck: no game tick'));
  }, 30_000);

  it('stall rule, main thread blocked by an endless synchronous loop: no answer → the worker kills the process', async () => {
    const srv = await startServer({ LEO_WATCHDOG: '1', LEO_WATCHDOG_GRACE: '0', LEO_WATCHDOG_STALL: '2', LEO_WATCHDOG_HARD: '1', LEO_TEST_HANG: 'busy', LEO_TEST_HANG_AFTER: '1', LEO_NO_BOTS: '1' });
    servers.push(srv);
    const e = await exitOf(srv);
    expect(e.signal).toBe('SIGKILL');
    expect(srv.out.join('')).toMatch(/the server is hung .*killing it/);
    expect(trips(srv)).toHaveLength(1);
  }, 30_000);
});
