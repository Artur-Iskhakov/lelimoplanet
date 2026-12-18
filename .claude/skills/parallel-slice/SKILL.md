---
name: parallel-slice
description: Use when more than one builder works on a feature at the same time: contract first, ownership map, single writer on hot files, manual merge train.
---

# parallel-slice

Worktrees stop file clashes, not meaning clashes (two green branches, red `main`). The contract and the ownership map stop those. A one-lane PR skips steps 1–3.

1. **Contract first.** One agent (tech-lead, or the producer) writes the shared contract as its own first PR: `shared/protocol.ts`, `shared/schema.ts`, the feature's `shared/*.ts`, and the `GAME_VERSION` bump if the protocol changed. It merges before any builder starts.
2. **Ownership map.** The spec lists "Files owned per lane". Lists must not overlap. If the work does not split by files, do not parallelise it.
3. **Fan out.** One builder per lane, each in its own worktree (`.claude/worktrees/`). A worktree starts from the default branch: check that the contract commit is in it (`git log`), else `git merge --ff-only <contract>`. Setup: `ln -s ../../../node_modules node_modules`.
4. **Single writer on hot files.** Only the producer writes `CHANGELOG.md`, `shared/config.ts`, `docs/ops/*` and `science/claims.json`. A builder puts the changelog line, new claims (label + source) and decisions in the PR description.
5. **Local checks.** Builder: `npm run typecheck`, `npm run lint`, the lane's "Verification commands" only. Full suite and e2e run in CI. No new fixed sleeps in tests: deadline waits, `Client.flush()`, `Client.ticks()` (`tests/helpers.ts`).
6. **Review.** code-reviewer (Sonnet) on every PR; qa-skeptic runs the scripts; playtest-evaluator (Opus) once, on the integrated feature.
7. **Merge train (producer only, one PR at a time).** Merge fresh `main` into the branch → wait for green CI on that head → squash-merge → next PR. Order: contract, then small to large. Red `main` stops the train until it is green.

## Caps
- At most 3 code writers at once; a 4th only if its lane never touches `shared/`. Read-only agents: no cap. No agent teams.
- Two red CI runs in a row on one PR: the builder stops, tech-lead takes the PR.
- Sunday: one usage line in `docs/ops/QUOTAS.md`.
