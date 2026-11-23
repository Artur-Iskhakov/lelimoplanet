# Science-gate review — 7 task-3.2 drafts + spec §4 (2026-11-23)

Copied by the main session from the science-gate agent's verdict. WebFetch could not reach nature.com, par.nsf.gov (abstracts / secondary summaries only).

## Verdict: PASS WITH FIXES, no veto (5 FIX, 2 OK)

### 1. neuro-flywire-citizen-proofreaders — FIX
Primary: Kim et al. 2014 Nature 509:331 (EyeWire); Dorkenwald 2022 Nat Methods 19:119 (FlyWire). Seung senior author on both; EyeWire staff are FlyWire 2024 authors. "Took inspiration from EyeWire" = Princeton news 2024-10-02, not a paper.
- claim → "The brain in the Neuro Lab was traced by AI and then checked by scientists and by volunteer citizen scientists online (FlyWire). FlyWire was made by the same science team as EyeWire, an earlier online game where players traced nerve cells in a mouse's eye (retina)."
- simplification: replace the "'Grew out of' = …" sentence with "Lineage: Seung is senior author of both Kim 2014 and Dorkenwald 2024; EyeWire staff are FlyWire authors; 'took inspiration from EyeWire' is from Princeton news 2024-10-02, not a paper sentence."
- needs_human_review stays true.

### 2. lab-fly-lab-equipment — FIX (minor)
BDSC page checked (9 days egg→adult at 25 °C, tight plugs, mass transfer). CO₂ = anaesthesia, not sleep.
- claim → "…a CO2 pad that knocks flies out so they keep still while you sort them (they wake up a few minutes after they leave the pad)…"
- simplification: add "Petri dishes and fume hood are general lab equipment shown as set dressing, not claimed as fly-specific."
- then needs_human_review → false.

### 3. hero-sealed-suit-outdoors — FIX
Frog: in 0 % O₂, O₂ would diffuse OUT of skin capillaries (Feder & Burggren 1985) → whole-body seal. Bee: breathes only through spiracles (Harrison 2013; Bailey 1954). ~1 bar → gas-tight, no pressure suit. Mammals/birds: an O₂ mask would suffice for breathing; **UV is the sound reason for full suits**: no O₂ → no ozone → UV-B/UV-C at ground (Cockell et al. 2000 Icarus 146:343: Mars surface DNA-weighted UV ~1000× Earth). Cold (conflicts with seasons), dust (conflicts with plaza-sky-blue), planetary protection (policy, conflicts with colonisation lore): rejected.
- claim → "Heroes wear sealed suits outdoors because the plaza air has no oxygen: it is mostly nitrogen. Every breath needs oxygen, so the suit brings its own. No oxygen also means no ozone layer, so the sun's strong UV light reaches the ground and burns skin and eyes much faster than on Earth. A frog breathes through its skin too, and a bee breathes only through small holes along its body, so their whole suit must be sealed, not only the helmet."
- source_title: add "Cockell C.S. et al. (2000) The ultraviolet environment of Mars: biological implications past, present, and future. Icarus 146:343-359; Bailey L. (1954) (honeybee thoracic spiracle ventilation; cited via J Exp Biol)."
- fiction_justification: append "Second consequence of O2 = 0 %: no O2 → no ozone (O3 forms from O2), so UV-B/UV-C reach the ground; all suited heroes need covered skin and a UV-filter visor. In O2-free air frog skin would lose O2 from the blood outward, so the frog suit must cover all skin."
- simplification: replace the "open for Artur and Lev" sentence with "UV is the stated reason for full suits on human, red panda and flamingo (pending Artur/Lev confirmation)." Note the 1000× figure is for Mars (0.006 bar CO₂); 1 bar N₂ scatters more UV, so the plaza value is lower but still far above Earth's; not quantified.
- needs_human_review stays true until Artur picks the reason.

### 4. habitat-breathable-air — OK (one simplification fix)
ISS OGS electrolyses water (NASA ECLSS). Replace "keep nitrogen out and oxygen in" with "the building keeps its oxygen-rich air in; outside N2 is harmless and can even be used to top up indoor air. The airlock flushes out the O2-free outside air before the inner door opens." Optional: H₂ by-product vented or reused (Sabatier); CO₂ removal needed but not shown. Then needs_human_review → false.

