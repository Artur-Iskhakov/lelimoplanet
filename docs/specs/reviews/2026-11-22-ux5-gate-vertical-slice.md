# ux5-gate review — `docs/specs/vertical-slice.md` draft v1 (task 3.3 part 1, 2026-11-22)

Copied by the main session from the ux5-gate agent's verdict (gate agents cannot write files). Gate checked the spec against `client/src/ui/app.tsx`, `client/src/main.ts`, `client/src/neuro/{ui.tsx,neuro.css,main.ts}`, `client/src/ui/speak.ts`, `client/src/style.css`. Did not run the game; contrast numbers are estimates from hex values.

## Verdict: PASS WITH FIXES
Direction is right (picture-first, no typing, no fail state, optional "Why so?", no streaks). Four points decide whether a 5-year-old gets through: (1) voice is browser TTS, not recorded audio; (2) Neuro Lab targets are 19–42 px today; (3) "no countdown" is untested; (4) no way back from the Neuro Lab tab for a non-reader. All go into v1.1, no re-draft.

## Verified in code
- `LevelPick` is first screen when `level < 0` (app.tsx:49, 79–95), text "Grades 1–5 · about 6–10 years"; its 🔊 is manual.
- E prompt is plain text (main.ts:1247), no key picture, no voice.
- Neuro Lab read-aloud off by default (`autoSpeak: false`, main.ts:165); 34 px 🔊 at opacity 0.6.
- Voice = `speechSynthesis` (speak.ts), en-GB if available.
- Goal text box always visible (ui.tsx:137); NOW! `.da` 42 px, Space/Enter (ui.tsx:121).
- Hub labcard icon 52 px, name 18 px, small text 13–15 px (style.css:301–310).

