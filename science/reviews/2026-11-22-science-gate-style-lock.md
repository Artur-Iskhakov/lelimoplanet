# Science-gate review — STYLE_LOCK [SG] items (2026-11-22)

Copied by the main session from the science-gate agent's verdict (gate agents cannot write files). Hosts not reachable from the session: Wiley, journals.biologists.com, ento.csiro.au — some primary papers seen as abstracts only.

## Summary
| # | Question | Verdict |
|---|---|---|
| 1 | Fly exhibit anatomy / haltere size | **FIX**: haltere knob ~2× too thick (knob ≈0.4 of eye diameter); rest mostly OK. Exhibit = adult female (thin bands, no sex combs). |
| 2 | Scale card 3 mm vs 2.5 mm | **FIX**: card says "Real fruit fly: about 2.5 mm long" + mm ruler. Registry entry **pending a primary source** (blocks merge of that entry). |
| 3 | Green plants in open air (O₂ 0 %) | **WRONG as drawn**: keep the rule (greenery only in greenhouse / atrium / sealed planters). Optional later: microbial crusts (cyanobacteria) — Artur/Lev decision. |
| 4 | Blue sky over red ground | **OK as FICTION** with stated reason: ~1 bar, clear, N₂-rich air, little dust/haze → Rayleigh blue; red ground = iron-oxide dust. |
| 5 | Other | arena fly legs dark (WRONG, must be tan), bands too thick, no halteres/claws; spec line 99 half wrong (arista exists); CO₂ pad must be on the microscope stage; moon/ring lit from the sun side; GAME_DESIGN Stage 1 "moss" must be in a greenhouse. |

## Rule texts for STYLE_LOCK

**§Molly Lab — giant fly exhibit (replaces haltere/anatomy sentences):**
> **Giant fly exhibit = adult female *D. melanogaster*** (thin bands to the tip, no sex combs). Anatomy (S8): brick-red compound eyes covering most of the head side, facet normal map; 3 small ocelli on the vertex (optional at slice LOD); short antennae with a **feathery (branched) arista**; proboscis; **exactly two wings**, clear, folded flat over the abdomen at rest and reaching past its tip (a raised "display" pose is allowed), venation = long veins L1–L5 plus 2 cross-veins, no extra cells; **halteres**: one each side, attached to the hind thorax **just behind and below the wing base**, pale whitish-yellow, total length about **1/5 of wing length**, knob diameter **no more than 1/4 of compound-eye height** (parameter `haltereScale`, default per this rule); six legs, **same tan colour as the body**, each with 5 tarsal segments ending in **2 small claws** (and pads); black bristles, a few large ones on the thorax and scutellum (not a random fur); abdomen tan with a **thin** dark band at the rear edge of each tergite (not wasp stripes). Thorax may be a shade darker tan than the abdomen.

**§Molly Lab — scale card:**
> Real-size card next to the case: "Real fruit fly: about 2.5 mm long" with a millimetre ruler and a 2.5 mm fly silhouette on it (value from registry `neuro-arena-scale`). The "3 mm" in the reference sheet is not used.

**§Molly Lab — CO₂ pad:** "CO₂ pad on the microscope stage with sleeping flies on it; hose to the CO₂ line."

**§Neuro Lab — arena fly:**
> Arena fly follows the §Molly Lab exhibit anatomy at arena LOD: halteres (same proportions), feathery arista, tan legs with 2 claws per leg, thin rear-edge tergite bands, about 2.5 mm long in world units (1 unit = 1 mm), 5 mm scale bar visible.

Code facts (`client/src/neuro/flyView.ts`): arista exists (l.138, plain rod → make feathery); halteres and claws missing; legs use `dark` 0x2c2724 (l.160–162) → use `chitin`; `stripeTex` bands 7 % (l.50) → 3–4 % on the rear edge; scale 1 unit = 1 mm, length ~2.5 (l.165) OK. These go to VS-14 (build frozen this week).

**§Plaza — plants (replaces "Outdoor plants"):**
> **Plants:** no leafy plants, grasses, shrubs or cacti in open air (O₂ 0 %, little CO₂: roots and seeds need O₂; registry `plaza-no-outdoor-plants`). Greenery only inside the greenhouse wing, the Institute atrium, or **sealed transparent planters** (visible seals and a small pipe/valve). Optional later (Artur/Lev decision): flat dark blue-green microbial crust patches on damp ground near water/ice, labelled "pioneer microbes" (registry `plaza-pioneer-crust`). Outdoor plants may appear only as Planet Readiness passes the Oxygen stage (a future feature, not in the slice).

Noon reference needs a FIX for production: remove cacti/sprouts on the regolith; the pot near the greenhouse goes into a sealed planter or inside the glass.

