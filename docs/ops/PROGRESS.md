# Progress

- 2026-11-22: Molly Institute + 8 labs, "How a Fly Learns", Neuro Lab stars synced to the Mac. Research J0–J7 and GD (team, tools, marketing, AI workflows) done. Concept art rounds 1–3 in `docs/art/concepts/`. Studio roles and skills created.

## Week 2026-11-23 … 2026-11-29 (kickoff by producer, 2026-11-22)

Plan: `docs/ops/WEEK.md` (approved by Artur 2026-11-22). Game build frozen: no changes in `client/`, `server/`, `shared/` this week. No builder sessions this week.

### Starting state (verified in the repo on 2026-11-22, main = 9b45b3e)
| Goal | Verified state | Missing |
|---|---|---|
| 1 Concept set | All 5 sheets exist in `docs/art/concepts/round3/`: `03_emotions_rae/boy/girl/robot.jpg`, `02_turn_boy_girl_v3_same-direction.jpg` (both side views face right; boy's side view mirrored by hand, file 472 KB vs ~2 MB for the others). `art/queue.yaml` marks them done. | No art-director verdict recorded anywhere. `PROVENANCE.md` round 3 has only a summary paragraph, no per-file table (file, chat, prompt, date, verdict). |
| 2 Style lock | `docs/art/STYLE_LOCK.md` does not exist. Inputs exist: `ART_DIRECTION.md`, `ART_critique.md` (rules 1–5), turnarounds Finn/Barbara (round3), emotions Finn/Barbara (round3), Molly turnaround (round 1 only, made before the "indoor crew clothes" rule), plaza (round2), Institute atrium (`round3/07_indoor_v2_with_bottoms.jpg`), Molly lab + fly exhibit (round3), in-game shots `docs/institute-shots/`, `docs/neurolab-shots/`. | The whole document; possible gaps (Molly in crew clothes, Institute exterior) to be confirmed by art-director. Hero faces need Artur's OK. |
| 3 Slice spec | `docs/specs/` holds only `.gitkeep`. Template in `.claude/skills/game-spec/SKILL.md`. Finn and Barbara exist in code (`shared/species.ts`, `astro_frog.glb`, `astro_bee.glb`). No golden screenshots (`tests/golden/` missing). | The whole spec. |
| 4 Claims registry | `science/claims.json` = `[]`. Neuro Lab on-screen science lives in `client/src/neuro/i18n.ts` (EN/RU UI, `FACTS`, `NARR`), `experiments.ts` (`NARRATION_EN`, `STATUS_EN`), `ui.tsx` (`CREDITS`), `goals.ts`, `achievements.ts`, `odors.ts`, `circuits.ts`. "How a Fly Learns" lesson in `shared/learning/neuro.ts`. | All entries; science-gate verdict. |
| 5 Saturday playtest | Live build on Fly = c915fde (v2.9, `GAME_VERSION` 32), Deploy run 45081241707 succeeded 2026-11-22 23:05 UTC; 9b45b3e is docs-only. `docs/PLAYTEST_SATURDAY.md` exists but describes the Mac/Tailscale launcher and the server Terminal; on Fly host commands go through `fly ssh console -a lelimoplanet -C "node admin.mjs stats 1"` (`docs/DEPLOY.md`). `docs/playtests/` empty. `docs/ops/GATES.md` did not exist (created as an empty log). | Checklist for the Fly flow; whether saves were migrated to Fly and whether `ANTHROPIC_API_KEY` is set there is not verifiable from here (Fly is blocked by the container proxy). |

### Tasks
Where: **C** = can run in the cloud container now; **M** = needs Artur's Mac (Chrome with the Workspace account); **A** = Artur himself.

| ID | Task | Owner | Inputs | Output | Acceptance | Depends | Day | Where | Status |
|---|---|---|---|---|---|---|---|---|---|
| 1.1 | Verdicts on round 3 sheets + per-file provenance | art-director | `ART_DIRECTION.md`, round3 images, PROVENANCE round 3 paragraph | `docs/art/concepts/PROVENANCE.md` (round 3 table with Verdict column) | Every round3 file has file / chat / prompt / date / verdict ACCEPT-FIX-REJECT with the rule cited | — | Sun–Mon | C | done 22.11: 2 ACCEPT (Rae, robot emotions), 3 FIX (boy/girl emotions, kids turn v3) |
| 1.2 | Regeneration items for FIX/REJECT only | art-director | 1.1 | `art/queue.yaml` P0 items | Each item: id, P0, product, prompt, approved refs only, acceptance checklist | 1.1 | Mon | C | done 22.11: 7 items / 11 images (P0 6, P1 3, P2 2); P0 blocked on Artur's canonical kid faces |
| 1.3 | Run regen batch (with 2.3, one window) | gemini-operator + Artur | 1.2 | `round3/` files, PROVENANCE, `QUOTAS.md` | ≤15 images; quota use logged | 1.2 | Tue | M | waiting |
| 1.4 | Re-review regenerated sheets | art-director | 1.3 | PROVENANCE verdicts | All 5 target sheets ACCEPT → goal 1 done | 1.3 | Wed | C | waiting |
| 2.1 | STYLE_LOCK.md draft for the slice | art-director | `ART_DIRECTION.md`, `ART_critique.md`, approved sheets, in-game shots | `docs/art/STYLE_LOCK.md` | Per element (Finn, Barbara, Molly, plaza, Institute, Neuro Lab): approved refs by path, rejected refs, binary checklist, palette, materials, light; gaps list | 1.1 (same reviewer knowledge) | Mon | C | ready after 1.1 |
| 2.2 | Gap items for the style lock | art-director | 2.1 gaps | `art/queue.yaml` P0/P1 | Only slice elements; refs = approved files | 2.1 | Mon | C | waiting |
| 2.3 | Run gap batch | gemini-operator + Artur | 2.2 | concepts + PROVENANCE + QUOTAS | ≤15 images | 2.2 | Tue | M | waiting |
| 2.4 | Accept gap images, finalize STYLE_LOCK | art-director | 2.3 | `STYLE_LOCK.md` | No open gaps, or gaps moved to next week explicitly | 2.3 | Wed | C | waiting |
| 2.5 | Approve hero faces (Finn, Barbara, Molly) | Artur | 2.4 | "Approved by Artur" line in STYLE_LOCK (written by main session from his answer) | Explicit OK | 2.4 | Thu | A (≤10 min) | waiting |
| 3.1 | Vertical slice spec v1 draft | game-designer | see brief | `docs/specs/vertical-slice.md` | game-spec template filled; every criterion testable (Playwright/vitest/perf/golden or playtest observation); out-of-scope list | — | Mon–Tue | C | done 22.11: draft v1, 17 features VS-01…VS-17; open Q to Artur: Institute scope, hero fallback |
| 3.2 | Learning/science review of the spec, link claim ids | learning-science-designer | 3.1, 4.1 | edits in `vertical-slice.md` | Science section references ids in `claims.json`; sign-off line | 3.1, 4.1 | Wed | C | waiting |
| 3.3 | Gate read of the spec | ux5-gate, safety-gate | 3.2 | verdicts → `docs/ops/GATES.md` (written by main session) | PASS or listed fixes | 3.2 | Thu | C | waiting |
| 3.4 | Freeze spec v1; v1.1 after Saturday | producer | 3.3, playtest results | spec + PROGRESS | Sign-offs present | 3.3, 5.5 | Fri / Sun | C | waiting |
| 4.1 | Inventory Neuro Lab on-screen claims, seed registry | learning-science-designer | see brief | `science/claims.json` | Every factual statement in the Neuro Lab page has an entry (id, label, source, `where`); RU parity checked | — | Sun–Tue | C | done 22.11: 55 entries (42 REAL, 8 MODEL, 4 GAME_RULE, 1 FICTION), 14 need human review; JSON valid; nature.com / PMC full texts not reachable (abstracts only) |
| 4.2 | Science red team on registry + on-screen texts | science-gate | 4.1 | verdict → `GATES.md` (main session writes) | PASS / FAIL per claim with evidence | 4.1 | Wed | C | waiting |
| 4.3 | Fix registry, re-gate; list text fixes for code | learning-science-designer → science-gate | 4.2 | `claims.json`; "Text fixes after Saturday" list below | science-gate PASS on the registry | 4.2 | Thu | C | waiting |
| 5.1 | Checklist for the Fly flow + observation sheet | playtest-researcher | `PLAYTEST_SATURDAY.md`, `DEPLOY.md`, Q1 answer | `docs/PLAYTEST_SATURDAY.md` | URL, how to get `stats 1` / `feedback` / `times` on Fly, the same items 1–23, success criteria unchanged, no child personal data | Q1 | Thu | C | done 22.11 (Fly flow, Friday prep list, Mac fallback; results template in `docs/playtests/`) |
| 5.2 | Release gate (no code change: confirm build) | qa-skeptic | main | `GATES.md` (via main session) | `npm run check` green on main; Fly ops `status` shows the deployed release; Neuro Lab e2e green if Chromium installs | — | Fri | C | waiting |
| 5.3 | Merge freeze to `main` Fri 27.11 20:00 – Sat 28.11 20:00 Warsaw | producer | — | — | No merges in the window | — | Fri | C | planned |
| 5.4 | Saturday playtest | Artur + kids | 5.1 | Artur sends `stats 1`, `feedback`, `times` + notes | Checklist run | 5.1, 5.2 | Sat | A (60–70 min) | waiting |
| 5.5 | Playtest synthesis | playtest-researcher | 5.4 | `docs/playtests/PLAYTEST_RESULTS_2026-11-28.md` | Evidence, metrics vs targets, fix/cut/keep, tasks | 5.4 | Sat eve–Sun | C | waiting |

Parallel limit: at most 2 agent sessions at a time (Claude usage is the budget). No builders this week.

### Text fixes after Saturday (from science-gate, applied in code from 2026-11-30)
Candidates from 4.1 (learning-science-designer), **not yet gated** — science-gate 4.2 confirms or rejects each:
1. `client/src/neuro/i18n.ts#NARR['viz.aplOff']` "thousands of Kenyon cells" → model shows ~830 of 5,177 with APL off (`APL_OFF_SPARSITY=0.16`); rewrite to "about 3 times more (~800 instead of ~260)". Most visible.
2. `i18n.ts#NARR['viz.place.odor']` "53 kinds of smell detectors" → "about 50" (53 = model input list).
3. `shared/neuro.ts#NEURO_LABEL.tmaze` "the fly learned (PI ≥ 0.5)" → "chose the trained smell (PI ≥ 0.5)" (6 trials, chance spread ≈0.41).
4. `i18n.ts#FACTS[6]` "the fastest wire" → "one of the thickest, fastest wires".
5. `client/src/neuro/ui.tsx#CREDITS[7]` add Teal to made-up smells.
6. `FACTS[2]` 50M synapses vs 15.1M connections: add one bridging sentence.
7. 138,639 vs 139,255 neurons: verify against FlyWire v783 data; optionally "138,639 in the model (FlyWire counts 139,255)".
8. `CREDITS[8]` "NeuroMechFly v2 … is the plan" conflicts with 22.11 backlog decision (product question).
9. `odors.ts#ODORS.banana` profile/innate +0.2 unsourced: justify or remove.
10. `shared/learning/neuro.ts#LESSON[1].realLife` "invented the T-maze" → "made the T-maze test that labs still use".
11. `main.ts` rasterGroups "Shadow (LC4)" also contains LPLC2.
12. PPL1 = 16 / MB counts from data file, not paper-checked.
RU parity: `viz.place.water` lost "thirsty"; `opto.why.pn` has no RU; `CREDITS[*].who` EN-only; `aplExplainOn`/`viz.aplOn` lost "about"; `NEURO_LABEL.reflex` RU "Giant Fiber" vs "гигантское волокно"; "муха" vs "мушка" inconsistency; `odor.vinegarTooStrong` EN "A new" → "Another".

### Artur's time this week (estimate)
Q1 answer + save migration if needed ~15 min; one Gemini window on the Mac (1.3 + 2.3) ~15 min, only if needed; face approval ~10 min; playtest 60–70 min. Total ~100–110 min, over the 90 min target because of the playtest. Lever: skip the Gemini window if 1.1 is all ACCEPT and move style-lock gaps to next week.

### Risk register (week)
| # | Risk | Prob. | Impact | Mitigation | Owner |
|---|---|---|---|---|---|
| R1 | Saturday setup mismatch: checklist describes the Mac launcher, game now on Fly; unknown if saves were migrated and if `ANTHROPIC_API_KEY` is set (item 22) | High | High (kids lose progress, item 22 not testable) | Q1 answered A (Fly, 22.11); open: saves migrated? `ANTHROPIC_API_KEY` on Fly? Task 5.1 rewrites the checklist; fallback = Mac launcher | producer |
| R2 | Science errors found while the build is frozen stay visible on Saturday | Med | Med | Registry records them; code fixes from 30.11; anything misleading enough to harm escalated to Artur at once | science-gate |
| R3 | Agents check agents (no human science reviewer) | High | Med | Keep MODEL labels, no accuracy claims; registry marks claims that need a human reviewer | learning-science-designer |
| R4 | Gemini needs Artur's Mac and quota (~50 images/window observed) | Med | Med | One window, cap 30 images, P0 only; gaps can slip to next week | producer |
| R5 | Scope creep: spec invites building now | Med | High | Spec only this week; builder work starts after spec v1.1 (after Saturday); everything outside the slice → `BACKLOG.md` | producer |
| R6 | Docs merges to `main` redeploy the server (restart) | Low | Low | Deploy waits for 0 players and skips Sat 09–20; merge freeze 5.3 | producer |
| R7 | Gate agents (science-gate, safety-gate, ux5-gate, qa-skeptic, code-reviewer) have no Write tool, verdicts can get lost | High | Med | Main session copies every verdict into `docs/ops/GATES.md` the same day | main session |
| R8 | Hand-mirrored side view (boy v3) flips asymmetric details | Med | Low | art-director checks; STYLE_LOCK notes it so tech-artist does not copy flipped details | art-director |
| R9 | Artur's time over 90 min | Med | Med | Batch all asks into one message; skip Gemini window if not needed | producer |
| R10 | Fly not reachable from the container (proxy 403) | Verified | Low | Check the live build through GitHub Actions (Fly ops `status`, Deploy logs) | qa-skeptic |
