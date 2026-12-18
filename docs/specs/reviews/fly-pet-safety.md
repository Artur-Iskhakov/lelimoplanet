# safety-gate review: `docs/specs/fly-pet.md` (draft 2026-12-18)

Reviewer: safety-gate (Opus). Scope: child safety, privacy, dark patterns, AI transparency, the accessibility points that bear on safety. Players 5+; families now, schools later. Rules: UK Children's Code, GDPR-K (Poland 16), COPPA, EU AI Act Art. 50. (Saved by the producer: the gate had no write tool.)

## Verdict: PASS WITH FIXES
Safe at its core: no free text anywhere; no stars, coins or economy (FP-10); no hunger, decay, streaks or notifications; nothing bought or random; no LLM; pet data inside the profile, removed by `deleteMe` / `forget`; weights stay on the device.

## What passes as written
| Area | Finding |
|---|---|
| Naming | No name in the MVP, never free text. A fixed picture list (Q4 B) is acceptable later if the name never identifies a player. |
| What others see | Only `PlayerSnap[16]` (= level + 8 × band) and `flytrick {id}`. No text, no player-to-player interaction, no collision. |
| Economy / pay-to-win | FP-10 is a hard invariant with a test; the paid Pet Drone is separate. |
| Engagement | No time component, no missed-week counter, no fail state; the child can leave at any time. |
| LLM | None; Fly School does not use the goal helper. |
| Server data | A few discrete fields in the profile JSON, removed by `deleteMe` / `forget` (`server/retention.ts`, `server/admin.ts`). |
| Weights | `localStorage` only, no personal data, never sent. |
| Cheating | Progress is client-trusted; acceptable because the pet has no value (R6). |
| Model honesty | "?" chip and GAME_RULE / MODEL labels cover AI Act-style transparency; no generative output reaches the child. |

## Required fixes (MVP)
| # | Section | Change | Sev |
|---|---|---|---|
| S1 | §6 Performance | Wing beat: no 2-frame light/dark swap at frame rate (pet near the camera). Translucent blur disc, or a swap ≤ 3 Hz at low contrast. Test: no pet material changes brightness > 3×/s (WCAG 2.3.1). | HIGH |
| S2 | §3 row 1, §4 ribbon | Giant Fiber "white flash" = soft glow under Calm lights (little default), once per event, ≤ 3 flashes/s, never brighter than the existing little path. | MED |
| S3 | §6 Startle | Field startle = hop ≤ 0.2 m, only a "!" shape, no sudden sound, never toward the camera or face. Friendly look: rounded, no bristles or hairy texture, no glossy-realistic eyes. Pet never fills > ~10 % of the screen. ux5-gate checks with a 5-year-old on Saturday. | MED |
| S4 | §6 home/out, R5 | Neutral or happy animation only; no sad pose; no "waiting / misses you / lonely / forgot / hungry" in any EN/RU line. New-computer case worded as an offer ("This computer has a new lab fly. Want to practise?"), shown once, dismissable. Test the strings. | MED |
| S5 | §5.7, §4 | Natural stop: after release and after level 2 no stage starts by itself; no HUD badge / pulse / dot calling back to the lab. The pulsing medallion only inside Fly School. | MED |
| S6 | §4, FC-09 | No text box on any Fly School screen (goal-helper input hidden in the little path and Fly School). FC-09: no `input` / `textarea` on Fly School screens. | MED |
| S7 | §9 Telemetry, FP-12 | FP-12 truth: metric rows hold the existing player key, kind, number and stage id, under the 90-day prune and `forget`. Drop "does the child come back next Saturday" as a telemetry goal; aggregate reading only, never reminders or prompts. | LOW |
| S8 | §9 `ts` | `ts` only for dedupe: a random nonce, not a wall-clock time; last 20; never in a view or metric; deleted with the profile. | LOW |
| S9 | §9 saved fly | `neuro.save.pet` is per browser: clear it on "Delete my player" in that browser and when a different player links to the lab; never holds a name or callsign. | LOW |
| S10 | VS-19 grown-ups page | One EN/RU line: "Fly School keeps which lessons your child finished and the fly's look on our server (deleted with the player). The lab fly's memory stays only in this browser." | LOW |
| S11 | §6 Multiplayer, FP-06/08 | Outbound data exactly `PlayerSnap[16]` + `flytrick {id}`; test that `flytrick` carries no other key; no pet feature targets or follows another player in the MVP. | LOW |

## Later, not the MVP
- L1 stage 5 `danger`: no "tap ⚡ to punish" for 5-year-olds; a "yucky smell / puff" on the little path, "shock" with its source under the grown-ups fold. Decide with science-gate before stage 5.
- L2 Blue dance near another player: not repeatable at one person; a way to hide others' pets.
- L3 practice looks: if telemetry shows grinding, a soft close ("Great work! Time to fly outside?"), never guilt ("Your fly is tired").
- L4 picture names: fixed list; never singles out a child on the field.
- L5 existing issue: `speak.ts` Web Speech API may use cloud voices on Chrome; check that child lines use local voices only.

## Strategic escalation
None. Q2 (wire pad) has no safety impact. Q1 (lore) and Q3/Q4 have no safety impact beyond S3.
