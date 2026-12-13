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
   - Input: the tick loop's own lag report (the same `lag {latePct, tickMs}` as `/health`), once per minute (`World.onLag`).
   - Trip A: `latePct` ≥ 80 % in 3 reports in a row (= 3 minutes; 28.11 showed 90 %). One good report resets the count.
   - Trip B: no lag report for more than 4 minutes while the watchdog's own timer ran on time (tick loop stopped). If its own
     timer was late too, the whole process was paused, which is not counted.
   - On trip: write every save (`store.flush`, `worldSave.flush`, close the database), log `[watchdog] … Saved.`, then
     `process.exit(70)`. **Never exits without a successful save:** if saving throws, it logs, keeps running, and the count
     starts over.
   - Tunables for tests only: `LEO_WATCHDOG_PCT`, `LEO_WATCHDOG_WINDOWS`, `LEO_LAG_WINDOW` (report length in seconds).
2. **`fly.toml` `[[restart]] policy = "on-failure"`, `retries = 10`.** Not `always`: a clean exit 0 after SIGINT (deploy,
   `flyctl machine stop`) must stay a stop.
3. **GitHub Watchdog stays as the second line** for what the process cannot see from inside (a fully frozen event loop, a
   proxy that stopped routing, a stopped machine). Its docs now say it runs every few hours; use Run workflow by hand.

## Consequences
- A stuck server restarts itself within ~3–4 minutes instead of hours; players are kicked once (they were already lagging
  out), progress is saved first.
- A fully blocked event loop (an endless synchronous loop) is not caught in-process: no timer can run, and saving would be
  impossible anyway. Fly's check then removes it from routing and the GitHub Watchdog restarts it (hours).
- A persistent cause (e.g. a leak that comes back from the save) gives a restart every few minutes, up to 10 Fly retries;
  `[watchdog]` lines in `fly logs` show it. Fix the cause, the restart only buys time.
- Unverified against the live Fly docs: the exact `[[restart]]` keys (`policy`, `retries`) and that checks never restart.
  First deploy: look at `flyctl deploy` output for an unknown-key warning and `fly machine status` for the restart policy.
- J6 performance budget: one 60 s timer and one callback per minute on the server; no client change.
- Data: no new data, logs numbers only.
