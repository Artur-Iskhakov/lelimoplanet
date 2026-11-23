# Vertical slice v1: plaza + Molly Institute + Neuro Lab + Finn and Barbara in final quality

Status: **draft v1** (game-designer, 2026-11-22, week task 3.1). Next: learning-science review and claim ids (task 3.2), ux5-gate and safety-gate read (3.3), freeze v1 and v1.1 after the Saturday playtest (3.4). Builder work starts only after v1.1 (week risk R5).
Sign-off: game-designer — draft · learning-science-designer — reviewed 2026-11-22 (3.2: claim ids in §4, science text fixes, "Why so?" card rules in §3; 7 new registry drafts wait for science-gate) · ux5-gate — _pending_ · safety-gate — _pending_.

Inputs honoured: `CLAUDE.md` (current goal), `GAME_DESIGN.md` (pillars unchanged, Lev's heroes Finn and Barbara, Molly Institute), `docs/NEURO_LAB_SPEC.md` + `docs/FLY_MODE.md` (Neuro Lab contract and kid flow), `docs/art/ART_DIRECTION.md`, `docs/art/ART_critique.md` (rules R1–R5), `docs/art/concepts/PROVENANCE.md` round 3 verdicts, `docs/research/J0_core_loop_motivation.md`, `docs/research/J6_visuals.md`, `.claude/skills/perf-budget`, `.claude/skills/golden-screenshot`.
Art reference for every visual item below: **`docs/art/STYLE_LOCK.md`** (draft v0.2, 2026-11-22, includes the science-gate ruling `science/reviews/2026-11-22-science-gate-style-lock.md`; finalised in week tasks 2.3–2.5). Where a STYLE_LOCK section is still DRAFT, its rules apply but may change.

---

## 1. Goal / player fantasy
**Goal.** One small piece of Leo Planet at the quality of the finished game, so we can judge look, feel, performance and learning before building more. The slice is the gate between concept and production (`docs/GAMEDEV_STUDIO.md` §1). No new mechanics, no new pillars: the slice polishes what already exists along one path.

**Player fantasy.** "I am Finn the Frog (or Barbara the Bee), a space scout. I land on a bright, clean colony plaza, I see a golden star over a real science institute, I walk in, and Professor Dr. Molly lets me teach a fly brain built from a **real brain map** something new. I watch the brain light up and the fly learn because of me." (Science wording: the wiring is real, the activity is a model; registry `neuro-flywire-real-brain`. The on-screen subtitle "a model of a real fruit-fly brain" waits for Artur, review R3.)

**Who.** A 5-year-old with no reading (pictures, voice, one key at a time), Lev (about 9), and an adult. All three can do the whole path **alone**; nothing needs a second player.

## 2. Loop (minutes)
One Saturday session through the slice, about 10–15 minutes, repeatable:

| Min | Where | What the player does | What makes it want the next step |
|---|---|---|---|
| 0–1 | Login | Taps a big picture of Finn or Barbara (voice says the name) | Their own hero appears and waves |
| 1–2 | Plaza | Walks toward the spinning golden star (beacon + objective marker already exist) | The Institute is the tallest, most unusual silhouette; it glows |
| 2–4 | Institute | Presses E (key picture + voice), sees Molly's lab and the 8 lab doors as pictures, picks 🧠 Neuroscience | The giant fly exhibit and Molly at her microscope (scope: Q1 = b, decided 2026-11-22) |
| 4–6 | Neuro Lab | **Spark** (no failure): wave a shadow, the fly jumps, the brain flashes | "Wow" moment: the brain model flashes across 138,639 neurons from a real map (chips REAL WIRING + MODEL) |
| 6–11 | Neuro Lab | Teach the fly: Blue smell + 🍬 dopamine, watch memory lines fade | The fly does something because of *you* (intrinsic integration, J0 §2) |
| 11–13 | Neuro Lab | T-maze test: the fly picks Blue; a learning curve grows | Visible result; "teach it the opposite" invites a repeat |
| 13–15 | Plaza | Back in the game tab; the existing ⭐ toast (no new rewards) | Next week: the fly remembers (saved fly already exists; a game rule: the save pauses forgetting, a real fly forgets a one-time lesson in about a day, `neuro-saved-fly-memory`) |

Reward rules are **unchanged**: no new currency, no streaks, no timers. The open J0 question about ⭐ for experiments (A/B) is not decided here.

## 3. UX for a 5-year-old (no reading)
Rule for every screen of the slice: **a non-reader can find the next step from pictures, motion and voice alone.**
- **Hero pick:** large portrait buttons (not emoji only), the name is spoken on tap. Selected hero waves on the login screen.
- **Plaza:** the golden star is visible on screen from every spawn point; the objective beam already points to the Institute (`shared/objective.ts`, `kind: 'lab'`). The E prompt shows a key picture **E** + an Institute icon, and is spoken once.
- **Institute:** first visit must not start with the text-heavy level picker (`LevelPick` in `client/src/ui/app.tsx` shows grades and formulas). Little astronauts (the existing `little` flag) and first-time visitors get Cadet by default with a picture "change later" chip; the picker stays one tap away for Lev and adults.
- **Lab cards:** each of the 8 labs is an icon + colour; 🔊 reads the name when the card is focused or hovered. Targets ≥ 44 px.
- **Neuro Lab "little scientist" path:** three big picture cards (🦅 shadow → jump, 🍬 sugar → eat, 🔵 teach Blue), voice narration on by default, **no typing** (the text goal box is hidden in this path), and **no fail state**: if the child misses the 🍬 NOW! window twice, Molly gives the dopamine and says so (the existing "Molly helps after 2 misses" behaviour, made the default here). No countdown numbers on screen. Each card first shows what happens (the fly jumps, eats, walks to Blue) and only then names it in one spoken sentence ("That was a reflex: no learning needed"); the child is never asked to read or answer before the fly does something. The 🔵 card shows the smell as a picture with a shape (not colour only) and Molly says once that Blue is a made-up smell (`neuro-made-up-smells`). After the T-maze, Molly says the result in words a 5-year-old can check on screen ("The fly went to Blue 5 times out of 6"), not "learned perfectly" (`neuro-tmaze-achievement-pi`).
- **"Why so?" card** (VS-15, `ART_DIRECTION.md` §4): always optional, opened only by tapping a ? chip on a science object; it never pops up by itself during an experiment and never blocks the next step (no quiz, no "read this first"). Layout for non-readers: one picture + one spoken sentence first; the label as icon + word (🔬 real / 🧮 model / ✨ made-up, the icons are a proposal for art-director); the source and the simplification sit under a "for grown-ups" fold. Closing the card goes back to exactly where the child was. One card per claim id, text from `science/claims.json`.
- **Emotions on heroes:** happy, laughing, surprised, thinking, sad, angry, readable without text. *How* they are shown is an **open art decision with Artur** (see §10).
- **Sound cues** for: E available, door open, dopamine given, memory written, T-maze choice. Existing `client/src/ui/speak.ts` voice; no child voices are generated.
- **Colour is never the only cue** (R2): every lab, hero and odour also has an icon or shape.

## 4. Science content + claims (ids in `science/claims.json`)
Ids filled by learning-science-designer (task 3.2, 2026-11-22). Labels are the registry labels. Ids marked **\*** have `needs_human_review: true`: they are drafts or have an open question, and their text does not ship until science-gate PASS (and, where noted, a human source check). The registry wording wins over this table; the "where" keys in the registry point back to S-numbers.

| # | Statement on screen or in the art | Label (registry) | Claim ids |
|---|---|---|---|
| S1 | The brain in the lab has 138,639 neurons (FlyWire v783 as packaged by Shiu et al. 2024; the paper counts 139,255, "about 140,000") and about 15.1 million connections (pairs of neurons joined by at least one synapse; about 50 million synapses) | REAL | `neuro-flywire-real-brain`, `neuro-flywire-neuron-count`\*, `neuro-flywire-connection-count`\*, `neuro-fact-50m-synapses-hundreds-of-people` |
| S2 | Reflex: a looming shadow is seen by shadow detectors behind the eyes (LC4, LPLC2), the Giant Fiber fires and the fly jumps; no learning needed | REAL biology; the spikes on screen are MODEL | REAL: `neuro-loom-shadow-detectors`, `neuro-giant-fiber-escape-reflex`, `learn-neuro-reflex-vs-learned`, `neuro-fact-giant-fiber-fastest`\*; MODEL: `neuro-whole-brain-spiking-model` |
| S3 | Memory is written when smell and dopamine come together: the Kenyon cell → MBON synapses that were just active get weaker (sugar = reward dopamine) | REAL biology; MODEL rule and numbers (L2); GAME_RULE for Molly's help | REAL: `neuro-mb-circuit-kc-mbon`, `neuro-dopamine-teacher-signal`, `neuro-dopamine-weakens-kc-mbon`\*, `neuro-pam-reward-ppl1-punish`, `neuro-sugar-is-reward`, `neuro-conditioning-timing`; MODEL: `neuro-learning-rule-model`, `learn-neuro-halving-and-trace-model`; GAME_RULE: `neuro-dopamine-buttons-coach` |
| S4 | "Blue", "Orange", "Teal" are made-up training smells (UI: "made-up smell") with no meaning from birth | FICTION (justified: imagined molecules on 4 named glomeruli each); innate meaning of real smells is MODEL | `neuro-made-up-smells`, `neuro-innate-valence-model` |
| S5 | Score PI = (choices of the trained smell − choices of the other) / all choices, the score real T-maze labs use; real labs test groups of about 100 flies, the game tests one fly 6 times | REAL (method); GAME_RULE for the achievement threshold | REAL: `neuro-tmaze-performance-index`, `learn-neuro-pi-chance-wobble`, `learn-neuro-tully-quinn-invented-tmaze`\*; GAME_RULE: `neuro-tmaze-achievement-pi`\* |
| S6 | Navigation glue and course trim: how a smell memory turns into steering | MODEL (the walking and turning neurons themselves are REAL) | MODEL: `neuro-navigation-is-model`; REAL: `neuro-walk-turn-backup-neurons` |
| S7 | A real adult fruit fly (female) is about 2.5 mm long, males a bit smaller (scale card next to the giant exhibit; 5 mm scale bar in the arena) | REAL | `neuro-arena-scale`\* (primary source for body length still missing: the card text ships only after a human adds it; STYLE_LOCK §Molly Lab) |
| S8 | Fly exhibit anatomy (adult female): brick-red compound eyes, a **feathery** arista on each antenna, **two** wings, two halteres (small balance knobs instead of hind wings; length about 1/5 of the wing, knob no bigger than 1/4 of eye height), 6 **tan** legs with 5 tarsal segments and 2 claws, a thin dark band at the rear edge of each abdomen segment | REAL | `neuro-fly-anatomy`\* |
| S9 | The brain in the Neuro Lab (one adult female fly) was traced by AI and checked by scientists and volunteer citizen scientists online (FlyWire, made by the same team as the EyeWire game) | REAL | `neuro-flywire-citizen-proofreaders`\* (new), `neuro-fact-50m-synapses-hundreds-of-people`, `neuro-fact-7000-slices` |
| S10 | Molly's lab equipment (stereo microscope with the CO₂ pad on its stage, fly vials with food and plugs, incubator at about 25 °C, Petri dishes, fume hood) is what a real fly lab uses | REAL | `lab-fly-lab-equipment` (new; science-gate PASS 2026-11-23) |
| S11 | Heroes wear **sealed** suits outdoors because the plaza air has **no** oxygen (0 % O₂, mostly nitrogen, about Earth pressure; Planet Readiness starts at Oxygen 0 %). No O₂ also means no ozone layer, so strong UV reaches the ground (covered skin, UV visor). Frogs also breathe through their skin and bees breathe only through spiracles along the body, so the whole suit is sealed, not only the helmet. UV as the reason for full suits on human, red panda and flamingo: recommended, pending Artur/Lev (§10) | FICTION, justified by a stated chemical difference (O₂ = 0 %, hence no ozone) | `hero-sealed-suit-outdoors`\* (new), `plaza-sky-blue` |
| S12 | No suits inside the Institute: it is a **sealed** habitat with an airlock that keeps its oxygen-rich air in; machines make oxygen by splitting water (as on the ISS), so the air inside is breathable. (Not "pressurised": outside pressure is already about Earth's.) | FICTION, justified (O₂ added indoors by electrolysis) | `habitat-breathable-air` (new; science-gate PASS 2026-11-23) |
| S13 | The ringed planet stays at a fixed place in the sky and is lit from the sun's side: our world is its tidally locked moon (like Earth seen from our Moon), on an orbit tilted about 20° to its rings. The giant's phase follows the time of day (crescent near noon, nearly full at night); real precedent Iapetus (Saturn). Ring tilt fixed = simplification (really rocks ±20° and goes edge-on twice per orbit). "We are a moon" lore: recommended, pending Artur/Lev (§10) | FICTION, justified by a stated physical setup | `sky-ringed-planet-fixed`\* (new; world-lore choice for Artur and Lev) |
| S14 | A frog and a bee as astronauts (Barbara's 4 limbs + Why-line "a real bee has 6 legs and 4 wings": recommended, pending Lev, §10) | FICTION (character choice, no science claim) | `hero-animal-astronauts`\* (new) |
| S15 | Blue noon sky over red ground: about 1 bar of clear nitrogen air scatters blue light (Rayleigh); red ground = iron-oxide dust, as on Mars | FICTION, justified | `plaza-sky-blue` |
| S16 | No leafy plants in the open air of the plaza; greenery only in the greenhouse, the Institute atrium or sealed planters (roots and seeds need O₂) | FICTION, justified | `plaza-no-outdoor-plants` |
| S17 | The saved fly still remembers next week; it is paused, like a photo (recommended, pending Artur/Lev, §10) | GAME_RULE (a real fly forgets a one-time 'danger' lesson in about a day and a 'treat' lesson in a few days); REAL for the forgetting fact | GAME_RULE: `neuro-saved-fly-memory`\* (new); REAL: `neuro-fact-one-trial-learning` |

Rule: no new on-screen science text ships without an id in the registry ("No source, no merge", `CLAUDE.md`). Ids with **\*** ship only after science-gate PASS on that entry.

## 5. Definition of final quality (per element)
An element is **final** when every box in its list is checked. Test tags: **[PW]** Playwright, **[VT]** vitest, **[PB]** perf-budget skill, **[GS]** golden-screenshot skill (art-director ACCEPT), **[SAT]** named Saturday playtest observation.

Global budgets (from `.claude/skills/perf-budget`, main preset, modern laptop): p95 frame ≤ 20 ms, draw calls ≤ 400, triangles ≤ 1M, textures ≤ 384 MB; the fallback preset must still run. Golden scenes are captured in SwiftShader at 1280×720 into `tests/golden/` (`.claude/skills/golden-screenshot`). SwiftShader cannot measure real frame time, so p95 is read on a real MacBook from the perf HUD (one number, ≤ 1 min, Saturday).

### 5.1 Plaza
- [ ] Matches STYLE_LOCK §Plaza: style A + clean detail (panel seams, bolts, cables, hatches, tyre and boot tracks), **no dirt, rust or soot** (`ART_DIRECTION.md` §1). [GS] noon, sunset, night.
- [ ] Buildings have unique silhouette caps; Institute, Levi Shop, Toy Moon portal and landing pod are each identifiable from a black silhouette at 64 px (R4). [GS] silhouette render.
- [ ] One ringed planet at a fixed azimuth with rings tilted 20°, only lighting changes with time of day (`ART_critique.md` §1); moon and ringed planet lit from the same side as the sun (S13, `sky-ringed-planet-fixed`); the giant's phase follows the time of day: crescent near noon, nearly full at night, **not full at noon** (STYLE_LOCK §Plaza). [PW] reads the sky object transform at three day phases; [GS] noon = crescent, night = nearly full.
- [ ] No leafy plants, grass, shrubs or cacti on open ground; greenery only in the greenhouse, the Institute atrium or sealed planters (S16, `plaza-no-outdoor-plants`). [GS] + science-gate.
- [ ] At night only interactive things emit light (R3). [GS] night.
- [ ] Lighting from an outdoor HDRI (CC0, Poly Haven) instead of `RoomEnvironment` for the world. [PW] `scene.environment` source flag; [GS].
- [ ] From every spawn point the golden star is inside the 1280×720 view and not occluded. [PW] project star position + raycast.
- [ ] Safe-zone edge readable without text (existing glow ring kept or replaced per STYLE_LOCK). [GS].
- [ ] Every new or changed asset: glTF through the pipeline (meshopt + KTX2), CC0 or own, row in `docs/art/concepts/PROVENANCE.md`. [VT] asset budget check.
- [ ] Plaza stress scene (6 players incl. Finn and Barbara, bots on, Medium): draw calls ≤ 400, triangles ≤ 1M, textures ≤ 384 MB. [PW]+[PB]. Low preset loads with no errors. [PW].
- [ ] p95 frame ≤ 20 ms on the family MacBook (HUD reading). [SAT].

### 5.2 Molly Institute (scope: Q1 = b — 3D interior view on entry, no player avatar inside, 8-lab hub on top)
- [ ] Exterior per STYLE_LOCK §Institute: the most distinctive building on the plaza, unique wing silhouettes (`ART_DIRECTION.md` §1), golden Molly Star kept as the beacon; the sign works as an icon, not only text; the entrance is a visible airlock (double door), the reason suits come off inside (S12). [GS].
- [ ] Interaction unchanged: E within `RANGE.lab` of the entrance opens the Institute; collision updated in `shared/world.ts` solids. [VT] server range test; [PW] prompt appears.
- [ ] Interior (Q1 = b: entry view, no avatar inside) per STYLE_LOCK §Molly Lab: a real working lab, `ART_DIRECTION.md` §3 equipment list present (S10), CO₂ pad on the microscope stage with knocked-out (anaesthetised, not sleeping) flies and a hose to the CO₂ line; **no** glowing rainbow liquid (PROVENANCE round 3 note on `04_molly_lab_combined.jpg`). [GS].
- [ ] Giant fly exhibit per S8 and the STYLE_LOCK §Molly Lab exhibit rule. `round3/04_fly_exhibit_v2.jpg` is FIX (science-gate 2026-11-22: haltere knob about 2× too thick, "3 mm" card wrong): usable for everything except haltere size and the card text; the rule wins. Real-size scale card "Real fruit fly: about 2.5 mm long" with a mm ruler (R5, S7); the card text ships only after `neuro-arena-scale` has a primary source. [GS] + science-gate.
- [ ] Molly matches the approved face (week task 2.5, Artur) and wears indoor crew clothes with a lab coat. [GS].
- [ ] If heroes appear indoors: no suits, crew clothes with bottoms (`ART_DIRECTION.md` §2). [GS].
- [ ] Hub: 8 lab cards, each with icon + colour, targets ≥ 44 px, hub fits 1280×720 without scrolling (extends `tests/e2e/institute-shot.spec.ts`). [PW].
- [ ] Little astronaut or first visit: no text-only screen before the lab cards (Cadet default). [PW].
- [ ] Interior scene within global budgets. [PW]+[PB].
- [ ] The little one (5–7) gets from spawn into the Neuroscience Lab page without adult help in ≤ 3 min. [SAT].

### 5.3 Neuro Lab
- [ ] Everything in `docs/NEURO_LAB_SPEC.md` §9 stays green (`tests/e2e/neurolab.spec.ts`, `tests/neuro/*`). [PW]+[VT].
- [ ] Honesty chips REAL WIRING · FlyWire / MODEL on every panel (existing checks for brain, arena, MB head extended to all panels). [PW].
- [ ] Every science string on screen (EN and RU) maps to a claim id; a test fails on an unknown id. [VT] (ids: §4 S1–S6, S9, S17 plus the Neuro Lab `where` keys already in `science/claims.json`).
- [ ] Arena fly anatomy per S8 and STYLE_LOCK §Neuro Lab: halteres and tarsal claws added, arista made feathery (today `client/src/neuro/flyView.ts` has eyes, wings, legs, a plain arista rod at l.138, but no halteres or claws), legs tan like the body (today dark `0x2c2724`, l.160–162 — WRONG), thin rear-edge tergite bands (today 7 %, l.50 → 3–4 %), fly about 2.5 units long (1 unit = 1 mm), 5 mm scale bar visible. [GS] + science-gate (`science/reviews/2026-11-22-science-gate-style-lock.md`).
- [ ] Visual style matches STYLE_LOCK §Neuro Lab (dark lab glass panels, Lab-Glow only on science objects, `ART_DIRECTION.md` §1). [GS] with `?mock=1&quality=high` for a stable frame.
- [ ] Little-scientist path (§3): three picture cards, voice on, no text input, no fail state. [PW].
- [ ] Loading screen shows real progress and a picture (not only text). [PW].
- [ ] p95 ≤ 20 ms at 1440×900 on the family MacBook with the real brain; the existing adaptive drop (`client/src/neuro/main.ts`, > 20 ms for 2 s) does not trigger during a 2-minute run. [SAT] HUD reading.
- [ ] P1 runs one experiment to a T-maze result alone and can say what the fly learned (`docs/PLAYTEST_SATURDAY.md` success line). [SAT].
- [ ] The little one makes the fly jump with the shadow and says or shows what happened. [SAT].

### 5.4 Finn the Frog
- [ ] Modelled from `round3/02_turn_finn.jpg` views 1–4 only (view 5 has no helmet: FIX = crop, no regeneration). [GS] turntable review.
- [ ] Slim, athletic frog (not a toad), wide flat head, big eyes on top, wide frog feet and hands as the silhouette hook (`ART_DIRECTION.md` §2, `ART_critique.md` §2.1). [GS] 64 px silhouette.
- [ ] Sealed suit: helmet closed from every angle; nothing passes through helmet or suit in any animation frame. [GS] turntable 8 angles × 4 poses (idle, run, jump, wave).
- [ ] Green accent ≥ 25% of accent panels and different from the nearest building colour (R2); passes grayscale and deuteranopia check. [GS].
- [ ] Helmet glass: alpha-cutout + one highlight sprite, no transmission or refraction (R1). [VT] material check in the asset budget test.
- [ ] Budget (proposed until STYLE_LOCK sets it): LOD0 ≤ 10k triangles, LOD1 ≤ 4k, ≤ 3 materials, 1 atlas 1024 KTX2, ≤ 3 draw calls. [VT] asset budget check.
- [ ] Animations play: Idle, Walk, Run, Jump_Idle, Death (KO), Punch (zap), Wave (same clip names as today's `animateSkin` in `client/src/models.ts`). [PW].
- [ ] Shown on **all** presets including Low (today Low falls back to the capsule astronaut). [PW].
- [ ] Six emotions readable (display method: open decision). The little one names at least 4 of 6 from a screenshot. [SAT].
- [ ] Toy Moon hats still attach to the head. [PW].

### 5.5 Barbara the Bee
- [ ] Modelled only after the regenerated sheet is ACCEPTed: today `round3/02_turn_barbara.jpg` and `round3/03_emotions_barbara.jpg` are FIX because **antennae and wings have no sealed covers**. Antennae go into sealed protrusions of the helmet shell (like Rae's ears, `02_turn_rae.jpg` ACCEPT), wings into sealed transparent covers. [GS].
- [ ] Round fuzzy body via normal map or 2–3 shell cards, no fur shader (`ART_critique.md` §2.3); more cheerful (`ART_DIRECTION.md` §2). [GS].
- [ ] Shorter than Finn (R4 heights); wings readable as the silhouette hook at 64 px. [GS].
- [ ] Yellow accent rule, grayscale and deuteranopia check, as for Finn. [GS].
- [ ] Same budget, glass, animation, all-preset, emotion and hat checks as Finn. [VT]+[PW]+[SAT].

## 6. What exists vs what is missing (verified in the repo, 2026-11-22, main = 9b45b3e)

| Element | Exists (path) | Missing for final quality |
|---|---|---|
| Plaza | `client/src/worldView.ts` `buildPlaza()` (canvas-texture floor, two glow rings, primitive landing pod, 8 box light pylons), `buildShop()`, Toy Moon portal; constants `shared/config.ts` (`PLAZA_RADIUS` 16, `SHOP_POS`, `LAB_POS`, `SAFE_RADIUS`) | Everything visual per STYLE_LOCK; silhouette caps; clean detail props |
| Sky and light | `client/src/env.ts` (Preetham `Sky`, ringed planet + moons, day/night); `client/src/engine.ts` (ACES, PCF shadows, `RoomEnvironment` IBL, `UnrealBloomPass`, manual presets low/medium/high) | Outdoor HDRI, ring tilt/azimuth per lock, tone-mapping A/B (J6 §4.3) |
| Perf measurement | `tests/e2e/perf.spec.ts` (300 buildings, draw-call ceiling 700, `LEO_PERF=1` only) | Perf HUD (no `renderer.info` use in `client/`), slice stress scene, budgets 400 / 1M / 384 MB as assertions, texture-memory readout |
| Golden screenshots | Ad-hoc shots: `tests/e2e/*-shot.spec.ts` (write PNGs only with `LEO_SHOTS`), `docs/institute-shots/`, `docs/neurolab-shots/`; `LEO_FREEZE_PHASE` in `server/room.ts` for stable light | `tests/golden/` folder, compare step, thresholds |
| Asset pipeline | Meshopt decoder in the loader (`client/src/modelLib.ts`, per J6 §2.5); CC0 models in `client/public/models/` | `gltf-transform` script (not in `package.json`), KTX2, per-asset budget check in `npm run check` |
| Molly Institute | Holo-desk with Molly hologram sprite, spinning Molly Star and canvas sign: `worldView.ts` `buildLab()`; E prompt `client/src/main.ts`; server safe study `server/world/learning.ts`; 8-lab hub and lab pages `client/src/ui/app.tsx`, data `shared/learning/labs.ts`; tests `tests/e2e/institute-shot.spec.ts`, `tests/shared/labs.test.ts` | A building (exterior), interior view (Q1 = b), 3D Molly at the microscope (Q1 = b), fly exhibit, picture-first first visit (today `LevelPick` text first), voice on lab cards |
| Molly | 2D only: `client/public/assets/molly/molly-avatar-256.png`, `molly-portrait.jpg`, star sprites | 3D at her microscope (Q1 = b); indoor crew clothes; face approval (task 2.5) |
| Neuro Lab | Full v1: `client/neurolab.html`, `client/src/neuro/*` (L1 `engine.ts`, L2 `mushroom.ts`, worker, `world.ts`, `experiments.ts`, `goals.ts`, `brainView.ts`, `flyView.ts`, `mbView.ts`, `ui.tsx`, `i18n.ts`), achievements → stars `shared/neuro.ts` + `server/world/neuro.ts`; `?quality=low|high`, `?mock=1`; adaptive quality in `client/src/neuro/main.ts`; tests `tests/neuro/*`, `tests/e2e/neurolab.spec.ts`, `tests/e2e/neurostars.spec.ts` | Claim ids on screen (`science/claims.json` seeded 22.11), halteres/claws, feathery arista and tan legs on the arena fly, little-scientist path (text box and 2.5 s window are default today), golden shot, STYLE_LOCK pass |
| Finn | `shared/species.ts` index 1 → `client/public/models/astro_frog.glb` (Quaternius Ultimate Space Kit, CC0), loaded by `Avatar.setSpecies()` in `client/src/models.ts`, Medium/High only | Own model per lock (sealed suit, slim frog), LODs, Low preset, emotions, budget check |
| Barbara | `shared/species.ts` index 3 → `astro_bee.glb` (same kit, same limits) | Accepted concept (sealed antennae/wings), then the same as Finn |
| Hero picker | Emoji buttons + text name in `client/src/main.ts` (`f-species`) | Portrait buttons, spoken name |
| Telemetry | Local SQLite `metrics` table: `server/store.ts` `metric()`, `server/room.ts`; kinds incl. `neuro`, `neuro_stars`; host command `stats` | Kinds for the slice path (§8) |
| Science registry | `science/claims.json`: 60 entries checked by science-gate (2026-11-22) + 7 drafts from task 3.2 (S9–S14, S17), fixed per science-gate 2026-11-23 (PASS WITH FIXES, `science/reviews/2026-11-23-science-gate-spec-drafts.md`; 2 cleared, 5 still `needs_human_review`) | Artur/Lev answers on the 4 open items in §10; human sources for the \* ids in §4 (body length, haltere ratio, neuron-count gap) |
| Style lock | `docs/art/STYLE_LOCK.md` draft v0.2 (2026-11-22) | Finalise (tasks 2.3–2.5) |

## 7. Builder-sized features, in order (one feature per session)
Lanes: **E** = engine/code builder, **A** = tech-artist (Blender MCP or procedural three.js). At most 2 sessions in parallel (one E + one A). Every feature: `npm run check` green, CHANGELOG entry if player-visible, `GAME_VERSION` bump if the protocol changes, PROVENANCE rows for assets, art-director ACCEPT on changed goldens.

| # | Feature | Lane | Depends on | Acceptance (all testable) |
|---|---|---|---|---|
| VS-01 | **Perf HUD + slice stress scene.** `?perf=1` HUD: p50/p95 frame ms, draw calls, triangles, texture MB (game and Neuro Lab). New `tests/e2e/perf-slice.spec.ts`: plaza, 6 avatars, bots on, Medium | — | [PW] asserts calls ≤ 400, tris ≤ 1M, textures ≤ 384 MB and records today's baseline in the PR; [PW] HUD visible only with `?perf=1`; [SAT] Artur reads p95 on the MacBook |
| VS-02 | **Golden screenshot harness.** `tests/e2e/golden.spec.ts`, SwiftShader 1280×720, `LEO_FREEZE_PHASE` noon/sunset/night, bloom and particles seeded; scenes: plaza ×3, Institute, Neuro Lab (`?mock=1`), hero turntables; pixel-diff threshold; baseline = today ("before") | — | [PW] two runs on the same commit differ below threshold; [GS] baseline accepted as "before" by art-director |
| VS-03 | **Asset pipeline + budget check.** `gltf-transform` dev dependency (MIT; review per project rules), script meshopt + KTX2 + resize, per-asset budget file; runs in `npm run check` | — | [VT] fails on an over-budget fixture, passes on current models; KTX2 decoder loads in [PW] smoke at Low and Medium |
| VS-04 | **Light and sky per lock.** Outdoor CC0 HDRI for the world, tone-mapping A/B, ring planet tilt 20° and fixed azimuth | VS-01, VS-02, STYLE_LOCK | [PW] env source and ring transform; [GS] 3 plaza goldens ACCEPT; [PW]+[PB] no budget regression |
| VS-05 | **Plaza rebuild.** Floor, pylons, landing pod, Levi Shop exterior, safe-zone edge, clean-detail props, silhouette caps | VS-03, VS-04 | [GS] noon/sunset/night + 64 px silhouettes ACCEPT; [PW] star visible from every spawn; [PW]+[PB] budgets; PROVENANCE rows |
| VS-06 | **Institute exterior.** Building replaces the holo-desk, Molly Star beacon kept, entrance, collision in `shared/world.ts` | VS-03, VS-04 | [VT] study range and collision tests; [PW] E prompt with key picture at the entrance; [GS] ACCEPT |
| VS-07 | **Institute interior** (Q1 = b, entry view, no player avatar inside): atrium + Neuroscience wing, lab equipment, fly exhibit with scale card; the Preact hub opens on top | VS-06, science-gate on exhibit | [GS] ACCEPT + science-gate on S8/S10; [PW]+[PB] budgets; [PW] hub still fits 1280×720 |
| VS-08 | **Molly**: 3D at her microscope (Q1 = b) | task 2.5 face approval | [GS] ACCEPT; [VT] budget; Molly face matches approved sheet (art-director) |
| VS-09 | **Finn final model** from views 1–4, rigged on CC0 animations (Quaternius UAL), LOD0/LOD1, all presets | VS-03, STYLE_LOCK §Finn | §5.4 boxes [GS] [VT] [PW] |
| VS-10 | **Barbara final model** | Barbara FIX resolved (queue 1.3/1.4 ACCEPT), VS-09 rig reused | §5.5 boxes |
| VS-11 | **Hero emotions** on game events (coin = happy, meteor = surprised, Lab task = thinking, KO = sad, high five = laughing; angry only on demand, see risk 7) | Artur's emotion-display decision, VS-09 | [VT] event → emotion map; [PW] emotion switches on a test event; [SAT] little one names ≥ 4 of 6 |
| VS-12 | **Picture-first entry.** Portrait hero picker with spoken names; Cadet default for little/first visit; E prompt key picture + voice; 🔊 on lab cards | VS-09 (portraits can start with concept crops) | [PW] targets ≥ 44 px, no text-only screen before the lab cards when `little`; [PW] speak() called on focus (stubbed); [SAT] little one reaches the Neuroscience Lab alone ≤ 3 min |
| VS-13 | **Neuro Lab little-scientist path.** 3 picture cards, voice default on, text box hidden, Molly catches missed NOW! windows, no countdown | — (can run in lane E early) | [PW] path reaches the T-maze with zero key presses after the card tap (`?mock=1`); [PW] no `input` element visible; [SAT] little one makes the fly jump |
| VS-14 | **Neuro Lab fly anatomy + arena polish.** Halteres, feathery arista, tarsal claws, tan legs, thin tergite bands, scale bar; panel look per lock | STYLE_LOCK §Neuro Lab | [GS] arena golden ACCEPT + science-gate S8; [PW] existing Neuro Lab e2e green; [PB] no regression |
| VS-15 | **Claim ids on screen.** Every Neuro Lab science string carries a claim id (EN + RU); `?` opens a "Why so?" card with REAL / MODEL / FICTION (+ GAME_RULE) + source, laid out per §3 (optional, picture + voice first, source under a grown-ups fold) | tasks 3.2 and 4.3 | [VT] every id exists in `science/claims.json` and every listed `where` key exists in code; [PW] "Why?" card opens from a chip |
| VS-16 | **Slice telemetry** (§8) | — | [VT] metric written per event; [VT] zod rejects unknown kinds; [PW] Neuro Lab → game tab → server path |
| VS-17 | **Slice walk-through + gate pack.** One e2e: login as Finn → plaza → Institute → Neuroscience Lab → Neuro Lab (`?mock=1`) → T-maze result → back; final goldens; perf numbers in the PR | all above | [PW] green; [GS] all slice goldens ACCEPT; [PB] all budgets; gates: qa-skeptic, ux5-gate, science-gate, safety-gate PASS; Artur's OK on the slice |

Suggested start (after spec v1.1): lane E runs VS-01 → VS-02 → VS-03 → VS-13 → VS-16; lane A runs VS-09 as soon as STYLE_LOCK §Finn exists. VS-10, VS-11 and VS-07/08 wait for their decisions; nothing else blocks on them.

## 8. Telemetry (local only)
Written with the existing `metric()` into the server's own SQLite (`server/store.ts`), read with the host command `stats`. No external service, no free text, no typed goal text, no screenshots. Callsigns are replaced by P1/P2 before anything leaves the Mac or Fly (`docs/PLAYTEST_SATURDAY.md`).

| Kind | When | Value / info |
|---|---|---|
| `inst_open` | Institute opened | 1 / seconds since join (first time only) |
| `lab_open` | A lab page opened | 1 / lab id from `shared/learning/labs.ts` |
| `neuro_open` | Neuro Lab tab linked to the game tab | 1 / `little` or `full` path |
| `neuro_goal` | Goal card picked | 1 / goal kind enum (never the text) |
| existing `neuro`, `neuro_stars` | Experiment achieved | unchanged |

The Neuro Lab tab has no server connection: new kinds go over the existing BroadcastChannel (`shared/neuro.ts`, validated by `parseNeuroBus`) and the game's zod-checked `neuro` message. New kinds change the protocol → bump `GAME_VERSION`. Rate limits in `server/guard.ts` apply unchanged.

Saturday questions the data answers: did the little one reach the Institute (`inst_open` seconds), which lab first (`lab_open`), did the little path get used (`neuro_open`), which goal (`neuro_goal`).

## 9. Risks / safety notes
1. **Scope creep to 7 heroes and 8 labs.** Only Finn, Barbara, Molly and the Neuroscience wing are in. Everything else stays as it is (week risk R5).
2. **Hero modelling quality.** Claude-driven Blender output may not reach "final" (J6 §5). Mitigation (Q2 = a, decided 2026-11-22): 2 tech-artist sessions per hero; without art-director ACCEPT, the improved CC0 Quaternius base (sealed covers, proportions, atlas) is the slice final.
3. **Barbara is blocked** until the sealed-cover concept is ACCEPTed; Finn goes first.
4. **Golden flakiness in SwiftShader** (bloom, particles, wind). Mitigation: frozen phase, seeded effects, thresholds, `?mock=1` brain.
5. **Real frame time is not measurable in CI.** CI checks draw calls, triangles and texture memory; p95 is a Saturday HUD reading.
6. **Time pressure for 5-year-olds** (2.5 s NOW! window). Mitigation: the little path never fails; Molly catches misses.
7. **"Angry" emotion** and the "fire" icon may read as "hot" (PROVENANCE note on kids' and Rae's sheets). Keep angry off automatic events; check on Saturday.
8. **New tab for the Neuro Lab** may lose a 5-year-old. Watch on Saturday; a same-tab option is a v1.1 question, not a v1 change.
9. **Child ↔ LLM.** The little path has no text box; the optional Claude goal helper stays as specified (one sentence → fixed card, schema-checked).
10. **Data.** Only the four metric kinds above; no new personal data, no profiling, no chat, no rewards for disclosure (ICO Children's Code std 13, J0 §2). safety-gate reads this section.
11. **Science errors by agents checking agents** (week risk R3). Keep MODEL labels; no accuracy claims.
12. **33 MB Neuro Lab download.** Unchanged; loading screen with pictures.

## 10. Decisions by Artur and open ones
- **Q1 Institute scope = (b)** (Artur, 2026-11-22): 3D interior view on entry (lab, fly exhibit, 3D Molly at the microscope), no player avatar inside, so no second set of hero models; the current 8-lab hub opens on top. Walkable interior (a) is for production.
- **Q2 hero fallback = (a)** (Artur, 2026-11-22): time-box 2 sessions per hero; without ACCEPT the improved CC0 Quaternius base is the slice final. A volunteer artist may be sought in parallel.
- **Canonical kid faces** (boy and girl; PROVENANCE round 3). Does not block the slice: the kids are not in it.
- **Emotion display**: icon on the helmet shell (Rae, kids, robot sheets) vs eye glyphs on the visor (Finn sheet). Blocks **VS-11** only; VS-09/10 keep a neutral face slot that works for either.
- **Open, from science-gate 2026-11-23** (`science/reviews/2026-11-23-science-gate-spec-drafts.md`; each is written into §4 as "recommended, pending Artur/Lev"):
  1. *Why full suits for human, red panda, flamingo* (S11, `hero-sealed-suit-outdoors`): **A) UV: no O₂ → no ozone → strong UV at the ground (recommended)**; B) cold (conflicts with seasons); C) dust (conflicts with `plaza-sky-blue`); D) planetary protection (policy, conflicts with colonisation lore). Later: suit visor tint and covered-skin rule in STYLE_LOCK follow the choice.
  2. *World lore* (S13, `sky-ringed-planet-fixed`): **A) we are a tidally locked moon of a ringed giant, like Iapetus; the giant's phase follows the time of day (recommended)**; B) we are a planet and the giant is a neighbour that rises and sets (breaks the fixed-position rule in §5 and STYLE_LOCK). Blocks the S13 text and the VS-04 phase check.
  3. *Barbara's limbs* (S14, `hero-animal-astronauts`, Lev): **A) keep 4 limbs + Why-line "a real bee has 6 legs and 4 wings" for the slice (recommended)**; B) add middle legs (production). Also log in DECISIONS: "heroes are Lev's cartoon characters; their form and speech are not presented as science; ART_DIRECTION §4 applies to the world and the suit physics" (recommended yes).
  4. *Saved fly* (S17, `neuro-saved-fly-memory`): **A) "paused, like a photo" (GAME_RULE) with the fixed Why card (recommended)**; B) realistic forgetting between Saturdays (punishes the weekly rhythm).

