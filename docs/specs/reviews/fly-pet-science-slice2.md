# science-gate review: `docs/specs/fly-pet.md` §15 Slice 2 (2026-12-21)

Reviewer: science-gate (Opus). (Saved by the producer: the gate has no write tool.) Primary sources checked in PMC full text: PMC4131107 (Das et al. 2014), PMC4397596 (Kirkhart & Scott 2015). Code checked: `client/src/neuro/circuits.ts` (SUGAR), `world.ts:484-534`, `experiments.ts:342`.

## Verdict: PASS WITH FIXES (no veto)
The "yuck" (bitter) danger lesson is supported. Fixes: the Kirkhart & Scott citation in the draft was wrong (35:15396 → 35:5950); the sugar stage must match the model (mouth sugar cells; success on MN9 feeding, not contact); several lines were stronger than their claims.

## (a) Bitter taste → PPL1 → avoid learning: SUPPORTED, REAL
- Das G. et al. (2014) Drosophila learn opposing components of a compound food stimulus. Curr Biol 24:1723-1730, doi 10.1016/j.cub.2014.05.078. Odour + bitter (DEET or quinine in sugar) gives an aversive odour memory; Gr66a bitter-cell activation is enough; needs MB-MP1 (PPL1).
- Kirkhart C. & Scott K. (2015) Gustatory learning and processing in the Drosophila mushroom bodies. J Neurosci 35:5950-5958, doi 10.1523/JNEUROSCI.3930-14.2015. PPL1 (MP1, V1) respond to bitter on the proboscis, not sugar; their test was taste-taste.

## Per-row verdicts
PASS: sugarStart, groomStart, dangerStart, dangerResult, brakeRow, lvl4, carefulWhy, sugarSmell, groomReal, brakeReal, dangerCells.
FIX (wording now in spec §15.5): sugarTaste (B1), sugarModel (B2), dangerHit (A1), dangerFold (A2, "mild" dropped: Tully & Quinn used 60 V; do not name DEET on screen), brakeStart (C1), brakeOff (C2: "harder to tell apart", not "look alike"; Lin et al. 2014 found impaired discrimination, not identity), brakeSame (C3), lvl3 (E1), sniffWhy (D1).

## Other required fixes
- A3: `danger` ribbon step 3 (PPL1) badge 🧮 only (glow comes from the learning layer, `neuro-ppl1-model-note`).
- B1: ribbon step 3 = "mouth touches sugar" 🔬; success on `ateSugar` (MN9 feeding, `feed > 0.5`); speak `sugarTaste` only after the `motor.mn9` event.
- C3: when the counts differ by 2+, no line says the brake "helped" or "caused" it (6 vs 6 choices is mostly noise).
- C4: `brake` dot count badge 🧮 only.
- (d) Field skills: PASS as GAME_RULE, no 🔬. "Sharp nose" may stay as a name; no string may say the pet smells better. Tidy is a game animation, never "reflex".

## Registry
New `flypet-bitter-ppl1` (REAL, needs_human_review true). `where` updates: `neuro-sugar-taste-mn9-feeding` (+ mouth-cells note), `neuro-tmaze-performance-index`, `neuro-vinegar-attraction-dm5`, `neuro-apl-off-similar-smells` (+ "harder to tell apart" wording), and every claim id used in §15.5 gets its `flySchoolText.ts#<id>`.
