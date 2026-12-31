# ADR 004: CI runs the browser tests in 3 shards; `check` is a gate job

- Status: accepted (tech-lead, reversible), 2026-12-13
- Context: PR #48 — the single `check` job ran 35 min and was cancelled at its limit (raised from 20 min in #59).

## Context
One job did everything in a row: `npm ci`, audit, typecheck, lint, build (~2 s), vitest (~6.5 min, 389 tests) and then
Playwright with 1 worker (~27 min for 22 running tests + 17 skipped shot/perf/soak specs; 4 flaky retries cost minutes,
each retry waits for a 90–120 s timeout). The repo is private, so `ubuntu-latest` has 2 cores; the e2e specs render with
SwiftShader (software WebGL), which is CPU-bound — already flaky at 1 worker.

## Decision
- **Job graph** (`.github/workflows/ci.yml`), all in parallel:
  - `unit`: audit, typecheck (+ channel bot), lint, build, vitest. Limit 20 min.
  - `e2e (1/3)`, `e2e (2/3)`, `e2e (3/3)`: a matrix; each runs `npm ci`, build, `playwright install --with-deps chromium`,
    `playwright test --shard=i/3`. `fail-fast: false`. Limit 25 min. Failed runs upload `test-results/` (7 days).
  - `check`: `needs: [unit, e2e]`, `if: always()`, a single step that fails unless `needs.unit.result` and
    `needs.e2e.result` are both `success` (a matrix result is `success` only if every shard succeeded).
  - `image`: unchanged.
- **Why `if: always()` and not `!cancelled()`**: a skipped job reports as passing to branch protection. With `always()` the
  gate always runs and turns red on `failure`, `cancelled` or `skipped` upstream. The required checks stay `check` + `image`.
- **Sharding, not workers.** `--shard` puts every test in exactly one shard (Playwright cuts its ordered list of test
  groups into equal counts, skipped tests included), so no test is dropped and a new spec needs no CI change.
  Checked locally: the 3 shards list 13 + 13 + 13 tests, their union is exactly the 39 of the full list.
  Workers stay 1: 2 workers on 2 cores with software GL would make the timing-sensitive specs flakier.
- **`fullyParallel: true`** (playwright.config.ts) so a file can be split between shards test by test. Measured locally
  (22 running tests, 399 s): `littlepath.spec.ts` alone is 208 s (one test 138 s). Per file the shards were
  285 / 66 / 47 s; per test 255 / 96 / 47 s. With 1 worker nothing runs at the same time; every e2e test starts its
  own server (`tests/helpers.ts` `startServer`, free port, temp folder), and only `a11y.spec.ts` has a `beforeAll`
  (a single test).
- **No build artifact.** The build takes ~2 s; uploading/downloading `dist/` would take longer and would make the shards
  wait for `unit`. Each shard builds the same commit itself.
- Playwright reporter is `list` (was `dot` on CI): the log shows each test's duration, so an unbalanced shard is visible.
- Wall time ≈ max(`unit` ~7.5 min, slowest shard). CI ran the e2e ~3× slower than local (about 20 min clean + ~7 min of
  flaky retries for 399 local seconds), so the slowest shard is ~13 min + ~1 min setup: expected **~14 min** (~17 with
  a couple of flaky retries) instead of 35. Billed minutes rise slightly (2 more setups + a few seconds of gate).
- The slowest shard is bound by `littlepath.spec.ts` (Playwright cuts by count, not by time). The floor is its 138 s
  test; if the gate drifts past ~18 min, make that spec faster or move it, then add shards.

## Consequences
- If one shard grows past ~18 min, raise the shard count (`matrix.shard` and the `/3` in the job name and command) before raising limits.
- A new e2e test must not depend on another test having run first (tests can land in different shards).
- `deploy.yml` listens to the `CI` workflow's conclusion; the workflow name is unchanged and a red `check` fails the run.
- Also fixed: `Store` / `WorldSave` 2 s save timers outlived `Database.close()` and logged
  "database is not open" every 2 s for the rest of the vitest run. They are now registered on the `Database` and cleared by
  `close()`; the server's shutdown uses `database.close()`.

## Update 2026-12-14: 4 shards, 30 min
After VS-12, VS-07 and VS-17 added slow browser tests, shard 1/3 took about 21 of its 25 minutes, and a test that fails and retries twice (3 tries) ran it into the timeout (the job is cancelled before Playwright prints the error). Now 4 shards and a 30-minute job limit. Required checks are unchanged (`check` + `image`); the shard job names are only inputs of `check`.

## Addendum, 2026-12-31: `new-lands` job
- One more job in the same graph: `new-lands` ("new lands on (Tide Shore)"). It builds once with `LEO_NEW_LANDS=1` and runs the
  three Tide Shore vitest files and `tests/e2e/shore.spec.ts` (which skips itself in the normal shards, where the switch is off).
  `check` needs it like an e2e shard. Remove the job when `NEW_LANDS_DEFAULT` becomes `true` (the normal jobs cover it then).
