# ADR 001: Bounded in-memory world state, leak watch on /health, self-healing ops

- Status: accepted (tech-lead, reversible), 2026-11-28
- Context: incident 27–28.11.2026

## Context
The single Fly machine ran 4 days without a restart. From 27.11 `/health` stopped answering; on 28.11 the log showed
`[lag] the server ran 90% of its ticks late` every minute and Fly's proxy had "no known healthy instances". A manual
`flyctl apps restart` fixed it. On 27.11 a docs-only commit was deployed because `/health` was silent, and `flyctl deploy`
hung for 2.5 h, so the live check and the rollback never ran.

Root cause (reproduced in `tests/server/uptime.test.ts`): loot dropped on the ground was never removed. A powered turret
next to a monster spawn kills the monster on every respawn, also with nobody online; each kill scatters coins
(a Rocko: 15 coins + a crystal). With a turret 6 m from a grove the world grew by ~2 000 items an hour. Every tick loops
over all items (Zips and crews look for the nearest coin, `refill` counts them), so tick time grew linearly with uptime
(0.55 → 1.6 ms per tick in the first hour of the repro) until a tick no longer fitted in 50 ms on a shared CPU.

## Decision
1. Every world collection that can grow with time has a bound. Dropped loot (`World.dropItem`) is marked with `dropAt`;
   coins and crystals expire after `LOOT_TTL` = 900 s of game time, and at most `LOOT_MAX` = 600 dropped coins + crystals exist
   (oldest removed first). A knocked-out player's Bag, Diamonds and boss loot are never removed by the cap (a count-only
   warning is logged if they push the total over it). Per-connection maps are cleared on leave (`forgetBuildPlayer`), finished turret timers are pruned.
2. `/health` shows numbers only: `uptime`, `memMB`, `lag {latePct, tickMs}` and `counts` (players, items, loot, bots,
   npcs, bombs, mods, turretTimers, conns, sessions). No names, IPs, tokens. `/api/info` stays minimal. The `[lag]` warning
   prints the same counts.
3. Ops: Deploy never decides silently when `/health` is unreachable; `flyctl deploy` runs under `timeout 900`; a Watchdog
   workflow restarts the app after two failed checks (at most once per 6 h, never while a Deploy is past its wait step; no restart if the Actions API does not answer); the release gate
   requires a live `/health` with the right build.
   *Amended by ADR 002 (2026-12-13):* GitHub throttles the scheduled Watchdog to every few hours, and Fly's HTTP check only
   removes the machine from routing. The first line is now the server's own watchdog + Fly `[[restart]] on-failure`; the
   Watchdog workflow stays as the second line.

## Consequences
- Player-visible: coins and crystals on the ground vanish after 15 minutes (knock-out bags, diamonds and boss loot are never removed by the cap).
- CPU per tick is bounded by roughly 150 + 52 + 600 items plus protected loot, independent of uptime.
- New collections must come with a bound and, if they can grow, a number in `World.counts()`.
- J6 performance budget: no client change; server tick cost goes down.