### 5. sky-ringed-planet-fixed — FIX
Tidally locked moon → giant at fixed azimuth/height (small libration). Precedent: Iapetus, ~15.5° orbit inclination, sees rings open (JPL PIA08387). A 20° tilt cannot stay fixed: over one orbit (= one local day) rings open +20°, edge-on, −20°, edge-on. **Phase locked to time of day: crescent near local noon, nearly full at local midnight** (exception: giant low near horizon with sun high opposite → thick crescent/half at noon). Iapetus-like distance → giant ~1.9° (~4 full Moons); a huge disc implies a close, equatorial orbit (rings edge-on). Small ringless moon moves and phases on its own period.
- simplification (replace): "Simplifications: ring tilt fixed (really ±20° and edge-on twice per orbit); no libration; day length 8 min instead of one orbit (days or weeks); giant drawn larger than a 20°-inclined orbit would allow; no solar eclipses by the giant; small moon fixed if it is fixed in code."
- fiction_justification: add "Real precedent: Iapetus (Saturn), tidally locked, orbit ~15.5° to Saturn's equator, sees the rings open (JPL PIA08387). Consequence: the giant's phase follows the time of day — crescent near noon, nearly full at night."
- source_title: add JPL PIA08387.
- STYLE_LOCK §Plaza night rule: add "and mostly full"; a fully lit giant at noon is WRONG.

### 6. hero-animal-astronauts — OK (FICTION, not GAME_RULE)
No-source FICTION acceptable (ART_DIRECTION §4 bullet 3, cartoon form). Optional fiction_justification: "Exempt under ART_DIRECTION §4 bullet 3 (cartoon form); never shown as science; the suit physics (hero-sealed-suit-outdoors) is the science." Open for Lev: Barbara has 4 limbs (real bee: 6 legs, 4 wings).

### 7. neuro-saved-fly-memory — FIX
GAME_RULE correct. Shock one session: mostly fades within a day (Tully & Quinn 1985). Spaced shock training: LTM ≥ 7 days (Tully et al. 1994). Sugar one session: hungry fly remembers for days (Krashes & Waddell 2008 J Neurosci 28:3103, PMC2516741). Neuro Lab has both treat and danger goals (experiments.ts l.19–20).
- simplification: "One 'danger' (shock) session: memory mostly fades within a day (Tully & Quinn 1985). One 'treat' (sugar) session: a hungry fly can remember for a few days (Krashes & Waddell 2008, J Neurosci 28:3103, doi 10.1523/JNEUROSCI.5333-07.2008). Spaced repeated shock training: at least 7 days (Tully et al. 1994). One lesson lasting a week is not shown in real flies."
- Why card EN: "A real fly forgets a one-time 'danger' lesson in about a day, and a 'treat' lesson in a few days. Your saved fly is paused, like a photo." RU: «Настоящая мушка забывает урок „опасно“ примерно за день, а урок „вкусно“ — за несколько дней. Твоя сохранённая мушка на паузе, как фото.»
- Verify the DOI before merge (from memory).
- Also neuro-fact-one-trial-learning: "fades within about a day" → "mostly fades within about a day".

## Spec §4 fixes (`docs/specs/vertical-slice.md`)
All 67 ids exist; labels match.
- S9: "(FlyWire, which grew out of the EyeWire game)" → "(FlyWire, made by the same team as the EyeWire game)".
- S11: add "no O₂ also means no ozone layer, so strong UV reaches the ground (covered skin, UV visor)"; "bees through spiracles along the body" → "bees breathe only through spiracles along the body".
- S12: optional "keeps its oxygen-rich air in".
- S13: add "the giant's phase follows the time of day (crescent near noon, nearly full at night); real precedent Iapetus"; add "ring tilt fixed = simplification". [GS] check (spec ~l.78, STYLE_LOCK §Plaza) → "nearly full at night, not full at noon".
- S17: parenthetical → "(a real fly forgets a one-time 'danger' lesson in about a day and a 'treat' lesson in a few days)"; add REAL id `neuro-fact-one-trial-learning`.

## Questions for Artur / Lev (gate recommendations)
1. Why full suits for human, red panda, flamingo: A) UV (no O₂ → no ozone) — recommended; B) cold; C) dust; D) planetary protection.
2. World lore (S13): A) we are a tidally locked moon of a ringed giant (like Iapetus), giant phase follows time of day — recommended; B) we are a planet and the giant is a neighbour that rises and sets (breaks the fixed-position rule).
3. Heroes-animals (S14): log in DECISIONS "heroes are Lev's cartoon characters; their form and speech are not presented as science; §4 applies to the world and suit physics" — recommended yes. Barbara: A) keep 4 limbs + Why-line "a real bee has 6 legs and 4 wings" (slice) — recommended; B) add middle legs (production).
4. Saved fly (S17): A) keep "paused like a photo" (GAME_RULE) with the fixed card — recommended; B) realistic forgetting between Saturdays (punishes the weekly rhythm).
