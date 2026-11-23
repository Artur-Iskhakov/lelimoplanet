# Decisions log

| Date | Decision | By | Source |
|---|---|---|---|
| 2026-11-22 | Budget for tools 0; team = Artur only (+ kids playtest); focus 80% product / 20% promotion | Artur | chat |
| 2026-11-22 | AI studio roster and weekly cycle approved (`docs/GAMEDEV_STUDIO.md`, `.claude/agents/`, `.claude/skills/`) | Artur | chat |
| 2026-11-22 | Vertical slice is the only goal until the next gate: plaza + Molly Institute + Neuro Lab + Finn and Barbara in final quality | Artur | chat |
| 2026-11-22 | Neuro Lab Lite (portals, Show HN) only after the public beta | Artur | chat |
| 2026-11-22 | Art: style A + clean detail; morphology-specific sealed suits; 7 heroes; indoor crew clothes with bottoms; science realism principle | Artur | `docs/art/ART_DIRECTION.md` |
| 2026-11-22 | NeuroMechFly body moved to the backlog until the vertical slice is done (replaces the earlier order findFood → fly in world → NeuroMechFly) | Artur | chat |
| 2026-11-22 | Week plan 2026-11-23…29 approved | Artur | chat |
| 2026-11-22 | Kids' style vote done; outcome = style A + clean detail from B (already in ART_DIRECTION) | Artur | chat |
| 2026-11-22 | Development continues in Claude Code on the web on the GitHub repo (Mac folder is an archive, not a working copy) | Artur | chat |
| 2026-11-22 | Saturday 28.11 build = game code of c915fde (v2.9, GAME_VERSION 32) as deployed on Fly; no game code changes this week; no builder sessions | producer (reversible) | `docs/ops/WEEK.md`, Deploy run 45081241707 |
| 2026-11-22 | Merge freeze to `main` Fri 27.11 20:00 – Sat 28.11 20:00 Warsaw (docs PRs also redeploy and restart the server) | producer (reversible) | PROGRESS week 23–29 |
| 2026-11-22 | Goal 1: sheets already generated; remaining work = art-director verdicts + per-file PROVENANCE; regenerate only FIX/REJECT, one round, ≤15 images | producer (reversible) | PROGRESS week 23–29 |
| 2026-11-22 | Goal 4 scope: must = every science statement on the Neuro Lab page (EN, with RU parity); stretch = "How a Fly Learns" (`shared/learning/neuro.ts`); other labs later | producer (reversible) | PROGRESS week 23–29 |
| 2026-11-22 | `science/claims.json` entries add `where` (list of `file#key` showing the text on screen) and `needs_human_review` (bool) to the science-card fields | producer (reversible) | `.claude/skills/science-card` |
| 2026-11-22 | Wrong on-screen science texts found this week are fixed in code from 30.11 (build frozen); anything misleading enough to harm goes to Artur at once | producer (reversible) | PROGRESS week 23–29 |
| 2026-11-22 | Gate verdicts (gate agents have no Write tool) are copied by the main session into `docs/ops/GATES.md`; risk register lives in PROGRESS.md per week | producer (reversible) | — |
| 2026-11-22 | STYLE_LOCK covers only the slice (Finn, Barbara, Molly, plaza, Institute, Neuro Lab); other heroes and biomes listed as references, not locked | producer (reversible) | `docs/ops/WEEK.md` goal 2 |
| 2026-11-22 | Saturday playtest 28.11 runs on Fly (lelimoplanet.fly.dev), option A of Q1; saves migrated to Fly before Friday; checklist rewritten for Fly; Mac launcher = fallback only | Artur | chat |
| 2026-11-22 | Slice: Finn and Barbara render on all presets incl. Low (LOD1 on Low); capsule astronaut only for the "Astronaut" species | game-designer / producer (reversible) | `docs/specs/vertical-slice.md` §11 |
| 2026-11-22 | Slice: Neuro Lab gets a little-scientist path (no text input, no fail state); full lab unchanged | game-designer / producer (reversible) | `docs/specs/vertical-slice.md` §11 |
| 2026-11-22 | Slice golden scenes: plaza noon/sunset/night, Institute exterior + interior, Neuro Lab, Finn and Barbara turntables | game-designer / producer (reversible) | `docs/specs/vertical-slice.md` §11 |
| 2026-11-22 | Hero budget proposal until STYLE_LOCK: LOD0 ≤ 10k tris, ≤ 3 materials, 1024 atlas, ≤ 3 draw calls | game-designer / producer (reversible) | `docs/specs/vertical-slice.md` §11 |
| 2026-11-22 | Slice telemetry kinds as in `docs/specs/vertical-slice.md` §8 (protocol change → GAME_VERSION bump when built) | game-designer / producer (reversible) | `docs/specs/vertical-slice.md` §11 |
| 2026-11-22 | Slice p95 frame time accepted from a real-MacBook HUD reading, not CI (SwiftShader can't measure it) | game-designer / producer (reversible) | `docs/specs/vertical-slice.md` §11 |
| 2026-11-22 | J0 ideas (My project, Exhibition, Elo, ⭐ A/B) filed as BACKLOG E7, frozen | game-designer / producer (reversible) | `docs/specs/vertical-slice.md` §11 |
| 2026-11-22 | Slice Institute scope = (b): 3D interior view on entry (lab, fly exhibit, 3D Molly at microscope), no player avatar inside, 8-lab hub on top; walkable interior later | Artur | chat; spec §10 |
| 2026-11-22 | Hero fallback = (a): 2 tech-artist sessions per hero; without art-director ACCEPT the improved CC0 Quaternius base (sealed covers, proportions, atlas) is the slice final | Artur | chat; spec §10 |
| 2026-11-22 | Hero budget final for the slice: LOD0 ≤ 10k / LOD1 ≤ 4k tris, ≤ 3 materials (body atlas / visor glass / emissive emotion decal), one 1024 atlas + 512 emotion atlas, ≤ 3 draw calls, ≤ 6 extra bones, ≤ 8 face morphs; also valid for the Quaternius fallback | art-director / producer (reversible) | `docs/art/STYLE_LOCK.md` §Budgets |
| 2026-11-22 | Art rule until science-gate rules on it: no green plants in open air on the plaza (no O₂); greenery only in the greenhouse or sealed planters | art-director / producer (reversible) | `STYLE_LOCK.md` §Plaza |
| 2026-11-22 | Gemini cap this week 15 images is full (11 + 4). If a re-roll is needed, slots free in order: turn-fernando-v2 → lineup-v4 → plaza-sunset-v2 (moved to next week); kid items don't run until Artur picks kid faces | art-director / producer (reversible) | `art/queue.yaml` |
| 2026-11-22 | Slice input contract: mouse/trackpad click and single key presses only (no hold, no chord, no timing); touch stays BACKLOG I7 unless Saturday shows the little one cannot move on the MacBook (then a strategic question for Artur) | producer (reversible, ux5-gate #10) | `docs/specs/reviews/2026-11-22-ux5-gate-vertical-slice.md` |
| 2026-11-23 | Slice little path: NOW! window untimed or ≥ 8 s; Calm lights on by default in the little path | producer (reversible) | `docs/specs/vertical-slice.md` v1.1 §11; safety-gate / ux5-gate reviews |
| 2026-11-23 | Data retention (spec requirement, built in VS-00b): metrics 90 days, feedback text 30 days, backups 30 days; host command `forget <name>` (backups expire by the 30-day limit) | producer (reversible) | `docs/specs/vertical-slice.md` v1.1 §11; safety-gate / ux5-gate reviews |
| 2026-11-23 | Saturday slice criteria are "observed and recorded" (VS-* ids, spec §5.6), not pass/fail | producer (reversible) | `docs/specs/vertical-slice.md` v1.1 §11; safety-gate / ux5-gate reviews |
| 2026-11-23 | Spec numbering: v1.1 = gate fixes (23.11); post-Saturday freeze = v1.2 (WEEK task 3.4 now means v1.2) | producer (reversible) | `docs/specs/vertical-slice.md` v1.1 §11; safety-gate / ux5-gate reviews |
| 2026-11-23 | Every hero/kid concept records "text prompt + game art only; no photo or voice of a real person"; kid faces and Molly are never based on Lev's or any real child's photo or likeness; a recorded Molly voice = adult voice talent or CC0/TTS, never a child | producer (reversible) | `docs/specs/vertical-slice.md` v1.1 §11; safety-gate / ux5-gate reviews |
| 2026-11-23 | Slice feature order starts with safety baseline VS-00a (chat off, newplayers persisted, helper schema, AI line) → VS-00b (retention/forget) → VS-16 telemetry → VS-00c (flashes, sound) before visual work | producer (reversible) | `docs/specs/vertical-slice.md` v1.1 §11; safety-gate / ux5-gate reviews |
| 2026-11-23 | Art canon approved (overrides earlier FIX verdicts): Barbara (bee) round3/02_turn_barbara + 03_emotions_barbara; Fernando (flamingo) round3/02_turn_fernando + 03_emotions_fernando; kids round3/02_turn_boy_girl_v3_same-direction + 03_emotions_boy/girl; Molly face 03_molly_A-from-reference. Kids' faces are generated characters, never real photos | Artur | ART_DIRECTION §6 (PR #14) |
| 2026-11-23 | Emotion display = both channels as on round3/03_emotions_* sheets: primary the face through the clear visor, secondary a small glowing glyph on the visor rim (smile, !, ?, tear, flame); robot: glyph on its face screen. Set per hero: happy, laugh, surprised, thinking, sad, determined/angry | Artur | ART_DIRECTION §6 (PR #14) |
| 2026-11-23 | First task before features: stabilise flaky CI on main (tests/server/danger.test.ts, tests/e2e/neurolab.spec.ts) — tech-lead; then merge PR #14 when green | Artur | chat |
| 2026-11-23 | Saves on Fly and ANTHROPIC_API_KEY: Artur handles himself | Artur | chat |
