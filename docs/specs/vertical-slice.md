# Vertical slice v1.1: plaza + Molly Institute + Neuro Lab + Finn and Barbara in final quality

Status: **v1.1e FROZEN 2026-11-27** (Artur's answers 2026-11-23 and 2026-11-24 in §10; world lore decided A; VS-00a scope after Q-S1 = C). Changes now wait for v1.2. The post-Saturday update (task 3.4) becomes **v1.2**. Builder work starts after the freeze (week risk R5). **VS-00a/b start from 30.11 (after the Saturday build). Nothing merges Fri 20:00 – Sat 20:00.**
Sign-off: game-designer — v1.1a · learning-science-designer — reviewed 2026-11-22 (§4, §10 science items, "Why so?" rules) · ux5-gate — PASS WITH FIXES 2026-11-22, all 20 fixes applied in v1.1 · safety-gate — FAIL (veto) 2026-11-23 → re-gate PASS WITH FIXES 2026-11-23 (`docs/specs/reviews/2026-11-23-safety-gate-vertical-slice-v1.1.md`), R1–R12 applied in v1.1a: spec-side veto lifted; veto as a whole stays until Artur answers Q-S1; standing conditions in §10.

**Changelog**
| Version | Date | Change |
|---|---|---|
| v1 | 2026-11-22 | Draft (game-designer); §4 claim ids and science fixes (learning-science-designer, 3.2) |
| v1.1 | 2026-11-23 | ux5-gate #1–#20 and safety-gate #1–#16 applied (`docs/specs/reviews/2026-11-22-ux5-gate-vertical-slice.md`, `docs/specs/reviews/2026-11-23-safety-gate-vertical-slice.md`): §2 no return-pressure copy; §3 rewritten as numbered rules U1–U22 (TTS + captions, input contract, target sizes, untimed NOW!, shape cards, result as 6 pictures, back button, sound + limiter, Calm lights, AI line, chat off, little profile → little path); §5 testable criteria + Saturday observations VS-*; §7 new VS-00a/b/c, VS-18, VS-19, extended VS-11/12/13/15/16/17; §8 own `tm` message, allowed values, retention, `forget`; §9 risks 13–16; §10 Q-S1–Q-S3, emotion UX preference, provenance rule; §12 chat exists and is off. §4 unchanged. |
| v1.1a | 2026-11-23 | v1.1a safety re-gate fixes (2026-11-23): R1–R12 from `docs/specs/reviews/2026-11-23-safety-gate-vertical-slice-v1.1.md` (header start date; U5/U9/U18; VS-00a/b, VS-13, VS-19; §8 retention, prune scope, `forget` scope, tombstones, log rule, `inst_open` buckets; risk 13 + §12 contact channels); §10 Q-S4 (Later) and the four standing conditions after the lift |
| v1.1c | 2026-11-23 | World lore decided (option A, Lev may change): §4 S11, S13, S14, S17 final wording; VS-04 phase check unblocked (§5.1, VS-04); tinted-visor face rule (§5.4, §5.5); "Why so?" world cards referenced from §3 U14, §4, VS-15 (`docs/specs/why-cards-world.md`) |
| v1.1d | 2026-11-23 | VS-00a scope after Q-S1 = C (Artur): only the `/api/fly-goal` schema `{kind, odor}` and the AI line (U18); chat-off and the persisted `newplayers` lock dropped from VS-00a and moved to a pre-beta item (BACKLOG E9) required before promotion / public beta / non-family players; U5, §5.0, §6, §7, risk 13, §10 condition 1, §12 updated |
| v1.1b | 2026-11-23 | Artur's answers recorded in §10 (Q-S1 = C owner risk acceptance for the family stage, Q-S2 = B helper on with AI line said aloud, brain-model framing, NeuroMechFly credit removed, Molly outfit, world questions 1–4 = A); standing conditions now trigger only before promotion / public beta / non-family players |
| v1.1e | 2026-11-27 | **Freeze** (task 3.4) before the Saturday playtest. Artur 2026-11-24: U21 display adds a shape icon in a bubble above the hero's head on game events, 2–3 s (option A; face through visor + rim glyph stay for close-ups; "angry" not a flame); Molly 3D v2 rejected, rebuild in progress (procedural v3c + image-to-3D trial), session limit lifted for Molly (`docs/ops/DECISIONS.md`) |

Inputs honoured: `CLAUDE.md` (current goal), `GAME_DESIGN.md` (pillars unchanged, Lev's heroes Finn and Barbara, Molly Institute), `docs/NEURO_LAB_SPEC.md` + `docs/FLY_MODE.md` (Neuro Lab contract and kid flow), `docs/art/ART_DIRECTION.md`, `docs/art/ART_critique.md` (rules R1–R5), `docs/art/concepts/PROVENANCE.md` round 3 verdicts, `docs/research/J0_core_loop_motivation.md`, `docs/research/J6_visuals.md`, `.claude/skills/perf-budget`, `.claude/skills/golden-screenshot`, `docs/ops/DECISIONS.md` (Slice input contract, 2026-11-22), the two gate reviews above.
Art reference for every visual item below: **`docs/art/STYLE_LOCK.md`** (draft v0.2, 2026-11-22, includes the science-gate ruling `science/reviews/2026-11-22-science-gate-style-lock.md`; finalised in week tasks 2.3–2.5). Where a STYLE_LOCK section is still DRAFT, its rules apply but may change.

---

## 1. Goal / player fantasy
**Goal.** One small piece of Leo Planet at the quality of the finished game, so we can judge look, feel, performance and learning before building more. The slice is the gate between concept and production (`docs/GAMEDEV_STUDIO.md` §1). No new mechanics, no new pillars: the slice polishes what already exists along one path, and makes that path safe for children (§3, §8).

**Player fantasy.** "I am Finn the Frog (or Barbara the Bee), a space scout. I land on a bright, clean colony plaza, I see a golden star over a real science institute, I walk in, and Professor Dr. Molly lets me teach a fly brain built from a **real brain map** something new. I watch the brain light up and the fly learn because of me." (Science wording: the wiring is real, the activity is a model; registry `neuro-flywire-real-brain`. The on-screen subtitle "a model of a real fruit-fly brain" waits for Artur, review R3.)

**Who.** A 5-year-old with no reading (pictures, voice with captions, one click or one key at a time), an older child who reads fluently, and an adult. All three can do the whole path **alone**; nothing needs a second player.

## 2. Loop (minutes)
One Saturday session through the slice, about 10–15 minutes, repeatable:

| Min | Where | What the player does | What makes it want the next step |
|---|---|---|---|
| 0–1 | Login | Clicks a big picture of Finn or Barbara (voice + caption say the name) | Their own hero appears and waves |
| 1–2 | Plaza | Walks toward the spinning golden star (beacon + objective marker already exist) | The Institute is the tallest, most unusual silhouette; it glows |
| 2–4 | Institute | Presses E (pulsing key picture + voice), sees Molly's lab and the 8 lab doors as pictures, picks 🧠 Neuroscience | The giant fly exhibit and Molly at her microscope (scope: Q1 = b, decided 2026-11-22) |
| 4–6 | Neuro Lab | **Spark** (no failure): wave a shadow, the fly jumps, the brain flashes (Calm lights cap, U17) | "Wow" moment: the brain model flashes across 138,639 neurons from a real map (chips REAL WIRING + MODEL) |
| 6–11 | Neuro Lab | Teach the fly: Blue smell + 🍬 dopamine (untimed in the little path), watch memory lines fade | The fly does something because of *you* (intrinsic integration, J0 §2) |
| 11–13 | Neuro Lab | T-maze test: the fly picks Blue; 6 choice pictures fill in | Visible result; "teach it the opposite" invites a repeat |
| 13–15 | Plaza | "Back to the plaza" button; the existing ⭐ toast (no new rewards) | The saved fly is still there next time (GAME_RULE: the save pauses forgetting; a real fly forgets a one-time lesson in about a day, `neuro-saved-fly-memory`) |

Reward rules are **unchanged**: no new currency, no streaks, no timers. The open J0 question about ⭐ for experiments (A/B) is not decided here.

**No return pressure on the slice path** (safety #11, J0, Children's Code std 13):
| Rule | Test |
|---|---|
| No copy about coming back: no "tomorrow", "today left", "N more today", "in a row", "see you tomorrow" on any slice screen | [VT] slice-path strings (EN + RU) do not match `/tomorrow\|today\|in a row\|завтра\|сегодня\|подряд/i` |
| Neuro star-cap toast reads: "You did it! Stars are full for now. Experiments are still fun." (replaces "(N more today)" / "more tomorrow!" in `shared/neuro.ts:63–64`) | [VT] toast string |
| "Molly Weeks" streak and Daily review hidden for little and first-visit players (streak itself: Q-S3) | [PW] no `.streak`/daily-review element with `little=true` |
| S17 wording never says "your fly will forget you" / "misses you"; no notifications; no decay while away | [VT] string check; science-gate on S17 text |

## 3. UX for a 5-year-old (no reading)
Rule for every screen of the slice: **a non-reader can find the next step from pictures, motion and voice alone; voice is never the only cue.** "Little path" = Neuro Lab with `?path=little` or a `little` profile (U9). Review refs: ux = ux5-gate #, sg = safety-gate #.

| # | Rule | Ref |
|---|---|---|
| U1 | **(Superseded 2026-12-31, Artur: the browser voice is removed everywhere; all "spoken" rules in this spec now mean "written as a caption".)** **Voice = browser TTS** (`client/src/ui/speak.ts`, en-GB if available) in v1. Every spoken line also exists as a short caption **and** a picture or motion, so a muted, silent or blocked-speech device still works. Little path: read-aloud on by default (today `autoSpeak: false`). Recorded Molly voice → BACKLOG (adult voice talent or CC0/TTS, never a child, sg #15). | ux1 |
| U2 | **Input contract** (DECISIONS 2026-11-22): mouse/trackpad click and single key presses only; no hold, no chord, no timing. Touch stays BACKLOG I7 unless Saturday shows the little one cannot move on the MacBook (then a question for Artur). | ux10 |
| U3 | **Hero pick:** large portrait buttons (not emoji only), name spoken + captioned on click; selected hero waves. Login shows a hint for grown-ups: "Don't use your real name." | sg4 |
| U4 | **Plaza E prompt:** a pulsing key picture **E** ≥ 64 px + Institute icon; the visual cue alone is enough. Spoken once on entering range; after ≥ 10 s in range without E it pulses harder and voice repeats once (max 2 spoken per visit). The golden star is on screen from every spawn; the objective beam points to the Institute (`shared/objective.ts`, `kind: 'lab'`). | ux11 |
| U5 | **Chat (Q-S1 = C, Artur 23.11):** free-text chat **stays open in the family stage**; an adult watches the game. **Before any promotion, public beta or non-family players:** chat off (Enter opens nothing, server drops `chat` text except `/give`) plus access restriction (password or persisted `newplayers` lock), as one pre-beta item (BACKLOG E9) with its own safety-gate review; not part of the slice build. Any later chat = fixed phrases (enum ids), never free text. No free-text box returns for `/give`. Gifts later = a button with a picker of linked players. | sg1, R9 |
| U6 | **Institute first visit / little:** Cadet applied silently (no `LevelPick` / `.levelpick`, no level text on the first screen); header shows Molly, ⭐, 🔊, ✕ only, all ≥ 44 px; Level and Library behind "⋯". Intro paragraph, LevelTip, Daily review and streak hidden or collapsed. At 1280×720 the Neuroscience card is fully visible without scrolling and ≥ 120×120 px; pink + brain icon is the cue; voice says "Brain lab". Adults change level from the header pill as today. | ux8, ux9, ux20, sg11 |
| U7 | **Lab cards:** each of the 8 labs is icon + colour, targets ≥ 44 px; the name is spoken on keyboard focus or click of 🔊; hover speaks only after 600 ms dwell (one call per dwell). | ux19 |
| U8 | **Target sizes:** little path ≥ 64×64 px at 1280×720 and 1440×900 for the 3 picture cards, NOW!, 🔊, close, Back to the plaza, Calm lights; ≥ 44 px for every other visible control in the slice; little-path text ≥ 18 px. Hidden controls don't count. | ux2 |
| U9 | **Little profile → little path:** the game tab sends `little` in `neuroPong`; a little profile always opens the Neuro Lab in the little path. Switching to the full lab sits behind the "for grown-ups" fold. `parseNeuroBus`: `little: m.little === true`. Recommended: if the Neuro Lab opens with no linked game tab (no pong within 3 s), no text box until a grown-up opens the fold. | sg8, R7 |
| U10 | **Three picture cards** (shadow → jump, sugar → eat, teach Blue): each card is a still picture of the **result** (fly jumps / eats / walks to a shape), not of the cause. Smell icons are 3 distinct shapes (Blue = circle, Orange = triangle, Teal = square), readable in grayscale. No typing: the text goal box is not rendered in the little path. | ux4 |
| U11 | **Untimed NOW!** In the little path the dopamine window is untimed or ≥ 8 s; no countdown number, no shrinking bar, no "missed"/"wrong" text, no red state. After 1 miss Molly nudges (NOW! pulses); after 2 she gives the dopamine and says so (existing "Molly helps" behaviour, default here). | ux3 |
| U12 | **Show, then name:** each card first shows what happens and only then names it in one spoken + captioned sentence ("That was a reflex: no learning needed"); the child is never asked to read or answer first. Molly says once that Blue is a made-up smell (`neuro-made-up-smells`). | v1 |
| U13 | **Result = 6 pictures**, one per T-maze choice, filled for the trained smell's shape and outlined for the other; Molly's spoken count ("The fly went to Blue 5 times out of 6") matches the filled count. No % or PI in the little path; never "learned perfectly" (`neuro-tmaze-achievement-pi`). | ux7 |
| U14 | **"Why so?" card** (VS-15, `ART_DIRECTION.md` §4): opened only by the "?" chip on a science object; never pops up by itself, never blocks the next step (next-step button stays clickable while open), no quiz. Chip ≥ 44 px, Tab-reachable, Enter/Space opens, Esc closes, focus returns to the chip. Layout: one picture + one sentence, spoken only on click of the card or its 🔊; label = icon + word + shape (🔬 real / 🧮 model / ✨ made-up, icons proposed to art-director); source and simplification under a "for grown-ups" fold. One card per claim id, text from `science/claims.json`. World cards (S11, S13, S14, S17): `docs/specs/why-cards-world.md`. | ux6, v1 |
| U15 | **Back to the plaza:** little path shows a ≥ 64 px home-icon button that closes the tab (`window.close()`); if the browser blocks it, a big picture of the game tab to click (never a keyboard shortcut picture). | ux12, sg13 |
| U16 | **Sound cues** for E available, door open, dopamine given, memory written, T-maze choice: short non-speech sounds (CC0 or Web Audio synth, PROVENANCE row), each paired with a visual flash or motion. Master volume + mute (≥ 44 px) in the Esc menu and the Neuro Lab bar. Limiter (DynamicsCompressor) on the master bus; peak ≤ −12 dBFS; no cue > 6 dB above the music bed; no sudden loud sound. | ux13, sg10 |
| U17 | **Calm lights:** brain/arena/game flashes ≤ 3 per second over a large area; a "Calm lights" toggle (≥ 44 px, **on by default in the little path**) and `prefers-reduced-motion` turn bloom off, cap spike heat and stop camera drift. Red hit flash ≤ 1 per 500 ms, not saturated red, off with reduced motion. | ux18, sg9 |
| U18 | **AI disclosure:** the Claude goal helper is off unless the host sets the key; the text box exists only in the full path. Whenever the helper is on, a line ≥ 18 px under the box (EN/RU): "🤖 A computer helper (Claude AI) reads your words only to pick a card. Don't write names." RU: "🤖 Компьютерный помощник (ИИ Claude) читает твои слова, только чтобы выбрать карточку. Не пиши имена." Credits and the grown-ups page name Anthropic. | sg6, R10 |
| U19 | **No off-origin links in the little path** (citations as plain text). Full lab: outside links only in credits, inspector and the "Why so?" grown-ups fold, marked "↗ leaves Leo Planet", `rel="noopener noreferrer"`. | sg12 |
| U20 | **Loading:** progress is a filling fly outline (no %); after 10 s without progress, spoken + captioned "Still loading…". | ux17 |
| U21 | **Emotions on heroes:** happy, laughing, surprised, thinking, sad, angry; each a distinct silhouette (not colour), ≥ 3:1 against suit/visor, visible at 64 px character height; icon and face always agree; "angry" shape ≠ fire/hot. Display method: §10. | ux5, ux15 |
| U22 | **Colour is never the only cue** (R2): every lab, hero, odour and emotion also has an icon or shape. Little feedback (Esc → feedback) offers faces only, no text box. | R2, sg5 |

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
| S11 | Heroes wear **sealed** suits outdoors because the plaza air has **no** oxygen (0 % O₂, mostly nitrogen, about Earth pressure; Planet Readiness starts at Oxygen 0 %). No O₂ also means no ozone layer, so strong UV reaches the ground (covered skin, UV visor). Frogs also breathe through their skin and bees breathe only through spiracles along the body, so the whole suit is sealed, not only the helmet. Chain (decided 2026-11-23, option A; Lev may change): no O₂ → no ozone → strong ground UV → sealed suits, tinted visors (also for human, red panda, flamingo). The tinted visor must still show the face clearly (§5.4) | FICTION, justified by a stated chemical difference (O₂ = 0 %, hence no ozone) | `hero-sealed-suit-outdoors`\* (new), `plaza-sky-blue` |
| S12 | No suits inside the Institute: it is a **sealed** habitat with an airlock that keeps its oxygen-rich air in; machines make oxygen by splitting water (as on the ISS), so the air inside is breathable. (Not "pressurised": outside pressure is already about Earth's.) | FICTION, justified (O₂ added indoors by electrolysis) | `habitat-breathable-air` (new; science-gate PASS 2026-11-23) |
| S13 | Decided 2026-11-23, option A (Lev may change): the home world is a tidally locked moon of a ringed giant (like Iapetus of Saturn). The giant stays fixed in the sky (like Earth seen from our Moon), lit from the sun's side, on an orbit tilted about 20° to its rings. Its phase follows the time of day: crescent near noon, nearly full at night. Ring tilt fixed = simplification (really rocks ±20° and goes edge-on twice per orbit) | FICTION, justified by a stated physical setup | `sky-ringed-planet-fixed`\* (new; world-lore choice for Artur and Lev) |
| S14 | A frog and a bee as astronauts. Decided 2026-11-23, option A (Lev may change): Barbara keeps 4 limbs + Why-line "a real bee has 6 legs and 4 wings"; heroes are Lev's cartoon characters, their form and speech are not presented as science | FICTION (character choice, no science claim) | `hero-animal-astronauts`\* (new) |
| S15 | Blue noon sky over red ground: about 1 bar of clear nitrogen air scatters blue light (Rayleigh); red ground = iron-oxide dust, as on Mars | FICTION, justified | `plaza-sky-blue` |
| S16 | No leafy plants in the open air of the plaza; greenery only in the greenhouse, the Institute atrium or sealed planters (roots and seeds need O₂) | FICTION, justified | `plaza-no-outdoor-plants` |
| S17 | The saved fly still remembers next week; it is "paused, like a photo" (decided 2026-11-23, option A; Lev may change) | GAME_RULE (a real fly forgets a one-time 'danger' lesson in about a day and a 'treat' lesson in a few days); REAL for the forgetting fact | GAME_RULE: `neuro-saved-fly-memory`\* (new); REAL: `neuro-fact-one-trial-learning` |

The four "Why so?" cards for S11, S13, S14, S17 (text, picture, label): `docs/specs/why-cards-world.md` (not duplicated here).

Rule: no new on-screen science text ships without an id in the registry ("No source, no merge", `CLAUDE.md`). Ids with **\*** ship only after science-gate PASS on that entry.

## 5. Definition of final quality (per element)
An element is **final** when every box in its list is checked. Test tags: **[PW]** Playwright, **[VT]** vitest, **[PB]** perf-budget skill, **[GS]** golden-screenshot skill (art-director ACCEPT), **[SAT]** Saturday observation, **observed and recorded** (not pass/fail; n is tiny), named VS-* in §5.6.

Global budgets (from `.claude/skills/perf-budget`, main preset, modern laptop): p95 frame ≤ 20 ms, draw calls ≤ 400, triangles ≤ 1.2M, textures ≤ 384 MB; the fallback preset must still run. Golden scenes are captured in SwiftShader at 1280×720 into `tests/golden/` (`.claude/skills/golden-screenshot`). SwiftShader cannot measure real frame time, so p95 is read on a real MacBook from the perf HUD (one number, ≤ 1 min, Saturday).

Definitions used below: **text-only screen** = a screen with no picture target ≥ 64 px or with any paragraph > 12 words. **Little path** = `?path=little` or `little` profile (U9).

### 5.0 Slice-wide UX and safety (every slice screen)
| Box | Test |
|---|---|
| [ ] Contrast: all slice UI text and icon-only controls meet WCAG 2.1 AA (1.4.3, 1.4.11); `--faint` not used for text; no icon control at opacity < 1 | [PW] `@axe-core/playwright` (MPL-2.0) on login, plaza `#prompt`, hub, one lab page, Neuro Lab `?mock=1`, little path: zero `color-contrast` violations; exceptions only < 12 px icon-paired, listed in the test |
| [ ] Target sizes per U8 | [PW] `getBoundingClientRect` on every visible button/link (`.nl` with `?path=little`; hub; login) |
| [ ] Silent device works (U1) | [PW] `speechSynthesis` stubbed silent: little path reaches the T-maze result; every `speak()` call has a visible caption |
| [ ] Input contract (U2): no hold, chord or timed input needed anywhere on the path | [PW] slice walk-through (VS-17) uses only `click` and single `press` |
| [ ] Flashes (U17): in any 1 s ≤ 3 general flashes and 0 saturated-red flashes over > 25 % of the frame | [PW] scripted runs at 30 fps luminance sampling: `?mock=1` shadow ×5, opto max, memory; game: 5 hits in 2 s. Calm lights on → bloom off, spike heat capped ([PW] flag) |
| [ ] Sound (U16): limiter on master; peak ≤ −12 dBFS; no cue > 6 dB above the music bed; every cue paired with a visual class | [VT] OfflineAudioContext render peak check; [PW] stubbed Web Audio node + visual class per event; mute ≥ 44 px in Esc menu and Neuro Lab bar |
| [ ] Chat (U5) | Family stage: no slice check (chat stays open, Q-S1 = C). The chat-off checks move to the pre-beta item (BACKLOG E9) |
| [ ] No return-pressure copy (§2) | [VT] string check (§2 table) |
| [ ] No off-origin links in the little path (U19) | [PW] no `a[href]` whose origin ≠ `location.origin` in the little path; full path: every outside link has `rel="noopener noreferrer"` and "↗" |
| [ ] AI disclosure (U18) | [PW] the AI line is visible whenever `/api/fly-goal` is not 404; [PW] no `input`/`textarea` in `.nl` in the little path |
| [ ] Telemetry never changes rewards (§8) | [VT] a `tm` message never changes stars or neuro state |

### 5.1 Plaza
- [ ] Matches STYLE_LOCK §Plaza: style A + clean detail (panel seams, bolts, cables, hatches, tyre and boot tracks), **no dirt, rust or soot** (`ART_DIRECTION.md` §1). [GS] noon, sunset, night.
- [ ] Buildings have unique silhouette caps; Institute, Levi Shop, Toy Moon portal and landing pod are each identifiable from a black silhouette at 64 px (R4). [GS] silhouette render.
- [ ] One ringed planet at a fixed azimuth with rings tilted 20°, only lighting changes with time of day (`ART_critique.md` §1); moon and ringed planet lit from the same side as the sun (S13, `sky-ringed-planet-fixed`); the giant's phase follows the time of day: crescent near noon, nearly full at night, **not full at noon** (decided 2026-11-23, S13; STYLE_LOCK §Plaza). [PW] reads the sky object transform and phase value at three day phases (noon, sunset, night): fixed position, phase crescent at noon and nearly full at night; [GS] noon = crescent, night = nearly full.
- [ ] No leafy plants, grass, shrubs or cacti on open ground; greenery only in the greenhouse, the Institute atrium or sealed planters (S16, `plaza-no-outdoor-plants`). [GS] + science-gate.
- [ ] At night only interactive things emit light (R3). [GS] night.
- [ ] Lighting from an outdoor HDRI (CC0, Poly Haven) instead of `RoomEnvironment` for the world. [PW] `scene.environment` source flag; [GS].
- [ ] From every spawn point the golden star is inside the 1280×720 view and not occluded. [PW] project star position + raycast.
- [ ] E prompt per U4: pulsing key picture ≥ 64 px + Institute icon as children of `#prompt`; spoken at most twice per visit. [PW] icon child + size; stub counts ≤ 2 `speak()` calls with a 10 s idle in range.
- [ ] No chat input on the plaza (U5). [PW] (see 5.0).
- [ ] Safe-zone edge readable without text (existing glow ring kept or replaced per STYLE_LOCK). [GS].
- [ ] Every new or changed asset: glTF through the pipeline (meshopt + KTX2), CC0 or own, row in `docs/art/concepts/PROVENANCE.md`. [VT] asset budget check.
- [ ] Plaza stress scene (6 players incl. Finn and Barbara, bots on, Medium): draw calls ≤ 400, triangles ≤ 1.2M, textures ≤ 384 MB. [PW]+[PB]. Low preset loads with no errors. [PW].
- [ ] p95 frame on the test MacBook recorded from the HUD (target ≤ 20 ms). [SAT] VS-PERF-PLAZA.

### 5.2 Molly Institute (scope: Q1 = b — 3D interior view on entry, no player avatar inside, 8-lab hub on top)
- [ ] Exterior per STYLE_LOCK §Institute: the most distinctive building on the plaza, unique wing silhouettes (`ART_DIRECTION.md` §1), golden Molly Star kept as the beacon; the sign works as an icon, not only text; the entrance is a visible airlock (double door), the reason suits come off inside (S12). [GS].
- [ ] Interaction unchanged: E within `RANGE.lab` of the entrance opens the Institute; collision updated in `shared/world.ts` solids. [VT] server range test; [PW] prompt appears.
- [ ] Interior (Q1 = b: entry view, no avatar inside) per STYLE_LOCK §Molly Lab: a real working lab, `ART_DIRECTION.md` §3 equipment list present (S10), CO₂ pad on the microscope stage with knocked-out (anaesthetised, not sleeping) flies and a hose to the CO₂ line; **no** glowing rainbow liquid (PROVENANCE round 3 note on `04_molly_lab_combined.jpg`). [GS].
- [ ] Giant fly exhibit per S8 and the STYLE_LOCK §Molly Lab exhibit rule. `round3/04_fly_exhibit_v2.jpg` is FIX (science-gate 2026-11-22: haltere knob about 2× too thick, "3 mm" card wrong): usable for everything except haltere size and the card text; the rule wins. Real-size scale card "Real fruit fly: about 2.5 mm long" with a mm ruler (R5, S7); the card text ships only after `neuro-arena-scale` has a primary source. [GS] + science-gate.
- [ ] Molly matches the approved face (week task 2.5, Artur) and wears indoor crew clothes with a lab coat. [GS].
- [ ] If heroes appear indoors: no suits, crew clothes with bottoms (`ART_DIRECTION.md` §2). [GS].
- [ ] Hub: 8 lab cards, each with icon + colour, targets ≥ 44 px, hub fits 1280×720 without scrolling (extends `tests/e2e/institute-shot.spec.ts`). [PW].
- [ ] Little or first visit (U6): no `.levelpick`; first screen is not a text-only screen; Neuroscience card fully in viewport and ≥ 120×120 px at 1280×720; intro, LevelTip, Daily review, streak hidden; header = Molly, ⭐, 🔊, ✕ (≥ 44 px) + "⋯". [PW] boundingBox + screenshot.
- [ ] Lab-card voice (U7): one `speak()` per keyboard focus or 🔊 click; hover speaks once after 600 ms dwell, not before. [PW] stub call counter.
- [ ] Interior scene within global budgets. [PW]+[PB].
- [ ] Time from spawn to the Neuroscience Lab page and number of adult hints recorded for the little one (reference: ≤ 3 min, no hints). [SAT] VS-FIRST-E, VS-HUB-FIND, VS-LEVEL-FIRST.

### 5.3 Neuro Lab
- [ ] Everything in `docs/NEURO_LAB_SPEC.md` §9 stays green (`tests/e2e/neurolab.spec.ts`, `tests/neuro/*`). [PW]+[VT].
- [ ] Honesty chips REAL WIRING · FlyWire / MODEL on every panel (existing checks for brain, arena, MB head extended to all panels). [PW].
- [ ] Every science string on screen (EN and RU) maps to a claim id; a test fails on an unknown id. [VT] (ids: §4 S1–S6, S9, S17 plus the Neuro Lab `where` keys already in `science/claims.json`).
- [ ] Arena fly anatomy per S8 and STYLE_LOCK §Neuro Lab: halteres and tarsal claws added, arista made feathery (today `client/src/neuro/flyView.ts` has eyes, wings, legs, a plain arista rod at l.138, but no halteres or claws), legs tan like the body (today dark `0x2c2724`, l.160–162 — WRONG), thin rear-edge tergite bands (today 7 %, l.50 → 3–4 %), fly about 2.5 units long (1 unit = 1 mm), 5 mm scale bar visible. [GS] + science-gate (`science/reviews/2026-11-22-science-gate-style-lock.md`).
- [ ] Visual style matches STYLE_LOCK §Neuro Lab (dark lab glass panels, Lab-Glow only on science objects, `ART_DIRECTION.md` §1). [GS] with `?mock=1&quality=high` for a stable frame.
- [ ] Little path entry (U9): a `little` profile in `neuroPong` opens the little path; full lab only behind the grown-ups fold. [PW] little profile → no `input` in `.nl`.
- [ ] Little path flow (U10, U12): 3 picture cards, read-aloud setting on, no text input, reaches the T-maze with zero key presses after the card click (`?mock=1`). [PW].
- [ ] Untimed NOW! (U11): with a mock clock advanced 60 s and no input, the path still reaches the result; no countdown number, shrinking bar, "missed"/"wrong" text or red state in the DOM; NOW! gets the pulse class after miss 1; Molly gives dopamine after miss 2. [PW].
- [ ] Smell shapes (U10): circle / triangle / square distinct in grayscale and deuteranopia. [GS].
- [ ] Result (U13): 6 choice pictures; filled count = number in Molly's caption; no `%` or "PI" text in the little path. [PW].
- [ ] Back to the plaza (U15): ≥ 64 px, visible, calls `window.close()`; when blocked, the fallback picture appears and contains no shortcut text. [PW].
- [ ] Calm lights (U17): toggle ≥ 44 px, on by default in the little path; `prefers-reduced-motion` emulated → bloom off, no camera drift. [PW].
- [ ] "Why so?" (U14): keyboard open/close, focus return, next-step button clickable while open, never opens without a click. [PW].
- [ ] Loading (U20): filling fly outline, no `%`; on a throttled network "Still loading…" is spoken + captioned after 10 s without progress. [PW].
- [ ] p95 at 1440×900 on the test MacBook with the real brain recorded from the HUD (target ≤ 20 ms; the adaptive drop in `client/src/neuro/main.ts`, > 20 ms for 2 s, should not trigger in 2 minutes). [SAT] VS-PERF-NEURO.
- [ ] P1 runs one experiment to a T-maze result alone; what P1 says the fly learned is recorded (`docs/PLAYTEST_SATURDAY.md` success line). [SAT] VS-P1-TMAZE.
- [ ] Whether the little one makes the fly jump with the shadow and what they say or show is recorded. [SAT] VS-SPARK, VS-NOW-WINDOW, VS-RESULT-COUNT.

### 5.4 Finn the Frog
- [ ] Modelled from `round3/02_turn_finn.jpg` views 1–4 only (view 5 has no helmet: FIX = crop, no regeneration). [GS] turntable review.
- [ ] Slim, athletic frog (not a toad), wide flat head, big eyes on top, wide frog feet and hands as the silhouette hook (`ART_DIRECTION.md` §2, `ART_critique.md` §2.1). [GS] 64 px silhouette.
- [ ] Sealed suit: helmet closed from every angle; nothing passes through helmet or suit in any animation frame. [GS] turntable 8 angles × 4 poses (idle, run, jump, wave).
- [ ] Green accent ≥ 25% of accent panels and different from the nearest building colour (R2); passes grayscale and deuteranopia check. [GS].
- [ ] Helmet glass: alpha-cutout + one highlight sprite, no transmission or refraction (R1). [VT] material check in the asset budget test.
- [ ] Visor rule (S11, UV tint): the tinted visor still shows the face clearly, because the face is the primary emotion channel (`ART_DIRECTION.md` §6, U21). Tint is light enough that eyes and mouth read at 64 px character height in all six emotions. [GS] turntable + emotion sheet at 64 px: face expression identifiable through the visor.
- [ ] Budget (proposed until STYLE_LOCK sets it): LOD0 ≤ 10k triangles, LOD1 ≤ 4k, ≤ 3 materials, 1 atlas 1024 KTX2, ≤ 3 draw calls. [VT] asset budget check.
- [ ] Animations play: Idle, Walk, Run, Jump_Idle, Death (KO), Punch (zap), Wave (same clip names as today's `animateSkin` in `client/src/models.ts`). [PW].
- [ ] Shown on **all** presets including Low (today Low falls back to the capsule astronaut). [PW].
- [ ] Emotions (U21): six distinct silhouettes, ≥ 3:1 against suit/visor, visible at 64 px character height (or the face carries it); grayscale + deuteranopia pass. [GS]. Which of 6 printed shots the little one names unprompted is recorded. [SAT] VS-EMOTIONS.
- [ ] Toy Moon hats still attach to the head. [PW].

### 5.5 Barbara the Bee
- [ ] Modelled only after the regenerated sheet is ACCEPTed: today `round3/02_turn_barbara.jpg` and `round3/03_emotions_barbara.jpg` are FIX because **antennae and wings have no sealed covers**. Antennae go into sealed protrusions of the helmet shell (like Rae's ears, `02_turn_rae.jpg` ACCEPT), wings into sealed transparent covers. [GS].
- [ ] Round fuzzy body via normal map or 2–3 shell cards, no fur shader (`ART_critique.md` §2.3); more cheerful (`ART_DIRECTION.md` §2). [GS].
- [ ] Shorter than Finn (R4 heights); wings readable as the silhouette hook at 64 px. [GS].
- [ ] Yellow accent rule, grayscale and deuteranopia check, as for Finn. [GS].
- [ ] Keeps 4 limbs (S14, decided 2026-11-23); the Why-line "a real bee has 6 legs and 4 wings" is carried by the card in `docs/specs/why-cards-world.md`. Same visor rule as Finn (tinted visor, face clearly visible, §5.4). [GS] face readable through the visor at 64 px.
- [ ] Same budget, glass, animation, all-preset, emotion and hat checks as Finn. [VT]+[PW]+[GS]+[SAT] VS-EMOTIONS.

### 5.6 Saturday observations (observed and recorded, not pass/fail)
Protocol goes into `docs/PLAYTEST_SATURDAY.md` (producer; not this spec): clock from spawn, count adult hints, stop at the Neuro Lab tab; emotions from 6 printed shots, open question; callsigns → P1/P2 before sending. Observe only what the frozen build has.

| Id | What is recorded |
|---|---|
| VS-HERO-PICK | Picks a hero alone? seconds |
| VS-FIRST-E | Seconds in range before pressing E; hints |
| VS-LEVEL-FIRST | Did a level/text screen appear first; reaction |
| VS-HUB-FIND | Seconds spawn → Neuroscience Lab; adult hints |
| VS-KEYBOARD-MAC | Can the little one move and press E on the MacBook (input contract, U2) |
| VS-TTS-UNDERSTOOD | Does the child understand the TTS voice; any line repeated by an adult |
| VS-NEW-TAB | Lost after the tab switch? found the way back? |
| VS-SPARK | Makes the fly jump; what they say or show |
| VS-NOW-WINDOW | Any frustration at NOW!; Molly-help count |
| VS-RESULT-COUNT | Can the child show the count on the 6 pictures |
| VS-WHY-CHIP | Opens a "?" chip unprompted? |
| VS-EMOTIONS | Which of 6 emotions named unprompted |
| VS-SOUND-CUES | Notices cues; any startle |
| VS-FLASH | Any discomfort with brain flashes (Calm lights state noted) |
| VS-READABILITY-720 | Adult/Lev can read all text at 1280×720 |
| VS-LOADING | Waits through the Neuro Lab load? |
| VS-P1-TMAZE | P1 reaches a T-maze result alone; what P1 says the fly learned |
| VS-PERF-PLAZA / VS-PERF-NEURO | HUD p95 on the test MacBook |

## 6. What exists vs what is missing (verified in the repo, 2026-11-22, main = 9b45b3e; safety rows from the 2026-11-23 review)

| Element | Exists (path) | Missing for final quality |
|---|---|---|
| Plaza | `client/src/worldView.ts` `buildPlaza()` (canvas-texture floor, two glow rings, primitive landing pod, 8 box light pylons), `buildShop()`, Toy Moon portal; constants `shared/config.ts` (`PLAZA_RADIUS` 16, `SHOP_POS`, `LAB_POS`, `SAFE_RADIUS`) | Everything visual per STYLE_LOCK; silhouette caps; clean detail props |
| Sky and light | `client/src/env.ts` (Preetham `Sky`, ringed planet + moons, day/night); `client/src/engine.ts` (ACES, PCF shadows, `RoomEnvironment` IBL, `UnrealBloomPass`, manual presets low/medium/high) | Outdoor HDRI, ring tilt/azimuth per lock, tone-mapping A/B (J6 §4.3) |
| Perf measurement | `tests/e2e/perf.spec.ts` (300 buildings, draw-call ceiling 700, `LEO_PERF=1` only) | Perf HUD (no `renderer.info` use in `client/`), slice stress scene, budgets 400 / 1.2M / 384 MB as assertions, texture-memory readout |
| Golden screenshots | Ad-hoc shots: `tests/e2e/*-shot.spec.ts` (write PNGs only with `LEO_SHOTS`), `docs/institute-shots/`, `docs/neurolab-shots/`; `LEO_FREEZE_PHASE` in `server/room.ts` for stable light | `tests/golden/` folder, compare step, thresholds |
| Accessibility checks | None (no axe, no target-size test) | `@axe-core/playwright` harness, target-size helper (VS-18) |
| Asset pipeline | Meshopt decoder in the loader (`client/src/modelLib.ts`, per J6 §2.5); CC0 models in `client/public/models/` | `gltf-transform` script (not in `package.json`), KTX2, per-asset budget check in `npm run check` |
| Molly Institute | Holo-desk with Molly hologram sprite, spinning Molly Star and canvas sign: `worldView.ts` `buildLab()`; E prompt (plain text) `client/src/main.ts:1247`; server safe study `server/world/learning.ts`; 8-lab hub and lab pages `client/src/ui/app.tsx` (`LevelPick` first when `level < 0`), data `shared/learning/labs.ts`; tests `tests/e2e/institute-shot.spec.ts`, `tests/shared/labs.test.ts` | A building (exterior), interior view (Q1 = b), 3D Molly at the microscope (Q1 = b), fly exhibit, picture-first first visit (U6), voice on lab cards (U7), E key picture (U4) |
| Molly | 2D only: `client/public/assets/molly/molly-avatar-256.png`, `molly-portrait.jpg`, star sprites | 3D at her microscope (Q1 = b); indoor crew clothes; face approval (task 2.5) |
| Neuro Lab | Full v1: `client/neurolab.html`, `client/src/neuro/*` (L1 `engine.ts`, L2 `mushroom.ts`, worker, `world.ts`, `experiments.ts`, `goals.ts`, `brainView.ts`, `flyView.ts`, `mbView.ts`, `ui.tsx`, `i18n.ts`), achievements → stars `shared/neuro.ts` + `server/world/neuro.ts`; `?quality=low|high`, `?mock=1`; adaptive quality in `client/src/neuro/main.ts`; tests `tests/neuro/*`, `tests/e2e/neurolab.spec.ts`, `tests/e2e/neurostars.spec.ts` | Claim ids on screen, halteres/claws, feathery arista and tan legs, little path (today: text box always visible `ui.tsx:137`, 2.5 s NOW!, `autoSpeak: false`, targets 19–42 px, off-site links `ui.tsx:358,499`, HDR spike flashes `brainView.ts:72,204,227`), golden shot, STYLE_LOCK pass |
| Finn | `shared/species.ts` index 1 → `client/public/models/astro_frog.glb` (Quaternius Ultimate Space Kit, CC0), loaded by `Avatar.setSpecies()` in `client/src/models.ts`, Medium/High only | Own model per lock (sealed suit, slim frog), LODs, Low preset, emotions, budget check |
| Barbara | `shared/species.ts` index 3 → `astro_bee.glb` (same kit, same limits) | Accepted concept (sealed antennae/wings), then the same as Finn |
| Hero picker | Emoji buttons + text name in `client/src/main.ts` (`f-species`) | Portrait buttons, spoken name, "Don't use your real name" hint |
| Chat | Free-text global chat ≤ 140 chars with callsign: `shared/protocol.ts:91`, `server/world/economy.ts:128–138` `onChat`; Enter opens it anywhere (`client/src/main.ts:946`); Fly runs `LEO_OPEN = "1"` (`fly.toml`); `Guard.newPlayersLocked` false, in memory only | Family stage: stays open (Q-S1 = C). Before promotion / public beta / non-family players: off + access restriction (pre-beta item, BACKLOG E9) |
| Claude helper | `server/flygoal.ts` (`/api/fly-goal`, sentence only, 10/min/IP, 100/day); still asks for and returns `explanation_en/ru` (l.16–21, 35) | Output schema `{kind, odor}` only; AI disclosure line (U18) |
| Audio and flashes | `client/src/audio.ts` master gain 0.35, no limiter; full-screen red hit flash `engine.ts:29`, `main.ts:362` | Limiter, mute, cue pairing (U16); flash cap + Calm lights (U17) |
| Telemetry and data | Local SQLite `metrics` table: `server/store.ts` `metric()`, `server/room.ts`; kinds incl. `neuro`, `neuro_stars`; host command `stats`; `metrics.player` = callsign; rows and `backups/` kept forever; feedback 300 chars free text (`server/server.ts:291`) | Own `tm` message (§8), retention, `forget <name>` |
| Return-pressure copy | "Molly Weeks" streak (`shared/progress.ts`, `ui/progress.tsx`); Daily review "see you tomorrow!" (`app.tsx:114,407`); neuro toast "(N more today)" / "more tomorrow!" (`shared/neuro.ts:63–64`) | §2 rule |
| Science registry | `science/claims.json`: 60 entries checked by science-gate (2026-11-22) + 7 drafts from task 3.2 (S9–S14, S17), fixed per science-gate 2026-11-23 (PASS WITH FIXES, `science/reviews/2026-11-23-science-gate-spec-drafts.md`; 2 cleared, 5 still `needs_human_review`) | Artur/Lev answers on the 4 open items in §10; human sources for the \* ids in §4 (body length, haltere ratio, neuron-count gap) |
| Style lock | `docs/art/STYLE_LOCK.md` draft v0.2 (2026-11-22) | Finalise (tasks 2.3–2.5) |

## 7. Builder-sized features, in order (one feature per session)
Lanes: **E** = engine/code builder, **A** = tech-artist (Blender MCP or procedural three.js). At most 2 sessions in parallel (one E + one A). Every feature: `npm run check` green, CHANGELOG entry if player-visible, `GAME_VERSION` bump if the protocol changes, PROVENANCE rows for assets, art-director ACCEPT on changed goldens. **S** = touches server code: keeps zod validation, `server/guard.ts` rate limits, localhost-only admin, no secrets or child text in logs, and needs **code-reviewer + safety-gate** PASS before merge.

| # | Feature | Lane | Depends on | Acceptance (all testable) |
|---|---|---|---|---|
| VS-00a | **Safety baseline: AI helper** (S). `/api/fly-goal` model output schema `{kind, odor}` only (server returns only those keys, risk 9); AI disclosure line (U18, EN/RU) under the goal box whenever the helper is on; helper off unless the host sets the key. Chat-off and the persisted `newplayers` lock are **not** in VS-00a (Q-S1 = C; they move to the pre-beta item, BACKLOG E9) | E | spec v1.1 freeze; starts from 30.11 | [VT] fly-goal returns only `kind`, `odor`; never reads cookies/session; logs never contain the text; [PW] AI line visible (EN and RU) whenever `/api/fly-goal` is not 404, hidden when it is 404; code-reviewer + safety-gate |
| VS-00b | **Safety baseline: data retention** (S). Prune per §8 at start and daily: metrics > 90 days, feedback text > 30 days, **every** file in `LEO_DATA/backups/` > 30 days by mtime, plus `*.migrated` and any leftover `restore.db` in `LEO_DATA` (R2); host command `forget <name>` (localhost only) per §8 scope (R3) with tombstones (R4); `forget` (and later `stats --anon`) logs only the command name and row counts (R5); little feedback = faces only | E | VS-00a; starts from 30.11 | [VT] prune with a fake clock; [VT] prune fixture with `before-restore-*`, `*.migrated` and old `leo-*` files (R2); [VT] `forget` removes every row for the callsign and nothing else; [VT] after `forget`, a search of the live DB for the callsign key finds nothing (R3); [VT] after a restore, tombstones are re-applied at start (R4); [VT] the captured log contains no callsign (R5); [VT] `forget` not reachable through the proxy; [PW] little feedback has no text box; code-reviewer + safety-gate |
| VS-16 | **Slice telemetry** (S, protocol): own `tm` message per §8, `neuroTm` BroadcastChannel type, `inst_open` written server-side | E | VS-00a | [VT] metric written per event; [VT] zod rejects strings and unknown `k`/`v`; [VT] `tm` never changes stars or neuro state, never goes through `NEURO_KINDS`/`onNeuro`; [VT] > 1/s or > 100/session dropped; [PW] Neuro Lab → game tab → server path; `GAME_VERSION` bump; code-reviewer + safety-gate |
| VS-00c | **Calm lights + sound limiter.** Flash cap ≤ 3/s, red hit flash ≤ 1/500 ms not saturated, Calm lights toggle + `prefers-reduced-motion` (U17); master limiter, peak ≤ −12 dBFS, mute ≥ 44 px in Esc menu and Neuro Lab bar (U16) | E | — | §5.0 flash and sound rows [PW]+[VT]; safety-gate reads the flash test |
| VS-01 | **Perf HUD + slice stress scene.** `?perf=1` HUD: p50/p95 frame ms, draw calls, triangles, texture MB (game and Neuro Lab). New `tests/e2e/perf-slice.spec.ts`: plaza, 6 avatars, bots on, Medium | E | — | [PW] asserts calls ≤ 400, tris ≤ 1.2M, textures ≤ 384 MB and records today's baseline in the PR; [PW] HUD visible only with `?perf=1`; [SAT] VS-PERF-PLAZA |
| VS-02 | **Golden screenshot harness.** `tests/e2e/golden.spec.ts`, SwiftShader 1280×720, `LEO_FREEZE_PHASE` noon/sunset/night, bloom and particles seeded; scenes: plaza ×3, Institute, Neuro Lab (`?mock=1`), hero turntables; pixel-diff threshold; baseline = today ("before") | E | — | [PW] two runs on the same commit differ below threshold; [GS] baseline accepted as "before" by art-director |
| VS-18 | **Accessibility harness.** `@axe-core/playwright` (MPL-2.0, dev only; license note in the PR), shared target-size helper, silent-`speechSynthesis` stub, `speak()` call counter | E | — | [PW] runs on login, hub, a lab page, Neuro Lab `?mock=1`; today's violations listed in the PR as the baseline (fixed in VS-12/VS-13) |
| VS-03 | **Asset pipeline + budget check.** `gltf-transform` dev dependency (MIT; review per project rules), script meshopt + KTX2 + resize, per-asset budget file; runs in `npm run check` | E | — | [VT] fails on an over-budget fixture, passes on current models; KTX2 decoder loads in [PW] smoke at Low and Medium |
| VS-04 | **Light and sky per lock.** Outdoor CC0 HDRI for the world, tone-mapping A/B, ring planet tilt 20° and fixed azimuth, giant's phase follows time of day (S13, decided 2026-11-23: unblocked) | E | VS-01, VS-02, STYLE_LOCK | [PW] env source, ring transform, fixed position and phase at noon / sunset / night (crescent near noon, nearly full at night, not full at noon); [GS] 3 plaza goldens ACCEPT; [PW]+[PB] no budget regression |
| VS-05 | **Plaza rebuild.** Floor, pylons, landing pod, Levi Shop exterior, safe-zone edge, clean-detail props, silhouette caps | A | VS-03, VS-04 | [GS] noon/sunset/night + 64 px silhouettes ACCEPT; [PW] star visible from every spawn; [PW]+[PB] budgets; PROVENANCE rows |
| VS-06 | **Institute exterior.** Building replaces the holo-desk, Molly Star beacon kept, entrance, collision in `shared/world.ts` | A | VS-03, VS-04 | [VT] study range and collision tests; [PW] E prompt at the entrance; [GS] ACCEPT |
| VS-07 | **Institute interior** (Q1 = b, entry view, no player avatar inside): atrium + Neuroscience wing, lab equipment, fly exhibit with scale card; the Preact hub opens on top | A | VS-06, science-gate on exhibit | [GS] ACCEPT + science-gate on S8/S10; [PW]+[PB] budgets; [PW] hub still fits 1280×720 |
| VS-08 | **Molly**: 3D at her microscope (Q1 = b) | A | task 2.5 face approval | [GS] ACCEPT; [VT] budget; Molly face matches approved sheet (art-director) |
| VS-09 | **Finn final model** from views 1–4, rigged on CC0 animations (Quaternius UAL), LOD0/LOD1, all presets | A | VS-03, STYLE_LOCK §Finn | §5.4 boxes [GS] [VT] [PW] |
| VS-10 | **Barbara final model** | A | Barbara FIX resolved (queue 1.3/1.4 ACCEPT), VS-09 rig reused | §5.5 boxes |
| VS-11 | **Hero emotions** on game events (coin = happy, meteor = surprised, Lab task = thinking, KO = sad, high five = laughing; angry only on demand, risk 7), per U21 | A | VS-09 (emotion display decided 2026-11-23, §10) | [VT] event → emotion map; [PW] emotion switches on a test event; [GS] 6 silhouettes, ≥ 3:1, grayscale + deuteranopia; [SAT] VS-EMOTIONS |
| VS-13 | **Neuro Lab little path** (U8–U15, U19, U20): little profile via `neuroPong`, `?path=little`, 3 result-picture cards with shapes, read-aloud on + captions, no text box, untimed NOW! with nudge, 6-picture result, Back to the plaza, no off-origin links, fly-outline loading | E | VS-00c, VS-18 | [VT] `parseNeuroBus`: a non-boolean `little` → false (R7); §5.3 little-path rows [PW]; §5.0 contrast, targets, silent device, links rows [PW]; [GS] shapes grayscale; [SAT] VS-SPARK, VS-NOW-WINDOW, VS-NEW-TAB |
| VS-15 | **Claim ids on screen + "Why so?"** Every Neuro Lab science string carries a claim id (EN + RU); "?" chip per U14; full-lab outside links marked "↗" with `noopener noreferrer` (U19). Four world cards (S11, S13, S14, S17) per `docs/specs/why-cards-world.md`: [PW] each opens from its "?" chip with the same keyboard rules | E | tasks 3.2 and 4.3, VS-18 | [VT] every id exists in `science/claims.json` and every listed `where` key exists in code; [PW] keyboard open/close, focus return, next step clickable while open; [PW] link attributes |
| VS-12 | **Picture-first entry** (U3, U4, U6, U7, §2 copy): portrait hero picker with spoken names and the real-name hint; E key picture ≥ 64 px with pulse and capped voice; little/first-visit hub (Cadet silent, header, card ≥ 120 px, hidden intro/LevelTip/Daily review/streak); lab-card voice rules; star-cap toast text | E | VS-18, VS-09 (portraits can start with concept crops) | §5.1 E-prompt row, §5.2 little/first-visit and lab-voice rows [PW]; §2 string check [VT]; axe on login + hub [PW]; [SAT] VS-HERO-PICK, VS-FIRST-E, VS-HUB-FIND |
| VS-14 | **Neuro Lab fly anatomy + arena polish.** Halteres, feathery arista, tarsal claws, tan legs, thin tergite bands, scale bar; panel look per lock | A | STYLE_LOCK §Neuro Lab | [GS] arena golden ACCEPT + science-gate S8; [PW] existing Neuro Lab e2e green; [PB] no regression |
| VS-19 | **"For grown-ups" page** (draft text by safety-gate + game-designer, **Artur publishes**): what is stored, where (one Fly.io server, Frankfurt), how long (§8), no ads/analytics/selling, Claude helper (Anthropic) when on, how to delete ("Deleted from the game at once; old safety copies are gone within 30 days.", §8). Also says: "Fly.io hosts the server (Frankfurt). Play metrics include which lab was opened and whether a goal came from a card, the parser or the helper (never the words typed)." (R12). Linked from login and Neuro Lab credits | E | VS-00b, Artur's text OK | [PW] link visible on login and credits, page same-origin; required before any non-family child plays (risk 9.10) |
| VS-17 | **Slice walk-through + gate pack.** One e2e: login as Finn → plaza → Institute → Neuroscience Lab → Neuro Lab (`?mock=1`, little path) → T-maze result → Back to the plaza; clicks and single key presses only; axe on every step; final goldens; perf numbers in the PR | E | all above | [PW] green; [GS] all slice goldens ACCEPT; [PB] all budgets; gates: qa-skeptic, ux5-gate, science-gate, safety-gate PASS; Artur's OK on the slice |

**Sequence (after spec v1.1 freeze and the veto lifted):**
| Lane | Order |
|---|---|
| E | VS-00a → VS-00b → VS-16 → VS-00c → VS-01 → VS-02 → VS-18 → VS-03 → VS-13 → VS-15 → VS-12 → VS-04 → VS-19 → VS-17 |
| A | VS-09 as soon as STYLE_LOCK §Finn exists (needs VS-03 for the budget check; until then work in Blender) → VS-14 → VS-05 → VS-06 → VS-07 → VS-08 → VS-10 → VS-11 |
VS-10, VS-07/08 wait for their decisions (VS-11 no longer: emotion display decided 2026-11-23); nothing else blocks on them. Q-S1 = C (Artur 23.11): no Fly config change for the family stage; VS-00a (helper schema + AI line) ships from 30.11; chat-off and access restriction are a pre-beta item (BACKLOG E9), done before any promotion, public beta or non-family players (§10 standing conditions).

## 8. Telemetry (local only)
Written with the existing `metric()` into the server's own SQLite (`server/store.ts`), read with the host command `stats`. No external service, no free text, no typed goal text, no screenshots. Data is **never used to change what a child sees, gets or is offered** (Children's Code std 12). Callsigns are replaced by P1/P2 before anything leaves the Mac or Fly (`docs/PLAYTEST_SATURDAY.md`).

**Transport** (safety #2): own client message `{t:'tm', k, v}`, zod enums only, **never** through `NEURO_KINDS` / `onNeuro` / `neuroAward`; never changes stars; no visible feedback to the player; ≤ 1/s and ≤ 100 per session (extra dropped, `server/guard.ts` limits apply unchanged). The Neuro Lab tab has no server connection: it posts a BroadcastChannel message of type `neuroTm`, enum-checked in `parseNeuroBus` (`shared/neuro.ts`), and the game tab forwards it as `tm`. New message → bump `GAME_VERSION`.

| `k` | When | Written by | Allowed `v` (enum) |
|---|---|---|---|
| `inst_open` | Institute opened (first time only) | server, `server/world/learning.ts` (no client message) | bucket index from a fixed constant: 0 = <60 s, 1 = 60–119, 2 = 120–299, 3 = 300–599, 4 = ≥600 s. Counted from this session's login, `info` null, written once per player, never shown in any player or parent view (R6) |
| `lab_open` | A lab page opened | client `tm` | lab id enum from `shared/learning/labs.ts` |
| `neuro_open` | Neuro Lab tab linked to the game tab | client `tm` via `neuroTm` | `little` \| `full` |
| `neuro_goal` | Goal card picked | client `tm` via `neuroTm` | goal kind enum × source `card` \| `parser` \| `helper` (never the text) |
| existing `neuro`, `neuro_stars` | Experiment achieved | unchanged | unchanged |

`/api/fly-goal` is not linked to a player (no callsign, session or cookie).

**Retention and deletion** (safety #3; numbers are a reversible decision, producer logs):
| Data | Kept | Mechanism |
|---|---|---|
| `metrics` rows | 90 days | pruned at server start and daily (VS-00b) |
| `attempts` (task + answer) | with the profile | kept for the Library and progress view; deleted by `forget` (R1) |
| Feedback | text 30 days | `metrics` rows of kind `feedback` get `info` (the text) set to NULL after 30 days; the face value follows the 90-day rule (R1) |
| `backups/` + leftovers | 30 days | the 30-day prune covers **every** file in `LEO_DATA/backups/` by age (mtime), plus `*.migrated` and any leftover `restore.db` in `LEO_DATA`; at start and daily; bounds how long a `forget` survives in backups (R2; today `store.ts:202` skips `before-restore-*`, `server.ts:73–76` skips `-wal`/`-shm`, `store.ts:143` skips `*.migrated`) |
| One player | until asked | host command `forget <name>` (localhost only): profile, metrics, attempts, feedback; also the player's buildings and clan membership (if they lead, leadership passes on or the clan is disbanded), clears `parent` links that point to them and ends their sessions (R3) |
| Tombstones | 30 days | `forget` writes SHA-256 of the lower-case key plus the date. After any restore, the server re-applies the tombstones at start (R4) |

**`forget` rules** (R4, R5): `forget` (and later `stats --anon`) logs only the command name and row counts, never the callsign (`server/admin.ts:55` logs every admin line today). Grown-ups page wording: "Deleted from the game at once; old safety copies are gone within 30 days." Copies outside the server (the Mac `data/` archive, a downloaded `restore.db`) follow the same 30 days or are deleted after the Fly migration.

**Feedback exception** (safety #5): the existing Esc → feedback text (300 chars, with callsign) stays for Lev and adults; little astronauts get faces only (U22). Text is kept 30 days and names are scrubbed before it leaves the server (manual per the playtest checklist now; `stats --anon` later).

Saturday questions the data answers: did the little one reach the Institute (`inst_open` seconds), which lab first (`lab_open`), did the little path get used (`neuro_open`), which goal and how it was chosen (`neuro_goal`).

## 9. Risks / safety notes
1. **Scope creep to 7 heroes and 8 labs.** Only Finn, Barbara, Molly and the Neuroscience wing are in. Everything else stays as it is (week risk R5).
2. **Hero modelling quality.** Claude-driven Blender output may not reach "final" (J6 §5). Mitigation (Q2 = a, decided 2026-11-22): 2 tech-artist sessions per hero; without art-director ACCEPT, the improved CC0 Quaternius base (sealed covers, proportions, atlas) is the slice final.
3. **Barbara is blocked** until the sealed-cover concept is ACCEPTed; Finn goes first.
4. **Golden flakiness in SwiftShader** (bloom, particles, wind). Mitigation: frozen phase, seeded effects, thresholds, `?mock=1` brain.
5. **Real frame time is not measurable in CI.** CI checks draw calls, triangles and texture memory; p95 is a Saturday HUD reading.
6. **Time pressure for 5-year-olds.** Mitigation: little path NOW! untimed or ≥ 8 s, nudge then Molly helps, no fail visuals (U11).
7. **"Angry" emotion** and the "fire" icon may read as "hot" (PROVENANCE note on kids' and Rae's sheets). Keep angry off automatic events; distinct shape (U21); check on Saturday.
8. **New tab for the Neuro Lab** may lose a 5-year-old. Mitigation: Back to the plaza button with a picture fallback (U15). If Safari blocks `window.close()` on Saturday (VS-NEW-TAB), a same-tab option becomes a v1.2 question.
9. **Child ↔ LLM.** The little path has no text box (U9, U10). The optional Claude helper: off unless the host sets the key (Q-S2); output schema `{kind, odor}` only, server returns only those keys, no free-text explanation; never linked to a player; AI disclosure line whenever on (U18).
10. **Data.** Only the `tm` kinds in §8, with retention and `forget`; no new personal data, no profiling, no rewards for disclosure (ICO Children's Code std 12, 13; J0 §2). **Before any non-family child plays:** the "For grown-ups" page (VS-19) is published by Artur and the login hint "Don't use your real name" is live (COPPA amended rule; GDPR Art. 8, 12–13, Poland 16; Children's Code std 4, 7, 8).
11. **Science errors by agents checking agents** (week risk R3). Keep MODEL labels; no accuracy claims.
12. **33 MB Neuro Lab download.** Unchanged; fly-outline loading with spoken "Still loading…" (U20).
13. **Chat with strangers (new, safety BLOCKER).** Free-text global chat exists today and Fly runs open (`LEO_OPEN=1`, `newplayers` in memory). Family stage: accepted by Artur 23.11 (Q-S1 = C, R11), an adult watches the game. Before promotion / public beta / non-family players: chat off server + client and a room password **or** `newplayers off` persisted in config (pre-beta item, BACKLOG E9, not VS-00a); any later chat = fixed-phrase enum ids. Access model: Q-S1. Chat off is not enough to open to strangers. Callsigns, clan names and tags, clan invites, trades and gifts between unlinked players are contact channels. They are acceptable only while the server is closed to strangers (password or persisted `newplayers off`). Opening registration to the public (beta) needs its own safety-gate review of these channels (BACKLOG E9, extended) (R8).
14. **Photosensitivity (new).** HDR spike flashes with bloom at about 3–4 Hz and a full-screen red hit flash. Mitigation: U17, VS-00c, flash test in §5.0; Saturday: ask parents, macOS Reduce motion for the little one.
15. **Loud sound (new).** No limiter today. Mitigation: U16, VS-00c; Saturday: system volume ≤ 50 %, no headphones for the little one.
16. **TTS quality (new).** Browser voice may be missing, robotic or blocked before the first gesture. Mitigation: captions + pictures for every line (U1); recorded Molly voice in BACKLOG.

## 10. Decisions by Artur and open ones
- **Q1 Institute scope = (b)** (Artur, 2026-11-22): 3D interior view on entry (lab, fly exhibit, 3D Molly at the microscope), no player avatar inside, so no second set of hero models; the current 8-lab hub opens on top. Walkable interior (a) is for production.
- **Q2 hero fallback = (a)** (Artur, 2026-11-22): time-box 2 sessions per hero; without ACCEPT the improved CC0 Quaternius base is the slice final. A volunteer artist may be sought in parallel.
- **Canonical kid faces**: DECIDED by Artur 2026-11-23 (round3 sheets are canon, faces are generated characters; see ART_DIRECTION §6, PR #14). Kids are not in the slice.
- **Emotion display**: DECIDED by Artur 2026-11-23 (ART_DIRECTION §6, PR #14): two channels as on the approved round3/03_emotions_*.jpg sheets, the face through the clear visor (primary) plus a small glowing glyph on the visor rim (secondary; robot: glyph on its face screen). VS-11 is no longer blocked. Still applies: icon and face always agree, each emotion a distinct shape (U21), "angry" ≠ fire/hot (the flame glyph is checked at the Saturday playtest), VS-EMOTIONS recorded. **Added 2026-11-24 (U21 = A):** at play distance (≈64 px) faces and rim glyphs do not read (3D tests of Finn, Barbara, Molly), so game events also pop a shape icon in a bubble above the head for 2–3 s (one shared sprite sheet, 1 draw call).
- **Decided by Artur 2026-11-23** (`docs/ops/DECISIONS.md`, final; from safety-gate 2026-11-23, `docs/specs/reviews/2026-11-23-safety-gate-vertical-slice.md`):
  - **Q-S1 = C: leave as is.** No room password (`LEO_OPEN=1` stays), no `newplayers off`, free-text chat stays open. Artur watches the game himself. This is the owner's informed risk acceptance of R11 for the **family stage**; it overrides the safety-gate veto for that stage. VS-00a (chat off, persisted newplayers lock, helper schema, AI line) stays in the plan **after the freeze (from 30.11)**; it is not pulled into this week.
  - **Q-S2 = B: Claude goal helper on now.** Artur sets `ANTHROPIC_API_KEY` as a Fly secret himself. Until U18 (the on-screen AI line) ships, a grown-up says the AI line aloud when the helper is used. Output schema `{kind, odor}` only stays (risk 9).
  - **Brain-model framing accepted** (science-gate R3): "a model of a real fruit-fly brain" / «модель настоящего мозга мушки»; every place that says it names the primary sources (FlyWire connectome v783: Dorkenwald et al. 2024, Schlegel et al. 2024, *Nature*; whole-brain spiking model: Shiu et al. 2024, *Nature*; species *Drosophila melanogaster*), DOI links only in credits, inspector and grown-ups fold (U19), plain text in the little path. Text table: `docs/specs/neuro-framing-text.md` (builder, from 30.11).
  - **NeuroMechFly credit line (`CREDITS[8]`) removed** from the game credits (credits list what the game uses; the body is frozen in BACKLOG). The paper stays cited in `docs/FLY_MODE.md`.
  - **Molly outfit = indoor crew clothes + lab coat** (`molly-turn-v2`); face identical to the canon `03_molly_A-from-reference.jpg`, else after 2 tries keep the current game outfit. Artur sees only the final sheet.
  - **Q-S3 (Later) "Molly Weeks" streak:** A) keep; **B) soften to a "weeks played" counter that only grows, nothing lost, no "in a row" (recommended)**; C) remove. Hidden for little and first-visit players either way (§2). Not needed this week.
  - **Q-S4 (Later) inactive profiles** (e.g. deleted after 12 months without login): Artur (R1). Not needed this week.
- **Standing conditions** (re-gate 2026-11-23, adjusted by Artur's Q-S1 = C): they no longer restrict the current family build; each **triggers before any promotion, public beta or non-family players**:
  1. No public build (no promotion, URL not shared beyond the family) until VS-00a (helper schema + AI line) **and** the pre-beta item (chat off + access restriction: password or persisted newplayers lock, BACKLOG E9) are merged with code-reviewer + safety-gate PASS.
  2. No non-family child plays until VS-00b, VS-19 (published by Artur) and the "Don't use your real name" hint are live.
  3. Opening registration to strangers (beta) needs a separate safety-gate review of all contact channels (risk 13, R8).
  Dropped for the family stage (Artur 23.11): room password, `newplayers off`, Claude key off, the Fri-12:00 `fly.toml` deadline.
- **Provenance rule for hero and kid concepts** (safety #15, recommended yes, producer logs): every hero/kid concept row in `docs/art/concepts/PROVENANCE.md` records "text prompt + game art only; no photo or voice of a real person". Kid faces and Molly are never based on Lev's or any real child's photo or likeness. A recorded Molly voice later = adult voice talent or CC0/TTS, never a child.
- **World questions decided 2026-11-23, all option A** (science-gate `science/reviews/2026-11-23-science-gate-spec-drafts.md`; delegated by Artur; **Lev may change any lore point**): (1) sealed suits outdoors because the air has no O₂ and therefore no ozone layer → strong ground UV → skin and eyes covered, visors tinted (S11); (2) home world = a tidally locked moon of a ringed giant, like Iapetus: the giant stays fixed in the sky and its phase follows the time of day (S13, unblocks the VS-04 phase check); (3) Barbara keeps 4 limbs for the slice + Why-line "a real bee has 6 legs and 4 wings"; heroes are Lev's cartoon characters, their form and speech are not presented as science, ART_DIRECTION §4 applies to the world and suit physics (S14); (4) saved fly = "paused, like a photo" (GAME_RULE) with the fixed Why card (S17). "Why so?" card texts and §4 wording: follow-up PR (item 4).

## 11. Decisions taken in this spec (reversible; producer to log in `docs/ops/DECISIONS.md`)
1. Finn and Barbara render on all presets including Low (LOD1 on Low); the capsule astronaut stays only for the "Astronaut" species.
2. Neuro Lab gets a little path with no text input and no fail state; the full lab is unchanged for Lev and adults; a `little` profile always lands in the little path.
3. Slice golden scenes: plaza noon/sunset/night, Institute exterior and interior, Neuro Lab, Finn and Barbara turntables. Volcano and ice goldens are not part of the slice.
4. Hero budget proposal (LOD0 ≤ 10k tris, ≤ 3 materials, 1024 atlas, ≤ 3 draw calls) until STYLE_LOCK sets the final numbers.
5. Slice telemetry as in §8: own `tm` message, enums only.
6. p95 frame time is accepted from a real-MacBook HUD reading, not from CI.
7. Slice input contract (already logged 2026-11-22).
8. Little-path NOW! untimed or ≥ 8 s; Calm lights on by default in the little path.
9. Retention: metrics 90 days, feedback text 30 days, backups 30 days; `forget <name>`.
10. Saturday criteria are "observed and recorded" (VS-* ids, §5.6), not pass/fail.
11. Spec numbering: gate fixes = v1.1; post-Saturday freeze = v1.2.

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
| Touch controls | `BACKLOG.md` I7; slice input contract (U2) |
| Accessibility beyond this spec (key remapping, remember mute, full reduce-motion beyond Calm lights) | `BACKLOG.md` I6 |
| Recorded Molly voice (adult or CC0/TTS, never a child) | `BACKLOG.md` E8 |
| Fixed-phrase chat (enum ids) | `BACKLOG.md` E9; after the slice |
| `stats --anon` host command | `BACKLOG.md` E10; manual P1/P2 until then |
| findFood tuning (5/8 success) | after the Saturday data (`docs/ops/WEEK.md` "Not this week") |
| New rewards, currencies, streaks | not planned (J0, safety); existing streak: Q-S3 |
| Chat | **Not "not planned": free-text chat exists today; it stays open in the family stage (Q-S1 = C) and goes off before any public build** (U5, risk 13, pre-beta item BACKLOG E9) |
| Opening registration to strangers (public beta); other contact channels (callsigns, clan names/tags/invites, trades, gifts between unlinked players) | separate safety-gate review before the beta (risk 13, R8; `BACKLOG.md` E9, extended) |
| Cost or money estimates | not part of this spec |

### VS-13 note (2026-12-13)
- The 6 result pictures differ by **fill** (solid vs outline) of the trained smell's shape, not by colour. That reads in grayscale and for colour-blind players, so it is accepted for [GS] (U10, U13).
- The child hears "a treat" and "the maze"; "dopamine" and "T-maze" stay in the grown-ups / "Why so?" text. The result says "Our model fly went to Blue N times out of 6" (`neuro-learning-rule-model`, `neuro-tmaze-performance-index`).
- The little-path NOW! window is 8 s: a game rule (`neuro-conditioning-timing`).
