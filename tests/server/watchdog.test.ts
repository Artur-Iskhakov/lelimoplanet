// 🩺 In-process watchdog (ADR 002): a server whose tick loop is stuck saves everything and exits non-zero, so Fly's
// restart policy brings it back. Unit tests use fake timers (deterministic); one test runs the real server end to end.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WATCHDOG_EXIT, Watchdog, watchdogFromEnv } from '../../server/watchdog';
import { Client, startServer, type TestServer } from '../helpers';

const MIN = 60_000;
const BAD = { latePct: 90, tickMs: 48 }, OK = { latePct: 5, tickMs: 3 };

function make(over: Partial<ConstructorParameters<typeof Watchdog>[0]> = {}) {
  const calls: string[] = [];
  const w = new Watchdog({
    save: () => { calls.push('save'); },
    exit: code => { calls.push(`exit ${code}`); },
    log: { warn: () => {}, error: () => {} },
    ...over,
  });
  return { w, calls };
}

describe('watchdog (fake timers)', () => {
  beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-13T12:00:00Z') }); });
  afterEach(() => { vi.useRealTimers(); });

  it('defaults: 80% late ticks, 3 reports in a row, 1-minute period', () => {
    const { w } = make();
    expect([w.pct, w.windows, w.periodMs]).toEqual([80, 3, MIN]);
  });

  it('saves FIRST, then exits non-zero after 3 bad minutes in a row', () => {
    const { w, calls } = make();
    w.start();
    for (let i = 0; i < 2; i++) { vi.advanceTimersByTime(MIN); w.report(BAD); }
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(MIN); w.report(BAD);
    expect(calls).toEqual(['save', `exit ${WATCHDOG_EXIT}`]);
    expect(WATCHDOG_EXIT).not.toBe(0); // Fly's on-failure policy only restarts on a non-zero exit
    w.report(BAD); vi.advanceTimersByTime(10 * MIN);
    expect(calls).toHaveLength(2); // once only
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

  it('never exits when the save fails; tries again on the next bad streak', () => {
    let fail = true;
    const { w, calls } = make({ save: () => { calls.push('save'); if (fail) throw new Error('disk full'); } });
    for (let i = 0; i < 3; i++) w.report(BAD);
    expect(calls).toEqual(['save']); // tried to save, did NOT exit
    expect(w.tripped).toBe(false);
    fail = false;
    for (let i = 0; i < 2; i++) w.report(BAD);
    expect(calls).toEqual(['save']); // the count started over
    w.report(BAD);
    expect(calls).toEqual(['save', 'save', `exit ${WATCHDOG_EXIT}`]);
  });

  it('a tick loop that stops reporting is stuck too (stall check on its own timer)', () => {
    const { w, calls } = make();
    w.start();
    vi.advanceTimersByTime(MIN); w.report(OK);
    vi.advanceTimersByTime(4 * MIN); // 4 minutes = windows + 1 periods: not yet
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(MIN);
    expect(calls).toEqual(['save', `exit ${WATCHDOG_EXIT}`]);
  });

  it('a paused process (sleeping computer) is not a stuck tick loop', () => {
    const { w, calls } = make();
    w.start();
    vi.setSystemTime(Date.now() + 60 * MIN); // the whole process slept for an hour: our timer is late as well
    vi.advanceTimersByTime(MIN);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(3 * MIN); // reports still missing, but only 3 minutes since the wake-up
    expect(calls).toEqual([]);
  });

  it('stop() ends the stall check', () => {
    const { w, calls } = make();
    w.start(); w.stop();
    vi.advanceTimersByTime(30 * MIN);
    expect(calls).toEqual([]);
  });

  it('is off unless LEO_WATCHDOG=1; reads the threshold and the streak from the environment', () => {
    const deps = { save: () => {}, exit: () => {}, log: { warn: () => {}, error: () => {} } };
    expect(watchdogFromEnv({}, MIN, deps)).toBeNull();
    expect(watchdogFromEnv({ LEO_WATCHDOG: '0' }, MIN, deps)).toBeNull();
    const d = watchdogFromEnv({ LEO_WATCHDOG: '1' }, MIN, deps)!;
    expect([d.pct, d.windows, d.periodMs]).toEqual([80, 3, MIN]);
    const t = watchdogFromEnv({ LEO_WATCHDOG: '1', LEO_WATCHDOG_PCT: '95', LEO_WATCHDOG_WINDOWS: '5' }, 1000, deps)!;
    expect([t.pct, t.windows, t.periodMs]).toEqual([95, 5, 1000]);
    const junk = watchdogFromEnv({ LEO_WATCHDOG: '1', LEO_WATCHDOG_PCT: 'lots', LEO_WATCHDOG_WINDOWS: '' }, MIN, deps)!;
    expect([junk.pct, junk.windows]).toEqual([80, 3]);
  });
});

describe('watchdog in the real server', () => {
  let srv: TestServer;
  afterAll(async () => { await srv?.stop(); });

  it('writes the saves, exits with the watchdog code, and the progress is there after the restart', async () => {
    // 1-second lag reports, every report counts as bad (0%+), 8 in a row: the server restarts itself ~8 s after the start
    srv = await startServer({ LEO_WATCHDOG: '1', LEO_LAG_WINDOW: '1', LEO_WATCHDOG_PCT: '0', LEO_WATCHDOG_WINDOWS: '8', LEO_NO_BOTS: '1' });
    const exited = new Promise<number | null>(res => srv.proc.once('exit', code => res(code)));
    const c = await Client.open(srv.port);
    expect((await c.join('Sleepy', '2468')).t).toBe('welcome');
    const before = c.you.vault as number;
    expect(await srv.admin('give Sleepy 777')).toMatch(/now has \d+ in the Vault/);
    expect(await exited).toBe(WATCHDOG_EXIT);
    const out = srv.out.join('');
    expect(out).toMatch(/\[watchdog\] the game loop is stuck/);
    expect(out.indexOf('Saved.')).toBeGreaterThan(out.indexOf('[watchdog] the game loop is stuck'));
    c.close();

    await srv.restart({ LEO_WATCHDOG: '0' });
    const d = await Client.open(srv.port);
    const w = await d.join('Sleepy', '2468');
    expect(w.t).toBe('welcome');
    expect(d.you.vault).toBe(before + 777);
    d.close();
  }, 60_000);
});