## Issues and exact spec changes
| # | Section | Problem | Sev | Spec change |
|---|---|---|---|---|
| 1 | §3, §1, §5.2/5.3 | Voice is TTS; may be missing/robotic/blocked | HIGH | §3: "Voice = browser TTS (`speak.ts`) in v1. Every spoken line also exists as a short caption or picture, so a muted/silent device still works." [PW] with `speechSynthesis` stubbed silent, little path completable. [SAT] TTS understood. BACKLOG: recorded Molly voice (CC0/own, not a child). |
| 2 | §3, VS-13 | Neuro Lab targets 19–42 px (`.chip` 19, `.x` 26, `.icon`/`.speak` 34, `.tell` 38, `.da` 42, rows 28; neuro.css 59/187/110/160/89/188/144); text 11–15 px | HIGH | "Little path: ≥ 64×64 px (1280×720 and 1440×900) for the 3 picture cards, NOW!, 🔊, close; ≥ 44 px for every other visible control; text ≥ 18 px; hidden controls don't count." [PW] `getBoundingClientRect` on visible buttons/links in `.nl` with a named flag (e.g. `?path=little`). |
| 3 | §3 l.39, §5.3, §9 r6 | "No fail state / no countdown" untestable; NOW! still timed 2.5 s | MED | "In the little path the NOW! window is untimed or ≥ 8 s; no countdown number, no shrinking bar, no 'missed'/'wrong' text or red state. After 1 miss Molly nudges (pulsing button), after 2 she gives the dopamine." [PW] mock clock, no input → still reaches result; no countdown/fail element. [SAT] frustration. |
| 4 | §3 cards | 🦅 🍬 🔵 emoji of the cause; colour-dependent smell | MED | "Each card = still picture of the result (fly jumps / eats / walks to a shape). Smell icons = 3 distinct shapes (circle, triangle, square), readable in grayscale." [GS] grayscale + deuteranopia. [SAT] child picks the jump card unprompted. |
| 5 | §3, §5.4/5.5, §10 | No UX rule for the emotion decision | MED | §10 input: "UX preference: helmet-shell icon (larger, fixed place, doesn't compete with face or visor glare). Icon and face always agree; each emotion a distinct shape, not colour. [SAT] little one names ≥ 4 of 6 unprompted. 'Angry' shape ≠ fire/hot." |
| 6 | §3 "Why so?" | `?` chip is 19 px; `?` meaningless to non-reader; no keyboard rule | MED | "'?' chip ≥ 44 px, Tab-reachable, Enter/Space opens, Esc closes, focus returns. First line spoken only on tap of card or its 🔊. Label icons (🔬 🧮 ✨) paired with word AND shape." [PW] keyboard open/close, focus return, next-step button clickable while open. |
| 7 | §3 result | "5 of 6" display undefined | MED | "T-maze result shows 6 pictures, one per choice, filled for Blue; Molly's count matches. No % or PI in little path." [PW] filled count = caption count. |
| 8 | §3, §5.2, VS-12 | ≥ 44 px trivially met; hub text/LevelTip/Daily review push cards down | MED | "At 1280×720 the Neuroscience card is fully visible without scrolling and ≥ 120×120 px. For little/first visit, intro paragraph, LevelTip, Daily review hidden or collapsed. Pink + brain icon is the cue; voice reads 'Brain lab'." [PW] boundingBox in viewport + screenshot. |
| 9 | §3 Cadet default | 5-year-old under Cadet range; chip is text | LOW | "First visit = Cadet applied silently; header 'Level: Cadet' as before; adults change from the pill. No level text on first screen for little." [PW] no `.levelpick` with `little=true`. |
| 10 | §3, I7 | Keyboard-only for a 5-year-old; playtest says tablet | HIGH | Replace "touch out of scope" with "Slice input contract: mouse/trackpad click and single key presses only; no hold, no chord, no timing. Touch stays I7." Fix the contradiction with PLAYTEST_SATURDAY (tablet). Touch becomes an Artur question only if Saturday shows the little one cannot move. |
| 11 | §3 plaza, §5.1 | Speech may be blocked before first gesture | MED | "Prompt also a big pulsing key picture ≥ 64 px; visual cue alone suffices. After ≥ 10 s in range without E, it pulses and voice repeats once (max twice per visit)." [PW] icon child + size. [SAT] seconds to E. |
| 12 | §3, VS-13, §9 r8 | New tab: no way back for a non-reader | HIGH | "Little path has a ≥ 64 px 'Back to the plaza' (home icon) button that closes the tab (`window.close()`; if blocked, big 'Close this tab' arrow / ⌘-W picture)." [PW] visible + works. Same-tab option a v1 question if Safari blocks. |
| 13 | §3 sound cues | No testable rule; no mute; audio-only cues | MED | "Cues = short non-speech sounds (CC0 or Web Audio synth, PROVENANCE row) plus a visual flash/motion each. Master volume + mute in Esc menu and Neuro Lab bar (≥ 44 px). Peak ≤ −12 dBFS, no sudden loud sound." [PW] stubbed Web Audio node + visual class per event. |
| 14 | §5 contrast | No contrast criterion; `--faint #5d6f8f` on glass ≈ 3.3:1 used for 11 px text; `.speak` opacity 0.6 | MED | "All slice UI text and icon-only controls meet WCAG 2.1 AA (1.4.3, 1.4.11). `--faint` not used for text." [PW] `@axe-core/playwright` (MPL-2.0) on hub, a lab page, Neuro Lab `?mock=1`, little path: zero color-contrast violations; listed exceptions < 12 px only if icon-paired; also `#prompt`. |
| 15 | §5.4/5.5 | Emotion marks: no contrast/colour-blind rule | MED | "Each emotion a distinct silhouette, ≥ 3:1 against suit/visor; [GS] grayscale + deuteranopia; visible at 64 px character height or the face carries it." |
| 16 | §5 [SAT] | Thresholds without protocol, n=1 | LOW | Rewrite as "observed and recorded", protocol in playtest checklist (clock from spawn, count adult hints, stop at Neuro Lab tab; emotions = 6 printed shots, open question). |
| 17 | §5.3 loading | 33 MB load, % meaningless | LOW | "Progress is a filling fly outline, not %; after 10 s without progress, spoken 'Still loading…'." [PW] throttled network. |
| 18 | §5.3, §12 | Brain flashes: photosensitivity (WCAG 2.3.1) | MED | "Brain/arena flashes ≤ 3 per second over a large area; `prefers-reduced-motion` dims flashes and stops camera drift." [VT] intensity envelope or [PW] frame sampling. Safety-gate to read. |
| 19 | §7 VS-12 | Speak on focus/hover = noise | LOW | "Speak on keyboard focus or tap of 🔊; hover speaks only after 600 ms dwell." Stub counts one call per dwell. |
| 20 | §3, app.tsx:56–63 | Institute header text pills, `.x` maybe < 44 px | LOW | "For little, header shows Molly, ⭐, 🔊, ✕ only, all ≥ 44 px; Level and Library behind '⋯'." |

## Not testable as written
§3 "non-reader can find next step" (→ #1 + SAT); "no fail state / no countdown" (#3); emotions "readable without text" (#5, #15); "colour never the only cue" for UI (#4, #14); §5.2 "no text-only screen" (define: "first screen has ≥ 1 large picture target and no paragraph > 12 words"); §5 [SAT] thresholds (#16); sound cues (#13); "voice on" (only the setting is checkable).

## Saturday observations (current build, where possible)
VS-TTS-UNDERSTOOD, VS-FIRST-E, VS-HERO-PICK, VS-HUB-FIND, VS-LEVEL-FIRST, VS-SPARK, VS-NOW-WINDOW, VS-KEYBOARD-MAC, VS-NEW-TAB, VS-EMOTIONS, VS-WHY-CHIP, VS-RESULT-COUNT, VS-SOUND-CUES, VS-FLASH, VS-READABILITY-720, VS-LOADING. (Some need features not built yet — observe only what the frozen build has.)

## For Artur
Emotion display: (A) icon on helmet shell, (B) visor glyphs, (C) face only. Gate recommends **A** (larger, own place, no conflict with visor glare); can switch per hero after Saturday. Blocks VS-11 only.
Input contract (#10) = producer's reversible decision.
