---
name: release-gate
description: Use on Friday before the Saturday build: run all gates and decide go/no-go.
---

# release-gate

Run `npm run check`, `npm run test:e2e`, golden screenshots, perf budget; collect science-gate, safety-gate, ux5-gate verdicts for touched features; update CHANGELOG and PLAYTEST_SATURDAY.md; record GO/NO-GO in `docs/ops/GATES.md`.

## Mandatory: the live game is up (added after the incident of 27–28.11.2026)
A green repo is not a working game: on 27.11 the gate said GO while the live server had been unreachable since the morning.
1. Run **Actions → Fly ops → `status`** through GitHub Actions (`gh workflow run fly-ops.yml -f op=status`, then `gh run watch`), and read the log: one machine `started`, health check `passing`.
2. Fetch `https://lelimoplanet.com/health` (from the Actions log, or `curl` where the network allows) and require **all** of:
   - `"ok": true`;
   - `"build"` = the commit that is meant to be live (a 7-character hash, never `dev`);
   - `lag.latePct` below 20 and `counts.loot` at most 600 (the leak watch; a number that keeps growing between two checks is a NO-GO).
3. **No answer is NOT a pass.** If `/health` is unreachable from the sandbox, the proxy or anywhere else, the verdict is NO-GO until the Fly ops run shows it answering. Never write "could not check, assume OK".
4. Note in `docs/ops/GATES.md`: the Fly ops run id, the `/health` JSON (build, uptime, lag, counts) and the time of the check.
5. Check that the last **Watchdog** runs (Actions → Watchdog) are green; a red one or a watchdog restart in the last 24 h needs a cause before GO.
