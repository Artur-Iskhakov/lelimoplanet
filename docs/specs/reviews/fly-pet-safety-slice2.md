# safety-gate review: `docs/specs/fly-pet.md` §15 Slice 2 (2026-12-21)

Reviewer: safety-gate (Opus). (Saved by the producer: the gate has no write tool.) Scope: stages 4-7, levels 3-4, field skills, snapshot bits, new data. Players 5+. Follows `fly-pet-safety.md` (S1-S11, L1-L5).

## Verdict: PASS WITH FIXES (no veto, no escalation)

## What passes
- **L1:** the child taps a yuck drop, not ⚡; "shock" only in `dangerFold` with its source (FS-03 string test).
- **L2:** Blue dance stays out; no pet feature targets another player.
- **Natural stop:** §15.2.5 + FS-01, nothing pulses after release, nothing in the game calls the child back.
- **Grinding:** levels 3/4 count different stages (5, 7), never repeats; finite goal; no time, decay or streak.
- **`brake`:** fills on two finished runs whatever the result; `brakeSame` is honest; no silent retries.
- **Economy:** FP-22 re-runs FP-10; looks are cosmetic, not for sale.
- **Snapshot (S11):** one 13-bit integer, single encoder/decoder; skill bits say only which lessons were done.
- **Data:** discrete fields in the profile, removed by `deleteMe` / `forget`; S10 grown-ups line still correct.
- **Tidy, Sharp nose, tint, shell:** pose-only or static colour; FS-09 re-runs S1.
- **Sniff:** owner only; shows nothing new (`pickObjective` already respects `F.Invisible`).

## Required fixes
| # | Section | Change | Sev |
|---|---|---|---|
| S12 | §15.3 `danger`, FS-03 | Yuck drop: the model fly only turns away or wipes its antennae; no flinch, pain pose, shaking, scream or harsh buzz, no red flash. Soft comic sound at UI volume. String test also bans "hurt", "pain", "punish", "zap", «больно», «наказ». | MED |
| S13 | §15.5 fallback | If the bitter claim had failed, the child still gets a non-shock stimulus; `dangerHit` stays out until its claim is verified. (Resolved: science-gate verified it.) | MED |
| S14 | §15.2.5, FS-01 | Natural stop at the end of a stage too: no auto-start, no countdown, no "Next lesson!"; no "new!" dot or badge on the pet panel for tint/shell; `lvl3`/`lvl4` said once, in the lab. FS-01 checks the HUD and the pet panel. | MED |
| S15 | §15.4 Careful, FS-08 | "Behind the helmet" moves toward the camera (S3). Ease ≥ 0.3 s, keep out of the camera's near zone, ≤ ~10 % of the screen (or tuck to the side / under). Hysteresis must not flip-flop; test at most 1 tuck per 3 s. | MED |
| S16 | §15.3 `brake` ribbon, FS-09 | Kenyon-cell dots: update ≤ 3 Hz, low contrast under Calm lights, never the whole field on/off at once (WCAG 2.3.1). Same for the PPL1 purple step. | MED |
| S17 | §15.4 Sniff, FS-08 | Local pet only, pose never sent, off when the 🎯 marker is hidden (key O) or not drawn; inherits `pickObjective`. Unit tests. | LOW |
| S18 | §15.2.6, §9 | Only stage ids go to the server; tap spot, T-maze choices, counts, brake results stay on the device, out of metrics. FP-12 extended. | LOW |
| S19 | §15.4 looks | Never show a level number, rank or "who has the coat" list next to other players. Keep L2 "hide others' pets" for the next slice. | LOW |

## Later
- `carefulWhy`: if ux5-gate sees fear on Saturday, change "hides" to "stays close to you".
- Confirm Molly's help after 2 misses makes the `danger` 4/6 pass reachable.