**§Plaza — sky (replaces "Blue day sky"):**
> **Sky:** blue noon sky (`#8DB9DE` → `#E8D9CC`) is justified by registry `plaza-sky-blue`: thick (about Earth-pressure), clear, nitrogen-rich air with no haze and little dust, so molecules scatter blue light (Rayleigh). Sunset: orange/gold low near the sun and horizon (as the palette). Twilight zenith slightly paler than Earth's (no ozone). Red ground = iron-oxide (rust) dust, as on Mars. Dust storms (future weather) turn the sky butterscotch, Mars-like; not in the slice.

**§Plaza — [GS]:** "moon and ringed planet lit from the same side as the sun." Night sky `#0A1230` OK.

## Registry drafts (to add after re-gate of v2)
```json
{"id":"neuro-fly-anatomy","claim":"The fruit fly has red compound eyes, a feathery arista on each antenna, two wings, two halteres (tiny balance knobs instead of hind wings), six tan legs with claws, and thin dark bands on the abdomen (females).","label":"REAL","source":"Roch & Akam 2000 Development 127:97 (haltere vs wing cells); Crickmore & Mann 2006 Development 133:4495; Kopp et al. / Wittkopp et al. on abdominal pigmentation; Chyb & Gompel 2013 Atlas of Drosophila Morphology (to be checked by a human)","simplification":"Shown giant; bristle count reduced; haltere proportion is estimated (length about 1/5 of the wing), not measured","fiction_justification":null}
```
```json
{"id":"neuro-arena-scale","claim":"A real adult fruit fly (female) is about 2.5 mm long; males are a bit smaller.","label":"REAL","source":"PENDING primary: Patterson et al. 1943 (cited by Animal Diversity Web) or Chyb & Gompel 2013 Atlas of Drosophila Morphology scale bars; secondary: Animal Diversity Web; PMC10726225 (males smaller than females)","simplification":"One rounded value; real size varies with food, temperature and sex (about 2–3 mm)","fiction_justification":null}
```
```json
{"id":"plaza-no-outdoor-plants","claim":"Plants cannot grow in the open air of the plaza: there is no oxygen for their roots and seeds, and little CO2, so they grow only in sealed greenhouses.","label":"FICTION","source":"Academia.edu review 'Terraforming Mars: plant growth in low O2' (root pO2 ~20–100 mbar); NASA NTRS 20040090136; Hypobaria and hypoxia lettuce study (ScienceDirect S0304423809002490)","simplification":"Real plant biology; the planet's air is invented","fiction_justification":"Planet air is mostly nitrogen with 0 % O2 and low CO2 (see plaza-sky-blue); plant roots and seeds need O2 for respiration, so open-air plants would die; greenhouses supply O2, CO2 (from the Habitat), water and warmth."}
```
```json
{"id":"plaza-pioneer-crust","claim":"Tiny blue-green microbes (cyanobacteria) can live without oxygen in the air and make oxygen from light, water and CO2; they made Earth's oxygen long ago.","label":"REAL","source":"Schirrmeister et al. 2015 (PMC4755140); Olejarz et al. 2021 (PMC8238953)","simplification":"Their timing on Earth is debated; on the game planet they are placed by colonists","fiction_justification":"Only if Artur/Lev choose to add the asset."}
```
```json
{"id":"plaza-sky-blue","claim":"The planet's sky is blue because its air is thick and clear: air molecules scatter blue light more than red (Rayleigh scattering). The air is mostly nitrogen with no oxygen, so you still need a suit.","label":"FICTION","source":"NASA SVS 11875 / JPL PIA19400 (Mars: dust makes a butterscotch sky, dust-free Mars air would be blue); webexhibits Causes of Color 14C; Rayleigh 1/λ^4 and Bodhaine et al. 1999 (optical depth ∝ surface pressure); Britannica Titan (thick N2 air on a small world)","simplification":"Twilight colours ignore the missing ozone layer beyond a paler zenith","fiction_justification":"Physical difference from Mars: about 1 bar of mostly N2 instead of 0.006 bar CO2, with little dust or haze in the air, so Rayleigh scattering dominates and the day sky is blue; O2 = 0 % and CO2 is low, so air is not breathable and plants need greenhouses. Red ground is iron-oxide dust, as on Mars."}
```

## Still open (human)
- Primary measured adult body length (Patterson 1943 or Chyb & Gompel atlas page) and a measured haltere/wing ratio.
- Mars O₂ figure (NASA Mars Fact Sheet) not verified.
- GAME_DESIGN.md l.25 Stage 1 "plant home-planet moss" → moss in greenhouse / sealed planter (text issue, learning-science-designer).