## 11. Decisions taken in this spec (reversible; producer to log in `docs/ops/DECISIONS.md`)
1. Finn and Barbara render on all presets including Low (LOD1 on Low); the capsule astronaut stays only for the "Astronaut" species.
2. Neuro Lab gets a little-scientist path with no text input and no fail state; the full lab is unchanged for Lev and adults.
3. Slice golden scenes: plaza noon/sunset/night, Institute exterior and interior, Neuro Lab, Finn and Barbara turntables. Volcano and ice goldens are not part of the slice.
4. Hero budget proposal (LOD0 ≤ 10k tris, ≤ 3 materials, 1024 atlas, ≤ 3 draw calls) until STYLE_LOCK sets the final numbers.
5. Slice telemetry kinds as in §8.
6. p95 frame time is accepted from a real-MacBook HUD reading, not from CI.

## 12. Out of scope (explicit; where each lives)
| Item | Where it lives |
|---|---|
| NeuroMechFly body, flyvis eyes | `BACKLOG.md` J1 note + `docs/FLY_MODE.md` §8 v3; decision 2026-11-22 in `DECISIONS.md` |
| Fly in the world, "raise your creature" | `BACKLOG.md` J1 |
| More animals in Neuro Lab (worm, larva) | `BACKLOG.md` J2 |
| Neuro Lab Lite, portals, Show HN | `DECISIONS.md` 2026-11-22 (after public beta) |
| Fernando, Rae, boy, girl, robot as final heroes; hero powers | `BACKLOG.md` F1 and J6 (art), concepts in PROVENANCE |
| Content of the other 7 labs; new topics; Molly Arcade changes | `BACKLOG.md` section A |
| "My project", Exhibition, Elo adaptivity, ⭐ A/B | `docs/research/J0_core_loop_motivation.md` → `BACKLOG.md` E7 |
| Volcano, Ice Caves, Libi, Nova visuals; terrain, grass, water | `BACKLOG.md` J6 |
| WebGPU, school Chromebook tier, CDN | `BACKLOG.md` J6, J7 |
| Touch controls | `BACKLOG.md` I7 |
| Accessibility beyond this spec (remap keys, reduce motion) | `BACKLOG.md` I6 |
| findFood tuning (5/8 success) | after the Saturday data (`docs/ops/WEEK.md` "Not this week") |
| New rewards, currencies, streaks, chat | not planned (J0, safety) |
| Cost or money estimates | not part of this spec |
