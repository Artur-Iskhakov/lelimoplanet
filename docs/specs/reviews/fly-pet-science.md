# science-gate review: `docs/specs/fly-pet.md` (draft 2026-12-18)

Reviewer: science-gate (Opus). Scope hardest on the MVP: stages `jump`, `drive`, `blue`, release, pet on the plaza, level 2. Spec not edited. (Saved by the producer: the gate had no write tool. `elifesciences.org` was not reachable, so Rayshubskiy 2025 and Aso 2014 were checked from abstracts, legends and public peer reviews only.)

## Verdict: PASS WITH FIXES (no veto)
The biology of the three MVP stages is real and well sourced. Problems: stage 2 wording turns correlation into causation; stage 3 shows a REAL label on a reward rule our model only assumes; the pet fiction argues from size instead of oxygen and invites "a brain can be copied into a robot" (risk R1).

**Pet lore (Q1): only option A (robot fly) passes. Option C ("just a big fly") would be VETOED under ART_DIRECTION §4** (fiction must be justified by a stated physical / chemical / biological change: the plaza air has 0 % O₂, a real fly breathes through spiracles over its whole body and cannot be suit-sealed).

## Per-row verdicts (spec §10)
| # | Statement (short) | Verdict |
|---|---|---|
| 1 | Shadow → jump, a reflex | PASS (add Card & Dickinson 2008 to the simplification) |
| 2 | Switch a cell on with light | PASS |
| 3 | "Switch one on and the fly walks, turns or backs up" | **FIX** (§A) |
| 4 | "The body moves from how fast these cells fire" | PASS (keep on the wire-pad screen) |
| 5 | One tap = one second of light | PASS, new id |
| 6-8, 10-12, 16, 17 | Blue smell, treat, mushroom body, count line, threshold, practice vote, saved fly, game rules | PASS (11, 17 new ids) |
| 9 | "The lines that were busy got weaker. That is a memory." | **FIX** (§C) |
| 13 | Repeated lessons with rests | **FIX** (§E) |
| 14 | Size → robot fly | **FIX** (§D) |
| 15 | Brain model runs only in the lab | **FIX** wording (§F) |
| later | taste, danger, grooming, APL, halteres | PASS (halteres verified: Dickinson 1999, Phil Trans R Soc B 354:903-916, doi 10.1098/rstb.1999.0442) |

## Required fixes
**A. Stage `drive`.** MDN: clean causation (Bidaye et al. 2014 Science 344:97, doi 10.1126/science.1249964). P9 (DNp09): forward walking **with an ipsilateral turn**, state-dependent running or freezing (Bidaye et al. 2020 Neuron 108:469, doi 10.1016/j.neuron.2020.07.032; Zacarias et al. 2018 Nat Commun 9:3697, doi 10.1038/s41467-018-05875-1). DNa02: firing predicts steering; activation effects subtle (Rayshubskiy et al. 2025 eLife, doi 10.7554/eLife.102230). Kid lines: intro "These are real command cells. Scientists can switch them on with light." ▲ "Both P9 cells on: a real fly walks forward." (▲ drives P9 left and right together). ◀/▶ "DNa02 cells help a real fly steer left or right." ▼ "MDN on: a real fly walks backwards. Moonwalk!" Always visible: "Real cells, real jobs. Our model moves the legs." Body map: ▲/▼ light all six legs, ◀/▶ a whole-body turn (never "legs on that side move").
**B. Registry.** Amend `neuro-walk-turn-backup-neurons` (Bidaye 2020, Zacarias 2018, Rayshubskiy 2025; `needs_human_review: true` until a human reads eLife 102230 Fig. 2). Add Card & Dickinson 2008 (Curr Biol 18:1300, doi 10.1016/j.cub.2008.07.094) to `neuro-giant-fiber-escape-reflex`.
**C. Stage `blue`.** "In our model the busy lines got weaker. That is a memory." with the 🧮 model badge. Grown-ups fold: "Scientists measured this weakening mostly for 'danger' lessons (Hige et al. 2015). For 'treat' lessons our model uses the same rule." Keep the review flag on `neuro-dopamine-weakens-kc-mbon`.
**D. Pet fiction (robot fly).** Spoken: "A real fruit fly is tiny: 2 to 3 mm. And it needs oxygen." / "Out here there is none. So a robot fly comes instead." "?" chip: "The robot is made big so you can see it. It is a machine: no brain inside. It copies the tricks you taught." `flypet-robot-body` = FICTION; justification: plaza air O₂ = 0 % (`plaza-sky-blue`); a 2-3 mm fly exchanges gas through spiracles (Harrison et al. 2013 Physiology 28:18, doi 10.1152/physiol.00043.2012) and cannot live or be sealed outdoors, so the companion is a machine with no living tissue and no brain; body plan copies `neuro-fly-anatomy` (red eyes, two wings, two halteres, six legs); drawn ~0.3 m, ~120× life size, a scale choice like `neuro-arena-scale`. Size: Pratt et al. 2024 Curr Biol, doi 10.1016/j.cub.2024.08.006.
**E. Level 2.** REAL: "Real flies remember a lesson longer when it is repeated after a rest." (Tully et al. 1994 Cell 79:35, doi 10.1016/0092-8674(94)90398-0). GAME_RULE beside it: "In our game one more lesson is enough for level 2."
**F. Field honesty.** "The thinking fly lives in the lab. Out here the robot plays its tricks." Grown-ups: "The brain model (about 33 MB) runs only in the Neuro Lab tab. On the plaza the pet follows simple game rules, so your laptop stays fast. Nothing about the pet comes from the brain model while you play."
**G.** Ribbon: one badge per step (🔬 cells, 🧮 body). **H.** Nothing on the plaza badged 🔬: Startle, Moonwalk, bands, antenna light, level are GAME_RULE; field Moonwalk = a backward walk (or a loop tied to nothing on screen); Startle is not called a reflex.

## New claim ids
MVP: `flypet-wire-pad-rule` (GAME_RULE), `flypet-stage-threshold` (GAME_RULE; P(X ≥ 4 | 6, 0.5) = 22/64 ≈ 34 %), `flypet-spaced-practice` (REAL, Tully 1994), `flypet-robot-body` (FICTION, §D), `flypet-field-rules` (GAME_RULE), `flypet-levels` (GAME_RULE). Later: `neuro-haltere-balance` (REAL, Dickinson 1999). Amend: `neuro-walk-turn-backup-neurons`, `neuro-dopamine-weakens-kc-mbon`, `neuro-giant-fiber-escape-reflex`, `neuro-saved-fly-memory` (`where` += `neuro.save.pet`), `neuro-arena-scale` (cross-reference the pet's scale).
