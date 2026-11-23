# safety-gate re-gate — `docs/specs/vertical-slice.md` v1.1 (2026-11-23)

Copied by the main session from the safety-gate agent's verdict.

## Verdict: PASS WITH FIXES (spec side)
All 16 issues of the veto are in the spec; 1 and 2 correct; 3, 4, 6 accepted. Fixes below are text-only, applied by the producer; no new gate round — checked in the VS-00a/VS-00b code reviews.
`forget` not purging backups (expire at 30 days): **accepted** if (a) backups really capped at 30 days (R2), (b) restore cannot revive a forgotten player (R4), (c) grown-ups page says so, (d) off-server copies follow the same rule.
`inst_open` bucketed: acceptable with exact buckets (R6). `@axe-core/playwright` (MPL-2.0): no concern if devDependencies only, never imported from `client/`, `server/`, `shared/`; license note in VS-18 PR.

## Remaining spec fixes
| # | Section | Exact change | Sev |
|---|---|---|---|
| R1 | §8 retention | Rows: "`attempts` (task + answer): kept with the profile for the Library and progress view; deleted by `forget`." "Feedback: `metrics` rows of kind `feedback` get `info` (the text) set to NULL after 30 days; the face value follows the 90-day rule." §10 Later: "Q-S4 inactive profiles (e.g. deleted after 12 months without login): Artur." | MED |
| R2 | §8 + VS-00b | "The 30-day prune covers **every** file in `LEO_DATA/backups/` by age (mtime), plus `*.migrated` and any leftover `restore.db` in `LEO_DATA`. [VT] fixture with `before-restore-*`, `*.migrated` and old `leo-*` files." (Today `store.ts:202` regex skips `before-restore-*` + `-wal`/`-shm` (`server.ts:73–76`) and `*.migrated` (`store.ts:143`).) | MED |
| R3 | §8 + VS-00b | "`forget` also removes the player's buildings and clan membership (if they lead, leadership passes on or the clan is disbanded), clears `parent` links that point to them and ends their sessions. [VT] after `forget`, a search of the live DB for the callsign key finds nothing." | MED |
| R4 | §8 | "`forget` writes a tombstone: SHA-256 of the lower-case key plus the date, kept 30 days. After any restore, the server re-applies the tombstones at start. Grown-ups page: 'Deleted from the game at once; old safety copies are gone within 30 days.' Copies outside the server (the Mac `data/` archive, a downloaded `restore.db`) follow the same 30 days or are deleted after the Fly migration." | MED |
| R5 | VS-00b | "`forget` (and later `stats --anon`) logs only the command name and row counts. [VT] the captured log contains no callsign." (`server/admin.ts:55` logs every admin line.) | MED |
| R6 | §8 `inst_open` | "`v` = bucket index from a fixed constant: 0 = <60 s, 1 = 60–119, 2 = 120–299, 3 = 300–599, 4 = ≥600 s. Counted from this session's login, `info` null, written once per player, never shown in any player or parent view." | LOW |
| R7 | U9 / VS-13 | "`parseNeuroBus`: `little: m.little === true`. [VT] a non-boolean `little` → false." Recommended: if the Neuro Lab opens with no linked game tab (no pong within 3 s), no text box until a grown-up opens the fold. | LOW |
| R8 | Risk 13 / §12 | "Chat off is not enough to open to strangers. Callsigns, clan names and tags, clan invites, trades and gifts between unlinked players are contact channels. They are acceptable only while the server is closed to strangers (password or persisted `newplayers off`). Opening registration to the public (beta) needs its own safety-gate review of these channels (BACKLOG E9, extended)." | MED |
| R9 | U5 / VS-00a | "No free-text box returns for `/give`. Gifts later = a button with a picker of linked players." | LOW |
| R10 | U18 | RU: "🤖 Компьютерный помощник (ИИ Claude) читает твои слова, только чтобы выбрать карточку. Не пиши имена." | LOW |
| R11 | Spec header | "VS-00a/b start from 30.11 (after the Saturday build). Nothing merges Fri 20:00 – Sat 20:00." | LOW |
| R12 | VS-19 | Add: "Fly.io hosts the server (Frankfurt). Play metrics include which lab was opened and whether a goal came from a card, the parser or the helper (never the words typed)." | LOW |

PLAYTEST_SATURDAY gaps P1–P5 — applied by the main session 2026-11-23.

## Veto status
- **Spec side: LIFTED** once R1–R5 and R8 are applied (R6, R7, R9–R12 may land during builds).
- **Veto as a whole NOT lifted until Artur answers Q-S1.** If A: the `fly.toml` change (remove `LEO_OPEN`) must merge before Fri 27.11 20:00 — realistic deadline Friday ~12:00 (CI + auto-deploy waits for 0 players); Artur sets `LEO_PASSWORD`.
- **Standing conditions after the lift:**
  1. No public build (no `LEO_OPEN` with newplayers on, URL family-only, no promotion) until VS-00a merged with code-reviewer + safety-gate PASS.
  2. No non-family child plays until VS-00b, VS-19 (published by Artur) and the "Don't use your real name" hint are live.
  3. Claude key stays off on Fly until U18 ships (Q-S2 A; under B disclosure said aloud).
  4. Opening registration to strangers (beta) needs a separate safety-gate review (R8).
