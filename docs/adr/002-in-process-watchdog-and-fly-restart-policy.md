# ADR 002: In-process watchdog + Fly restart policy (self-healing without GitHub)

- Status: accepted (tech-lead, reversible), 2026-12-13
- Context: incident 27–28.11.2026 (ADR 001); the GitHub Watchdog from ADR 001 §3 in practice

## Context
- The Watchdog workflow (ADR 001 §3) is scheduled `7,37 * * * *`, but GitHub throttles scheduled workflows: it ran only
  every 8–15 h. A hung server could stay down for half a day before the first check.
- Fly's `[[http_service.checks]]` on `/health` only marks the machine unhealthy; the proxy stops routing to it
  ("no known healthy instances", 28.11) and nothing restarts it. That is how the game was unreachable for over a day.
- What Fly Machines offers (from our knowledge of the Fly docs; fly.io and the superfly/docs repo were NOT reachable from the
  agent session, so this is not re-checked against the live docs on 2026-12-13):
  - service checks (`[[http_service.checks]]`, `[[services.http_checks]]`, `[[services.tcp_checks]]`): routing and deploy
    health only, no restart;
  - top-level `[checks]`: monitoring only (shown in `fly checks list`), no restart;
  - `[[machine_checks]]`: run a test machine before a deploy, not at run time;
  - `[[restart]] policy = "no" | "always" | "on-failure"` (+ `retries`): Fly restarts the machine when the main process exits
    (on-failure: with a non-zero code, also after an out-of-memory kill).
  So no Fly setting turns a failing health check into a restart. A restart needs the process to exit.

## Decision
1. **In-process watchdog** (`server/watchdog.ts`), on only with `LEO_WATCHDOG=1` (set in `fly.toml`; off on the Mac, where
   nothing would bring the game back and a sleeping Mac runs ticks late).
   - **Lag rule (main thread):** the tick loop's own lag report (the same `lag {latePct, tickMs}` as `/health`, once a minute,
     `World.onLag`). `latePct` ≥ 80 % in 3 reports in a row (= 3 minutes; 28.11 showed 90 %) trips it. One good report resets.
   - **Stall rule (worker thread, `server/watchdog-worker.ts`, built to `dist/watchdog-worker.mjs`):** the tick loop writes a
     heartbeat (seconds, one `Atomics.store` into a 4-byte `SharedArrayBuffer`, no message) after every batch (`World.onTick`).
     The worker checks every 10 s. No beat for > 4 min → it asks the main thread to save and exit. The main thread answers
     only if its event loop runs (tick loop broken, loop alive). No answer in 60 s = the main thread is blocked: the worker
     kills the process with `SIGKILL` (`process.exit()` in a worker ends only the worker). That kill skips the save (the main
     thread cannot run code); at most the last 2 s of progress since the periodic flush are lost.
     A timer on the main thread cannot detect this: a blocked loop blocks that timer too (review of PR #51).
     Node as PID 1 ignores a SIGKILL sent to itself: then the server logs this loudly at start and the worker never arms the
     kill (asking a live main thread still works). On Fly node is a child of Fly's init (`exec setpriv … node`). The SIGKILL
     path has not been exercised on Fly (no staging app); the GitHub Watchdog is the backstop.
   - A budget file that cannot be written (read-only `/data`) means no restart, only a loud log (`safeClaim`).
   - **Grace:** nothing in the first 10 min after boot (stall counted from the end of the grace).
   - **Restart budget** in `LEO_DATA/watchdog.json` (`{"trips":[ms…]}`, times only): no restart within 30 min of the last one,
     at most 3 in 6 h. The restart is written into the budget before saving. Over budget: no exit, a loud
     `[watchdog] !!! … NOT restarting` line (again on every bad streak); recovery is left to the GitHub Watchdog or a human.
     This keeps us far below Fly's 10 restart retries, so a recurring cause can never end in a stopped machine.
   - **On trip (main thread):** write every save (`Store.flush`, `WorldSave.flush`, which now return `false` instead of
     swallowing a locked-database error), close the database, log `Saved.`, `process.exit(70)`. **Never exits without a
     successful save:** if a flush fails, it logs `SAVING FAILED` and keeps running. `saveAll` is idempotent (no-op after close).
   - Tunables for tests only: `LEO_WATCHDOG_PCT`, `_WINDOWS`, `_GRACE`, `_STALL`, `_HARD` (seconds), `LEO_LAG_WINDOW`;
     `LEO_TEST_HANG=busy|ticks` simulates a hang in the end-to-end tests.
2. **`fly.toml` `[[restart]] policy = "on-failure"`, `retries = 10`.** Not `always`: a clean exit 0 after SIGINT (deploy,
   `flyctl machine stop`) must stay a stop.
3. **GitHub Watchdog stays as the second line** for what the process cannot fix itself (over budget, a proxy that stopped
   routing, a stopped machine). Its docs now say it runs every few hours; use Run workflow by hand.

## Consequences
- A stuck server restarts itself within ~3–4 minutes instead of hours; players are kicked once (they were already lagging
  out), progress is saved first.
- A fully blocked main thread is caught by the worker (~5 min), at the cost of up to 2 s of unsaved progress.
- A persistent cause (e.g. a leak that comes back from the save) gives at most 3 restarts in 6 h, then loud log lines and
  the GitHub Watchdog / a human. Fix the cause, the restart only buys time.
- Unverified against the live Fly docs: the exact `[[restart]]` keys (`policy`, `retries`), that checks never restart, and
  that a SIGKILL death counts as a failure for `on-failure` (it should: the process did not exit 0).
  First deploy: look at `flyctl deploy` output for an unknown-key warning and `fly machine status` for the restart policy.
- J6 performance budget: one `Atomics.store` per tick batch, one callback per minute, one worker thread (a few MB of RAM,
  one check every 10 s) on the server; no client change.
- Data: `watchdog.json` holds restart times only; logs numbers only. Nothing about players.
