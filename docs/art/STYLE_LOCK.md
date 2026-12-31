# STYLE_LOCK: vertical slice (Finn, Barbara, Molly, plaza, Molly Institute, Neuro Lab)

Status: **draft v0.2**, art-director, 2026-11-22 (week tasks 2.1 + 2.2). v0.2 applies the science-gate ruling on the [SG] items (`science/reviews/2026-11-22-science-gate-style-lock.md`): fly exhibit and arena fly anatomy, scale card, CO₂ pad, plaza plants, sky, moon/ring lighting. Next: gap images run (2.3, Tue), accept + finalize (2.4, Wed), Artur approves the hero faces (2.5, Thu).
Artur's decisions already reflected (spec §10, 2026-11-22): **Q1 = b** (Institute = 3D interior view on entry: lab, fly exhibit, 3D Molly at her microscope; **no player avatar inside**, so no indoor hero models in the slice). **Q2 = a** (hero fallback: 2 tech-artist sessions per hero; without art-director ACCEPT, the improved CC0 Quaternius base is the slice final, so every hero checklist box marked **(both)** must be achievable on that base).
Scope: the slice only (`docs/ops/DECISIONS.md` 2026-11-22). Fernando, Rae, the kids, the robot, biomes and the other 7 lab wings are **not locked here**; their sheets are listed only where they serve as a construction reference (for example Rae's sealed tail sleeve).
Sources of truth: `docs/art/ART_DIRECTION.md` (**AD** §1–§5), art bible rules **R1–R5** in `docs/art/ART_critique.md`, verdicts in `docs/art/concepts/PROVENANCE.md`. If this file and AD disagree, AD wins and this file gets fixed.

## How to use this file
- **Tech-artist:** model only from the files listed as *Approved references* of an element, and only the named panels. Hex values are sampled by eye from the references; re-sample with a colour picker on the approved file and correct this file in the same PR if a value is off by more than a shade.
- **Golden-screenshot review (art-director):** a golden is ACCEPT only when every box of the element's *Final-quality checklist* is ticked. Tags: **[GS]** golden screenshot / turntable review, **[VT]** vitest asset-budget check, **[PW]** Playwright, **[SAT]** Saturday playtest observation, **[SG]** science-gate.
- **Gemini:** new images come only from the approved references named in `art/queue.yaml`, never from an earlier generation that is not ACCEPT.

### Section names (match the placeholders in `docs/specs/vertical-slice.md`)
| Spec placeholder | Section here |
|---|---|
| STYLE_LOCK §Plaza | [§Plaza](#plaza) |
| STYLE_LOCK §Institute | [§Institute](#institute) (exterior + hub UI) |
| STYLE_LOCK §Molly Lab | [§Molly Lab](#molly-lab) (interior + giant fly exhibit) |
| STYLE_LOCK §Neuro Lab | [§Neuro Lab](#neuro-lab) |
| STYLE_LOCK §Finn | [§Finn](#finn) |
| (spec §5.5 Barbara, §5.2 Molly) | [§Barbara](#barbara), [§Molly](#molly) |
| "budget proposal until STYLE_LOCK sets it" (spec §5.4, §11.4) | [§Budgets](#budgets) |

## Status per element
**LOCKED** = references and rules complete, build may start. **DRAFT** = references missing (queue item named). **BLOCKED** = waits for Artur (or a gate).

| Element | Status | What is missing | Unblocks when |
|---|---|---|---|
| §Finn | **LOCKED** (Artur approved 2026-11-23, task 2.5) | Nothing visual (own model and Quaternius fallback rules both defined). Emotion display decided (Artur 2026-11-23): two channels, see [§Emotion display](#emotion-display-all-heroes). | Artur's OK on Thursday → LOCKED |
| §Barbara | **LOCKED** (Artur approved 2026-11-23, task 2.5; sealed collars confirmed) | Canon since 2026-11-23 (Artur): `02_turn_barbara` + `03_emotions_barbara`. Sealed collars are a 3D rule, no regeneration (`turn-barbara-v2`, `emo-barbara-v2` cancelled). | Artur's OK on the face (Thu) |
| §Molly | **LOCKED** (Artur approved 2026-11-23, task 2.5: `round4/03_molly_turn_v2.jpg`, crew clothes + lab coat, safety goggles on the head kept) | 3D-ready sheet in indoor crew clothes (`molly-turn-v2`, new); she is built in 3D (Q1 = b) | ACCEPT (Wed) + outfit decided 23.11 (crew clothes + lab coat); face must match canon |
| §Plaza | **LOCKED** (2026-11-23) | Noon, night and sunset references exist. Production FIXes (3D rules, no regeneration): no plants outside glass or sealed planters, no letters on signs, ring phase and side by the 3D rule. | Modelling may start |
| §Institute | **LOCKED** (2026-11-23) | Exterior reference `06_institute_exterior_v1` ACCEPT with 3D fixes (massing follows the noon plaza building; the concept is late afternoon, not noon — light and sky bodies by the §Plaza 3D rules). | Modelling may start |
| §Molly Lab | **LOCKED** (room, entry view, Q1 = b, CO₂ pad on the microscope stage). Giant fly exhibit: **LOCKED; primary source in registry (Pratt et al. 2024); human check of Methods pending** | Exhibit rules set by [SG] (2026-11-22); `04_fly_exhibit_v2.jpg` now FIX (haltere knob, "3 mm" card), the rule text overrides the sheet. Registry entry `neuro-arena-scale` now has a primary source (Pratt et al. 2024); a human check of its Methods is pending. Molly herself: see §Molly. | Modelling may start now; the scale card ships only after `neuro-arena-scale` has its primary source |
| §Neuro Lab | **LOCKED** (panel look, palette, Lab-Glow rule). Arena fly: **LOCKED; primary source in registry (Pratt et al. 2024); human check of Methods pending** | Arena fly rule set by [SG]; code changes go to VS-14 (build frozen this week) | `neuro-arena-scale` primary source (for the 2.5 mm value) |

---

## §0 Global rules (every slice element)

### Style
- **Style A + clean detail** (AD §1): toy-like rounded forms, PBR, soft real light. Detail from style B only as *clean* detail: panel seams, bolts, cables, hatches, pictogram plates, tools, small props, tyre and boot tracks. **No dirt, wear, scratches, rust, soot, grime masks or edge-wear generators.** Baked AO is allowed (soft, neutral, never brown).
- **Toy vs science** (R5): heroes and buildings = toy plastic and ceramic (rounded, gloss); science objects (fly, brain, lab instruments, ringed planet) = correct proportions, more detail allowed, a real-size scale next to every enlarged specimen.
- **No outlines, no cel shading, no low-poly faceting** (AD §1). Shape is held by light and AO.
- **Lab-Glow** (holographic emissive) only on science objects (brain points, mushroom-body view, odour clouds, screens). Never on heroes, buildings or props.
- **No text in art.** Signs are pictograms. UI text lives in the UI layer (English, simple words).
- **Every fiction is justified** (AD §4): if an asset shows something Earth would not have, the reason is written next to it here and goes to `science/claims.json` via learning-science-designer (not edited from this file).

### Sealed-suit physics (AD §2, applies outdoors only)
- The helmet is **one closed shell + visor**, closed from every angle and in every animation frame. Nothing (hair, ears, antennae, tails, wings, feathers) passes through helmet or suit except inside a **purpose-built sealed sleeve or cover** joined with a visible seal ring. Construction reference: Rae's ears as shell protrusions and tail in a transparent sleeve (`round3/02_turn_rae.jpg`, ACCEPT, views 1–5 only; the silhouette row is an artefact).
- Gloves and boots are sealed to the suit (cuff rings).
- **Indoors** (Institute, Molly Lab): no suits, crew clothes, everybody wears a bottom (trousers, shorts or skirt). Reason (FICTION, justified): the Institute is a sealed habitat with an airlock and breathable air (registry `habitat-breathable-air`); outside the O₂ is not breathable yet (spec S11/S12). In the slice only Molly is indoors (Q1 = b, no player avatar inside); indoor hero versions are production work, not slice.

### Shared suit palette (Finn and Barbara)
| Role | Hex | Notes |
|---|---|---|
| Suit shell | `#ECE8E2` | warm off-white ceramic, never pure white (keeps form under bloom) |
| Seams / shade panels | `#C9C4BC` | |
| Gloves, soles, hoses | `#8C918D` | neutral grey rubber |
| Helmet glass tint | `#DCE9F2` | alpha-cutout look, 15–25 % opacity equivalent |
| Patch / badge base | `#2F5FA8` | round colony badge on the chest |
| Hero accent | per hero | ≥ 25 % of accent panels (R2), see each hero |

### Materials and shading
| Surface | Model | Roughness | Metalness | Rule |
|---|---|---|---|---|
| Suit shell, building ceramic | PBR standard | 0.35–0.5 | 0 | soft clearcoat look via roughness only, no clearcoat layer |
| Accent rubber (cuffs, piping, pads) | PBR | 0.55–0.7 | 0 | |
| Bolts, rails, frames | PBR | 0.3–0.45 | 0.8–1.0 | small, never large chrome areas |
| Helmet visor | alpha-cutout + **one** highlight sprite (R1) | — | — | **no transmission, no refraction, no physical glass**; head is a separate opaque mesh inside |
| Wing covers, antenna sleeves | same material as the visor | — | — | share the visor material (no extra material) |
| Fur (Barbara face) | normal map on a smooth mesh | 0.7–0.8 | 0 | no fur shader, no shell cards inside the helmet |
| Building glass | env-map reflection, tint, opaque backing card | 0.05–0.15 | 0 | no transmission; interior is a painted card or a dimmed proxy |
| Emissive | emissive map + bloom | — | — | at night only interactive things emit (R3) |

### Light (outdoor)
- One outdoor **CC0 HDRI** (Poly Haven) for the world instead of `RoomEnvironment`; tone-mapping choice (ACES vs AgX/Neutral) is decided by the VS-04 A/B on goldens, not here.
- One sun, warm key; sky and HDRI give the fill. No volumetric light, no SSAO; `fog` for depth.
- **One ringed planet at a fixed azimuth** (upper left of the canonical plaza view, as in `round2/01_plaza_noon_A+detail.jpg`), rings tilted 20°, plus one small ringless moon to its right. Only its lighting changes with time of day; **moon and ringed planet are lit from the same side as the sun** (at night: the side where the sun set) [GS], per [SG] 2026-11-22. **Phase follows the time of day** (we are a tidally locked moon of the giant, like Iapetus — decided 2026-11-23, option A; Lev may change): crescent near noon, nearly full at night; a fully lit giant at noon is WRONG unless it sits low on the horizon opposite a high sun [GS], per [SG] 2026-11-23 (`science/reviews/2026-11-23-science-gate-spec-drafts.md`). (Today `client/src/env.ts` sets the ring by `rotation.set(-1.2, 0.3, 0.4)`; VS-04 aligns it to this rule.)

### Silhouette test (R4, 64 px)
Render the asset as a flat black shape on white, orthographic, front and three-quarter, scaled so its height is 64 px. **Pass** = a reviewer names it correctly among the slice set (Finn, Barbara, today's capsule astronaut, Institute, Levi Shop, Toy Moon portal, landing pod) without colour. Every asset has **one unique protrusion** (hook) named in its section.

### Colour safety (R2, R3)
- Every hero/lab/odour has a shape or icon cue in addition to colour.
- Check every golden in grayscale and with a deuteranopia simulation [GS].
- Heroes and accents at full saturation; environment 20–30 % less saturated (R3).
- A hero accent must not equal the colour of the building next to it. **Known clash:** Barbara yellow vs the Energy wing yellow; mitigation in §Barbara.

---

## Emotion display (all heroes)
Decided by Artur 2026-11-23, as on the approved `round3/03_emotions_*.jpg` sheets. **Two channels, always in agreement:**
- **Primary: the face itself** seen through the clear visor (head is a separate opaque mesh inside, eyes and mouth morph targets).
- **Secondary: a small glowing glyph on the visor rim** (smile, !, ?, tear, flame), pictogram only, no letters. **Robot:** the glyph is on its face screen.
- Set per hero: happy, laugh, surprised, thinking, sad, determined/angry. Each emotion a distinct shape (U21). The flame glyph for angry may read as "hot": check at the Saturday playtest; "thinking" glove goes to the chin ring, never touches the visor.
- Budget: the glyph is the 512 emissive decal atlas (§Budgets). Glyph glow is allowed on heroes only as this decal (exception to "no Lab-Glow on heroes", art-director to confirm on the first golden).

## §Finn

**Approved by Artur 2026-11-23 (task 2.5):** face and look per `round3/02_turn_finn.jpg` views 1–4 + `round3/03_emotions_finn.jpg`; view 5 (jump, no helmet) is not used. Proportions as on the sheets (tall and slim).
**Status: BLOCKED** (Artur's face OK, task 2.5). Everything below is complete; after the OK it becomes LOCKED without more work. Emotion display: decided, see [§Emotion display](#emotion-display-all-heroes).

### Approved references
| File | Verdict | Use |
|---|---|---|
| `docs/art/concepts/round3/02_turn_finn.jpg` | FIX → **views 1–4 usable** (front, 3/4, side, back) | Body, suit, helmet, gloves, flipper boots, colours. **Crop out view 5** (jump pose without helmet, violates AD §2). |
| `docs/art/concepts/round3/03_emotions_finn.jpg` | ACCEPT | Face shapes of the 6 emotions (happy, laughing, surprised, thinking, sad, angry). Glyphs: see display decision. |
| `docs/art/concepts/round3/07_indoor_v2_with_bottoms.jpg` | ACCEPT | Not needed in the slice (Q1 = b, no avatar indoors). Kept for production: Finn indoors in a white tee with green sleeves and patch, dark shorts. |
**Do not use:** `02_hero_finn_A/B/C.jpg`, `02_hero_finn_emotions_A.jpg` (round 1, before the morphology rule), `round2/07_indoor_crew_clothes_atrium.jpg` (Finn drawn as a toad, AD §2), `round2/02_lineup_v1/v2` (pre-sealed rule), `round3/02_lineup_v3_7heroes.jpg` (REJECT).

### Palette
| Role | Hex |
|---|---|
| Accent (cuffs, knee/shoulder pads, backpack V, helmet ear discs) | `#6BAA5A` |
| Accent dark (piping, shadow side) | `#4C8A43` |
| Skin | `#8CC46E` |
| Throat / belly | `#E4E6A8` |
| Eye white / iris ring | `#EFE8C8` / `#141414` pupil |
| Mouth inside | `#E07F86` |
| Suit, gloves, glass | shared suit palette |

### Proportions (from views 1–4)
- About **4 heads tall** counting the helmet as the head (sheet views 1–4; was 3.2 before the 3D v1 review); slim and athletic, narrow waist, **a frog, not a toad** (AD §2).
- Legs about 44 % of total height (hip joint at 0.88–0.92 of height); arms reach mid-thigh. Limbs have volume as on the sheet: no stick limbs (art-director 2026-11-23, after Finn 3D v1).
- Game height stays **2.2 m** (today's `fitModel(obj, { height: 2.2 })` in `client/src/models.ts`); collision capsule unchanged.
- Face fills ≥ 40 % of the visor area in front view (R1).

### Silhouette rules (64 px hook: wide egg helmet + rounded suit + splayed webbed feet)
- Helmet is an **egg lying on its side**: width ≈ 1.1–1.2 × height; helmet width = **1.0–1.15 × shoulder width** (pad to pad), i.e. shoulders nearly as wide as the helmet, as on the approved sheet; big eyes sit at the top of the head inside it. (Changed 2026-11-23: the old "width ≥ 1.2 × height, ≥ shoulders" produced a balloon head on a stick body in 3D v1.)
- Feet are sealed **webbed flipper boots**, 3–4 round-tipped toes, foot width ≥ 2 × ankle width; toes visible in side view.
- Hands: 4 fingers with round pads (grey glove, green pads).
- Must not read as a round blob: the gap between legs and between arms and torso stays open in the idle pose.

### Do / Don't
- **Do:** green accent on both shoulders, both knees, cuffs, ankle rings, backpack V and helmet ear discs; round blue colony badge on Finn's **left** chest; chest unit centred with 2 buttons; zip line centre front; hose from chest unit to backpack on both sides.
- **Do:** keep the snout **clear of the visor glass** in every view and animation (in sheet view 3 the snout tip touches the bubble: add clearance in 3D, R1).
- **Do:** jump pose = view 1–4 suit with the helmet on (pose reference: view 5 body only, never its head).
- **Don't:** open helmet, neck gap, bare frog skin outside the suit outdoors, toad proportions (wide squat body), dirt or scuffs, glove touching the visor in "thinking" (move the hand to the chin ring).
- **Don't:** letters in emotion glyphs (the sheet shows "Q!?"); glyphs are pictograms only.

### Two build paths (Q2 = a)
- **Own model:** built from views 1–4 within 2 tech-artist sessions; must pass every box below.
- **Fallback = improved CC0 Quaternius base** (`client/public/models/astro_frog.glb`, Ultimate Space Kit): used if the own model has no art-director ACCEPT after 2 sessions. Session 1 starts with a short note in the PR: which *both paths* rules the base already meets and which need work.
- Improvements required on the fallback (all within the hero budget): (1) **closed helmet** shell + visor cutout over the head, nothing outside it; (2) **slim proportions** by scaling bones/limbs toward the 3.2-heads, legs ≥ 45 % rule (not a toad); (3) webbed flipper boots with sealed cuff rings; (4) suit recoloured to the shared palette + Finn green accent; (5) **one 1024 atlas**, ≤ 3 materials (merge the kit's flat-colour materials into the atlas); (6) **smooth shading**: the kit's faceted low-poly look is not style A, so smooth normals and, if needed, one subdivision level on head/helmet within 10k; (7) LOD1 ≤ 4k for Low.
- Allowed to stay simpler on the fallback: chest-unit details, panel seams (normal map optional), badge, hose, face detail inside the visor (eyes and mouth must still show the 6 emotions in some form once the display method is decided).

### Final-quality checklist
Boxes marked **(both)** apply to the own model and to the Quaternius fallback; the others only to the own model.
- [ ] Modelled from views 1–4 only; view 5 head not used. [GS]
- [ ] **(both)** Turntable 8 angles × 4 poses (idle, run, jump, wave): helmet closed, nothing passes through suit or helmet, snout clear of glass. [GS]
- [ ] **(both)** 64 px black silhouette identified as Finn among the slice set (front and 3/4); slim, not a toad. [GS]
- [ ] **(both)** Green accent ≥ 25 % of accent panels; passes grayscale and deuteranopia check; differs from the nearest building colour. [GS]
- [ ] **(both)** Visor = alpha-cutout + one highlight sprite, no transmission/refraction. [VT]
- [ ] **(both)** Budget per [§Budgets](#budgets) (hero row): ≤ 10k / ≤ 4k, ≤ 3 materials, one 1024 atlas. [VT]
- [ ] **(both)** Smooth shading, no visible low-poly facets at turntable distance (AD §1). [GS]
- [ ] **(both)** Clean: no dirt, wear or rust textures. [GS]
- [ ] **(both)** Neutral face slot that supports **both** emotion display options (see open decisions). [GS]
- [ ] Six emotions: face shapes match `03_emotions_finn.jpg`; the little one names ≥ 4 of 6 from a screenshot. [SAT]
- [ ] **(both)** Toy Moon hats attach to the helmet top without clipping into the visor. [PW]+[GS]
- [ ] **(both)** Artur's OK on the face recorded below (on the fallback: Artur sees the fallback turntable before it ships as final). [Artur]

---

## §Barbara

**Approved by Artur 2026-11-23 (task 2.5):** canon sheets; antennae and wings leave the suit through sealed collars in 3D (no regeneration).
**Status: ready to model** (canon, Artur 2026-11-23; his OK on the face is still the Thursday step). The approved look stays as drawn; the sealed-suit rule is met in 3D, not by regenerating the sheets.

### References
| File | Verdict | Use |
|---|---|---|
| `docs/art/concepts/round3/02_turn_barbara.jpg` | **ACCEPT — canon** | Body shape, face, suit, pouches, colours, proportions, antennae and wing shapes. Crop the silhouette row (artefact). |
| `docs/art/concepts/round3/03_emotions_barbara.jpg` | **ACCEPT — canon** | The 6 emotions (face + rim glyph, see §Emotion display). |

### 3D rule: sealed collars (keeps the approved look AND AD §2)
The sheets show antennae and wings passing through helmet and suit. In 3D keep their drawn shape, length and position, and add a **visible sealed collar / grommet ring at the base of each antenna (helmet shell) and each wing (suit back)**: antennae and wings leave the suit only through these rings (suit-colour rim + grey seal ring). No sleeve, cover or tube over the antenna or wing is required; the collar is the seal. Check at turntable 8 angles × 4 poses that no antenna or wing base is open to the helmet or suit. No regeneration needed.
| `docs/art/concepts/round3/02_turn_rae.jpg` | ACCEPT (views 1–5) | Construction reference for sealed sleeves (ears as shell protrusions, transparent tail sleeve). |
| `docs/art/concepts/round3/07_indoor_v2_with_bottoms.jpg` | ACCEPT | Not needed in the slice (Q1 = b). Kept for production: yellow hoodie, navy pleated skirt; wings free indoors (no suit). |
| `turn-barbara-v2`, `emo-barbara-v2` | cancelled 2026-11-23 | Canon sheets above are final. |
**Do not use:** `02_hero_barbara_A.jpg` (round 1), `round2/02_lineup_v1.jpg` (bee drawn as a child), `round2/07_indoor_crew_clothes_atrium.jpg` (no bottom), `round3/02_lineup_v3_7heroes.jpg`.

### Palette
| Role | Hex |
|---|---|
| Accent (piping, pads, pouches, boot toes, ear discs, backpack stripe) | `#F2B42E` |
| Accent deep (piping shadow, belt line) | `#E39A1E` |
| Face fur | `#E6B82C` |
| Crown stripe / dark fur | `#4A3626` |
| Eyes | `#2B1A14` with one white catch-light |
| Antenna (inside sleeve) | `#6E6965` |
| Wing membrane (inside cover) | `#F4F6F8` at low opacity, veins `#B9B4AC` |

### Proportions
- About **2.4 heads** tall, round pear-shaped body, short legs with chunky boots, belt pouches.
- **Height 0.8 × Finn** (≈ 1.75 m at game scale; collision capsule unchanged) (R4: Barbara shorter than Finn).
- Face fills ≥ 40 % of the visor area (R1).
- Four limbs and a cat-like nose are a character choice, not a science claim (spec S14, FICTION).

### Silhouette rules (64 px hook: two antenna sleeves + wing covers)
- **Antennae:** two antennae rising from the helmet shell, each ≥ 20 % of helmet height, slight outward curve, each leaving the shell through a visible sealed collar ring (3D rule above; an optional transparent sleeve is allowed, not required).
- **Wings:** as on the canon sheet, joined to the back of the suit through a visible sealed collar ring; in front view they extend beyond the body outline on both sides by ≥ 25 % of body width (critique §2.1: wings bigger than in round 1).
- Round body must stay round: no waist.

### Do / Don't
- **Do:** cheerful default expression (AD §2 "more cheerful"); fluffy look via normal map only.
- **Do:** wing flutter in idle (cover rotates as one piece; wing inside may move within the cover).
- **Do (colour clash):** dark crown stripe and the antenna sleeves must be visible at plaza distance, so Barbara does not dissolve next to the yellow Energy wing; keep Barbara's spawn and idle spots away from the Energy wing.
- **Don't:** antennae or wings without a visible sealed collar at the base; fur shader or shell cards; stinger; bee-children faces (round 2 v1 mistake).

### Two build paths (Q2 = a)
- **Own model:** built from the ACCEPTed `turn-barbara-v2`, reusing Finn's rig (VS-10), within 2 tech-artist sessions.
- **Fallback = improved CC0 Quaternius base** (`client/public/models/astro_bee.glb`). Required improvements (within the hero budget): (1) closed helmet shell + visor cutout; (2) **antennae moved into two sealed sleeves** on the helmet shell (two simple tapered tubes with end caps and base rings, visor material); (3) **wings inside sealed covers** with a seal ring at the back (visor material); (4) round body, height 0.8 × Finn; (5) shared suit palette + yellow accent + dark crown stripe; (6) one 1024 atlas, ≤ 3 materials; (7) smooth shading, no facets; (8) LOD1 ≤ 4k.
- Allowed to stay simpler on the fallback: pouches, chest unit, fur normal map (flat fur colour is acceptable), face detail.

### Final-quality checklist
Boxes marked **(both)** apply to the own model and to the Quaternius fallback.
- [ ] Modelled only from ACCEPTed `turn-barbara-v2` (+ allowed panels above). [GS]
- [ ] **(both)** Antennae and wings sealed in every angle and every animation frame (turntable 8 × 4 poses). [GS]
- [ ] **(both)** 64 px silhouette identified as Barbara; differs from Finn and the capsule astronaut. [GS]
- [ ] **(both)** Height 0.8 × Finn in a side-by-side render. [GS]
- [ ] **(both)** Yellow accent ≥ 25 % of accent panels; grayscale + deuteranopia check; readable next to the Energy wing. [GS]
- [ ] **(both)** Fur = normal map or flat colour; no fur shader, no shells. [VT]
- [ ] **(both)** Same visor, budget, smooth-shading, animation, all-preset, emotion-slot and hat checks as Finn. [VT]+[PW]+[SAT]
- [ ] **(both)** Artur's OK on the face recorded below. [Artur]

---

## §Molly

**Approved by Artur 2026-11-23 (task 2.5):** `docs/art/concepts/round4/03_molly_turn_v2.jpg` — face per canon `03_molly_A-from-reference.jpg`, indoor crew clothes (navy polo, skirt, leggings) + lab coat, **safety goggles on the head kept** (model as a separate mesh). The pseudo-text on the polo crest becomes an emblem without letters in 3D.
**Status: DRAFT** (no 3D-ready sheet in indoor crew clothes; `molly-turn-v2` is queued with the canon face as reference) → then **BLOCKED** on Artur (face and outfit, task 2.5). Q1 = b: Molly is built **in 3D, seated or standing at her stereo microscope** in the entry view of the Institute (VS-08). The 2D portrait/avatar stays for the hub and Neuro Lab and is re-rendered from the approved 3D/sheet.

**Outfit (decided 2026-11-23):** indoor crew clothes with bottoms (as `round3/07_indoor_v2_with_bottoms.jpg`) + a white lab coat on top; face = canon `03_molly_A-from-reference.jpg`. Max 2 generation tries: if the face is not identical, keep the current game outfit (`art/molly-sheet.jpg`) and close `molly-turn-v2`.

### References
| File | Verdict | Use |
|---|---|---|
| `docs/art/concepts/03_molly_A-from-reference.jpg` | **ACCEPT — canon (Artur 2026-11-23): the face reference** | Molly's face. Not its grey top or holographic tablet (AD §3). |
| `art/molly-sheet.jpg` (game asset, the identity source) | identity reference (not a generation of this round) | Face, hair (long blonde, two thin braids), navy headband with bow, star badge, proportions. |
| `client/public/assets/molly/molly-portrait.jpg`, `molly-avatar-256.png` | in-game | Face close-up; Neuro Lab and hub portrait. |
| `docs/art/concepts/round3/04_molly_lab_combined.jpg` | ACCEPT | Molly at work: lab coat over navy vest and white collar, safety glasses pushed up, at the stereo microscope. Face matches. |
| `molly-turn-v2` result | pending (queue, new) | 3D-ready turnaround (front, 3/4, side, back in a relaxed A-pose, neutral face, plus one pose at the microscope) in indoor crew clothes + lab coat; for Artur's choice and for modelling. |
**Do not use:** `03_molly_v0_REJECTED-no-reference.jpg` (wrong person), the grey top and holographic tablet of `03_molly_A-from-reference.jpg` (face only), the dark-haired pink-suit Molly from round 1 (critique §3).

### Palette
| Role | Hex |
|---|---|
| Hair | `#D8B888` |
| Headband, bow, vest, skirt (navy accent, critique §3: keep it large) | `#26305C` |
| Lab coat | `#F2F3F7` |
| Collar / shirt | `#FFFFFF` |
| Skin | `#F6D3C2` |
| Eyes | `#6E8FA8` |
| Star badge (emissive) | `#FFD23A` |
| Shoes | `#16181D` |

### Proportions and silhouette
- Child scientist, about **5 heads** tall (as the game sheet). In shared scenes about 1.05 × Finn's height.
- 64 px hook: long hair mass to mid-back + headband bow on top + knee-length lab coat flaring out. The navy block (vest/skirt) is the colour anchor so she does not become a white blob next to white suits (critique §3).

### Do / Don't
- **Do:** keep face, eyes, hair, bow and star badge **identical** to `art/molly-sheet.jpg`.
- **Do:** at the bench, braids behind the shoulders, safety glasses on or pushed up, hands on real instruments.
- **Do:** a real tablet with a screen if she holds one (Molly Lab = real working lab, AD §3).
- **Don't:** holographic tablet in the lab; space suit indoors; new hairstyle; dark hair or glasses-on-face variant from round 1.
- **3D build:** hair = 2–3 alpha-card strands over a solid hair mass; pleated skirt by normal map; 5 fingers, simplified knuckles (toy side of R5, closes the toy-vs-real gap from critique §3). Pose at the microscope: eyes to the eyepieces, one hand on the focus knob, one on the stage; idle loop = small breathing + an occasional look up at the player camera (no walking: she stays at the bench).
- Molly is not a playable hero, so the Q2 Quaternius fallback does not apply to her; if her 3D model gets no ACCEPT, the fallback is the approved 2D portrait as a camera-facing card at the bench (decision for the producer if it happens).

### Final-quality checklist
- [ ] Face, hair, bow and badge match the Artur-approved sheet (side-by-side check). [GS]
- [ ] Indoor clothes follow AD §2 (crew clothes per Artur's outfit choice, a bottom, comfortable closed shoes) + lab coat. [GS]
- [ ] Navy accent block visible at 64 px; silhouette identified. [GS]
- [ ] In the lab: no hologram props, real instruments in hand. [GS]
- [ ] Budget per [§Budgets](#budgets) (Molly row). [VT]
- [ ] Pose at the microscope reads in the entry view at 1280×720 (face visible, hands on the instrument). [GS]
- [ ] Artur's OK on face and outfit recorded below. [Artur]

---

## §Fernando and §Kids (canon, outside the slice; not built now)
Canon (Artur 2026-11-23), so that nobody regenerates them.

**Fernando (flamingo):** `round3/02_turn_fernando.jpg` + `round3/03_emotions_fernando.jpg`, both ACCEPT, canon. Neck tube and beak cap as drawn (do not model bird "lips", AD §4). **3D rule:** the tail feathers keep their drawn shape and leave the suit only through a visible sealed collar / grommet ring at their base on the suit back (same rule as Barbara). No regeneration.

**Kids (boy, girl):** `round3/02_turn_boy_girl_v3_same-direction.jpg` + `round3/03_emotions_boy.jpg` / `03_emotions_girl.jpg`, canon. Faces are generated characters, never real photos. Two-channel emotions as in §Emotion display.
- **Eye colour for 3D, one per kid:** boy = **blue** (turnaround v3 and the indoor sheet agree; the brown eyes on `03_emotions_boy.jpg` are the outlier). Girl = **brown** (indoor sheet and her emotions sheet agree). **Winning sheet:** the turnaround v3 for suit, proportions and the boy's eye colour; the emotions sheets for expression shapes, recoloured to the eye colour above.
- Asymmetric details (shoulder patch on the left arm): never copy from the boy's side view, which is a hand-mirrored panel; use front, 3/4 and back panels.
- The girl's face is close to the boy's: separate them in 3D by the hair bun inside the helmet, freckles and silhouette (R4), not only by colour.

## §Plaza
**Status: LOCKED** (2026-11-23). Noon is locked by `round2/01_plaza_noon_A+detail.jpg` (Artur accepted the round-2 plaza as the basis, AD §2 header); night and sunset by the round-4 images, both ACCEPT with 3D fixes (rules below the reference table). **Science-gate 2026-11-23 (round 4):** the noon image is a reference for **layout and buildings only** — its full giant at noon and open-air cacti are wrong; noon sky bodies are built from the rules below (no valid noon sky concept exists yet). `round4/06_institute_exterior_v1` is **late afternoon**, not noon.

### Sky bodies and sun — 3D build rules (science-gate 2026-11-23, `science/reviews/2026-11-23-science-gate-round4.md`)
- **Sky bodies are lit by the scene sun, never painted.** The giant planet, its rings and the small moon use a lit material driven by the same sun direction vector as the plaza DirectionalLight. Phase and lit side are computed, not baked into textures. The bright limb always faces the real sun direction, including when the sun is below the horizon at night (then the bright limb faces the horizon). [GS]
- **Giant phase follows time of day** (registry `sky-ringed-planet-fixed`): crescent near local noon, gibbous at sunrise and sunset, nearly full at night. A fully lit giant while the sun is high is WRONG. [GS]
- **Sun path:** the noon sun's azimuth is within ±30° of the giant's fixed azimuth (giant fixed upper-left in the default camera). At noon the sun's elevation is above the giant's top edge by at least one giant diameter, so the giant never eclipses the sun (simplification: no solar eclipses). Sunrise and sunset happen on the sides away from the giant. Shadows at noon fall away from the giant's side of the sky.
- **Night key light = giant-shine:** at night the main light is a soft, slightly warm-white directional light from the giant's direction (scaled by its computed lit fraction), shadows falling away from the giant. Stars stay visible. Night sky `#0A1230`.
- **Small moon:** lit by the same sun vector; its own phase period; never lit from a different side than the giant.
- **Sunset sky:** gold and orange only low near the sun and horizon. Twilight zenith slightly paler than Earth's (no ozone, registry `plaza-sky-blue`). No dust haze where the dust has settled or been filtered; over sleeping land a butterscotch haze is allowed (registry `land-dust-sky`).
- **No plants in open air, potted plants included:** no pots or planters with greenery outside the greenhouse, the atrium or **sealed** transparent planters (visible seals plus a pipe or valve). The pot at the greenhouse door (night and sunset concepts) goes inside the glass or into a sealed planter; the greenish item at the Institute base in the sunset concept is removed if it is a plant.
- **Concept-to-time labels:** `round4/06_institute_exterior_v1` = late afternoon (not noon). `round2/01_plaza_noon_A+detail` = layout and buildings only, not a noon sky reference.


### References
| File | Verdict | Use |
|---|---|---|
| `docs/art/concepts/round2/01_plaza_noon_A+detail.jpg` | ACCEPT (basis approved by Artur 22.11); **FIX for production: remove cacti/sprouts on regolith, pot into sealed planter or inside glass** ([SG] 2026-11-22) | Layout, building silhouettes, palette, clean detail level, ringed planet position, noon light. Not a reference for open-air plants. |
| `docs/art/concepts/round2/01_plaza_street_sunset.jpg` | FIX (layout) → **usable for props and sunset light only** | Rover, charger with cable coil, solar panels, tyre and boot tracks, crates, sunset colours. **Layout invalid:** it shows two Institutes with stars. |
| `docs/art/concepts/round4/01_plaza_night_v1.jpg` | **ACCEPT with 3D fixes** (2026-11-23) | Night (R3): which things glow (Institute windows + star, Levi Shop, Toy Moon portal arch with moon ball, landing pad lights, plaza edge ring), dark non-interactive wings, night palette, Toy Moon portal shape. Not for: the potted plant at the greenhouse door, the "P" road sign, ring/moon lit side. |
| `docs/art/concepts/round4/01_plaza_sunset_v2.jpg` | **ACCEPT with 3D fixes** (2026-11-23) | Sunset colours, long shadows from the right, clean props (rover, cable coil, crates, solar panels, tracks). Not for: the potted plant at the greenhouse door. |

**3D rules from the round-4 review (2026-11-23, no re-roll this week):**
- Potted plant at the greenhouse door (in night and sunset) is not built outside: the plant goes **inside the glass**, or into a sealed transparent planter with visible seals and a pipe/valve (AD §4, [SG]). Check for any small green spots on the regolith in the golden.
- **No letters on any sign or plate**, plaza-wide: the "P" road sign in the night image becomes a pictogram (a parking/rover icon).
- Ringed planet and moon: phase and lit side come from the rule in §0 (sun side; nearly full at night), not from the picture; ring position and tilt as noon.
- Light levels per time of day follow the palette above, not the image grading.
**Do not use:** `01_plaza_noon/sunset/night_A.jpg` (round 1: box buildings, planet moves between shots, every building neon at night, against critique §1 and R3), `01_plaza_noon_B-cinematic.jpg` (dirt, style B rejected), `01_plaza_noon_C-diorama.jpg` (style C rejected).

### Palette
| Role | Hex |
|---|---|
| Regolith (ground) | `#C6532B` |
| Rocks (dark side) | `#9A3E22` |
| Paths, plaza paving | `#EFCFB3`, edge `#D9B79A` |
| Sky noon zenith / horizon | `#8DB9DE` / `#E8D9CC` |
| Sky sunset zenith / horizon | `#3C5A97` / `#F7C27A` |
| Sky night zenith / horizon | `#0A1230` ([SG] OK) / `#2A2E55` (target; confirm on `plaza-night-v1`) |
| Ringed planet body / bands / ring | `#EDE3CF` / `#D9C7A6` / `#CFC6B6` |
| Solar panels | `#3D5BA8` cells, `#D9DCE2` frames |
| Lab wing colours on buildings (20–30 % muted vs UI colours in `shared/learning/labs.ts`) | energy `#E8C23C`, chemistry `#3FB5A0`, life = greenhouse glass, neuro `#E58DBE`, physics `#4FC6D6`, engineering `#EE9A3E`, space `#8C97E6`, strategy `#A88BE0` |

### Materials, light, detail
- Buildings: ceramic/plastic PBR (see §0), chamfered edges, panel seams and bolts as geometry or normal map, pictogram plates instead of signs.
- Ground: one tiling regolith material + decals for **tyre tracks and boot prints as relief only** (normal + ≤ 10 % value shift), never as dark stains.
- Props allowed (clean): rover, charger + cable, solar arrays, crates, hatches, cable trays, beacon pylons. Instance repeated props.
- Night (R3): emission only on interactive things: Institute windows and gold star, Levi Shop sign, Toy Moon portal, landing pod lights, safe-zone edge. Non-interactive wings are dark (maybe one dim navigation light each). Bloom radius narrow.
- **Plants from home:** none in open air: no leafy plants, grasses, shrubs or cacti (O₂ 0 %, little CO₂: roots and seeds need O₂; registry `plaza-no-outdoor-plants`). Greenery only inside the greenhouse wing, the Institute atrium, or **sealed transparent planters** (visible seals and a small pipe/valve). Optional later (Artur/Lev decision): flat dark blue-green microbial crust patches on damp ground near water/ice, labelled "pioneer microbes" (registry `plaza-pioneer-crust`). Native plants (registry `land-native-plants`) may grow outside the 22 m plaza ring; the ring stays bare.
  - Noon reference needs a FIX for production: remove cacti/sprouts on the regolith; the pot near the greenhouse goes into a sealed planter or inside the glass.
- **Sky:** blue noon sky (`#8DB9DE` → `#E8D9CC`) is justified by registry `plaza-sky-blue`: thick (about Earth-pressure), clear, nitrogen-rich air where the dust has settled, so molecules scatter blue light (Rayleigh). Sunset: orange/gold low near the sun and horizon (as the palette). Twilight zenith slightly paler than Earth's (no ozone). Red ground = iron-oxide (rust) dust, as on Mars. Dust over sleeping land turns the sky butterscotch, Mars-like (registry `land-dust-sky`).
- Registry entries `plaza-no-outdoor-plants`, `plaza-pioneer-crust`, `plaza-sky-blue` are drafted in the [SG] ruling; adding them to `science/claims.json` is learning-science-designer work, not this file.

### Silhouette rules (64 px)
- **Institute** = tallest building, pointed glass arch with swept glass wings + star on top.
- **Levi Shop** = small kiosk with a striped awning.
- **Landing pod** = rocket on a round pad.
- **Toy Moon portal** = ring/arch with a small moon on top (no concept yet; defined by `plaza-night-v1`).
- No two buildings share the same cap (critique §1).

### Do / Don't
- **Do:** golden star visible from every spawn point (spec §5.1); ringed planet in the same place in every shot.
- **Don't:** dirt, rust, soot, broken parts; box-shaped buildings; a second Institute; glowing crystals or neon on non-interactive buildings; rails (not in the slice).

### Final-quality checklist
- [ ] Noon, sunset, night goldens match the locked references (layout from noon). [GS]
- [ ] Ringed planet: fixed azimuth, rings 20°, only lighting changes. [PW]+[GS]
- [ ] Moon and ringed planet lit from the same side as the sun (noon, sunset, night). [GS]
- [ ] Sky colours as the palette (blue noon, orange/gold low near the sun at sunset, night `#0A1230`); no dust haze over the plaza (outside it, dust hangs over sleeping land: `docs/specs/living-land.md`). [GS]
- [ ] Night: only interactive things emit. [GS]
- [ ] Institute, Levi Shop, Toy Moon portal, landing pod each identified at 64 px. [GS]
- [ ] Tracks as relief decals; no dirt textures anywhere. [GS]
- [ ] No plants from home in open air, and nothing green inside the 22 m plaza ring (outside it: the planet's own wild plants, registry `land-native-plants`); greenery from home only in the greenhouse wing, the atrium or sealed transparent planters with visible seals and a pipe/valve. [GS]+[SG]
- [ ] Grayscale + deuteranopia check on the noon golden. [GS]
- [ ] Budgets per [§Budgets](#budgets) (plaza rows) and global budgets in the stress scene. [PW]+[VT]

---

## §Institute
**Status: LOCKED** (2026-11-23, close exterior ACCEPT with 3D fixes). Interior lives in §Molly Lab.

### References
| File | Verdict | Use |
|---|---|---|
| `docs/art/concepts/round2/01_plaza_noon_A+detail.jpg` | ACCEPT | Exterior form: central pointed glass arch, white ceramic frame, two swept glass wings, gold-framed arched door with steps, gold star above the door. Neuroscience wing = pink dome with an antenna crown (back right). |
| `docs/art/concepts/round4/06_institute_exterior_v1.jpg` | **ACCEPT with 3D fixes** (2026-11-23) | Close three-quarter exterior details only: airlock entrance (gold arched outer door, glass chamber, steps, rails), pictogram sign (star + microscope), sealed glass corridor to the pink neuro dome, sealed planter with valve. Not for the overall massing or light. |

**3D rules from the round-4 review (2026-11-23):**
- **Massing follows the noon plaza building** (`round2/01_plaza_noon_A+detail.jpg`): symmetric central arch with the two swept glass wings. The close-up image is bulkier and less symmetric (large side annex); do not copy it.
- **Light is noon** (sun high, short shadows), not the low warm late-afternoon light of the image.
- Any plant is inside the glass or in a sealed transparent planter with visible seals and a pipe/valve; **no marks, glyphs or pseudo-letters** on planters, signs or plates (pictograms only).
- Ring/moon phase and lit side by the §0 rule, not from the image.
| `docs/institute-shots/institute-hub-1280x720.png`, `institute-hub.png`, `neuroscience-lab.png` | in-game, current | Hub UI look (dark glass panel, lab cards with icon + lab colour). |

### Palette
| Role | Hex |
|---|---|
| Shell / frame | `#ECEAE6` / shade `#C8C6CC` |
| Glass | `#A8C8E4` |
| Door frame, trims | `#E7A935` |
| Molly Star (emissive beacon) | `#F7C335` |
| Neuro wing | `#E58DBE` |
| Hub UI | as in `client/src/style.css` (`--cyan #38e0ff`, `--gold #ffc94a`, ink `#e9f1ff`, dim `#8fa3c4`); lab colours from `shared/learning/labs.ts` |

### Rules
- **The most distinctive building:** tallest, the only pointed glass arch, star on top. Silhouette hook = arch + star.
- **Entrance is an airlock** (double door with a small chamber): it is the visible reason why heroes take suits off inside (spec S12).
- Sign = pictogram (star + microscope), no text in the model.
- Glass: env-map reflection + tint + dimmed interior card; no transmission.
- Night: windows warm `#FFD9A0`, star emissive; it is interactive, so allowed to glow (R3).
- Hub UI (Preact) keeps its current look; picture-first changes belong to VS-12, not to this lock.

### Final-quality checklist
- [ ] Exterior matches noon reference + ACCEPTed `institute-exterior-v1`. [GS]
- [ ] Identified at 64 px; tallest silhouette on the plaza. [GS]
- [ ] Molly Star beacon kept, visible from every spawn. [PW]
- [ ] Airlock entrance readable; sign is a pictogram. [GS]
- [ ] No transmission glass. [VT]
- [ ] Budget per [§Budgets](#budgets). [VT]

---

## §Molly Lab
**Status: LOCKED** for the room (Q1 = b: a 3D interior **entry view**, no player avatar inside, the 8-lab hub opens on top). Giant fly exhibit: **LOCKED; primary source in registry (Pratt et al. 2024); human check of Methods pending** (science-gate ruled 2026-11-22; registry `neuro-arena-scale` has a primary source (Pratt et al. 2024), a human check of its Methods is pending). Modelling may start; the scale card value ships only after that source is in the registry. Molly: see §Molly.
- Camera: one composed entry view (like `04_molly_lab_combined.jpg`): Molly at the microscope in the foreground, the working lab around her, the fly exhibit visible; a slow idle drift/parallax is allowed, free walking is not (production, Q1 = a later).
- The hub panel must not cover Molly's face or the exhibit at 1280×720 (place them in the parts of the frame left free by the hub, or dim the 3D view behind the hub).

### References
| File | Verdict | Use |
|---|---|---|
| `docs/art/concepts/round3/04_molly_lab_combined.jpg` | ACCEPT (build note: CO₂ pad goes on the microscope stage, [SG] 2026-11-22) | The lab: stereo microscope, CO₂ pad with hose (in 3D: on the microscope stage, see Rules), fly vials with food and cotton plugs, Petri dishes, pipettes, incubator, fume hood, fridge, laptop with neuron activity, monitor with a fly brain (two optic lobes), whiteboard, camera on tripod. |
| `docs/art/concepts/round3/04_fly_exhibit_v2.jpg` | **FIX** ([SG] 2026-11-22: haltere knob about 2× too thick; "3 mm" card wrong) → usable for everything except haltere size and the card text | Giant fly exhibit in a case with a real-size card. Where the sheet and the exhibit rule below differ, the rule wins (haltere proportions, card text, leg colour, band thickness). Fixed in the 3D build; no regeneration. |
| `docs/art/concepts/round3/07_indoor_v2_with_bottoms.jpg` | ACCEPT | Atrium mood only (glass dome, plants indoors, orrery mobile), if a glimpse of the atrium is in the entry view. Heroes in it are not used (no avatar inside). The Finn and boy in the lab shot are not built either. |
**Do not use:** `04_neuro_lab_fly_A.jpg` (round 1, anatomy errors, critique §4), `round2/04_fly_exhibit.jpg` (superseded by v2), `round2/04_molly_lab_bench.jpg` and `04_molly_lab_wide.jpg` (superseded by the combined shot), `round2/07_indoor_crew_clothes_atrium.jpg` for heroes.

### Palette
| Role | Hex |
|---|---|
| Walls | `#E6D6C2` |
| Bench tops | `#3A3D42` |
| Cabinets | `#D9DCDF` |
| Instruments (white) | `#F3F4F6` |
| Fly food in vials | `#C99A3A`; cotton plugs `#F4F1EA` |
| Screens | dark `#0B1424` with Neuro Lab glow colours |
| Fly exhibit: eyes / body and legs / tergite bands / bristles | `#B83A2E` / `#D7A85A` (legs the same tan; thorax may be a shade darker) / `#3A2A1E` (thin) / `#1A1410` |
| Fly exhibit: halteres | pale whitish-yellow (no hex sampled: the sheet's haltere is FIX; tech-artist proposes, art-director checks on the golden) |

### Rules
- **A real working lab** (AD §3): every item in the AD §3 list is present and placed where it would be used.
- **No glowing rainbow liquid** in the fume-hood flask (decorative fiction in the reference; AD §4). Liquids are plain clear or lightly tinted.
- Lab-Glow only on screens (brain, neuron traces). No holograms in the room.
- No heroes in the room in the slice (Q1 = b). If a hero appears later: no suit, crew clothes with a bottom (AD §2).
- **CO₂ pad** ([SG] 2026-11-22): CO₂ pad on the microscope stage with still (anaesthetised) flies on it; hose to the CO₂ line.
- **Giant fly exhibit = adult female *D. melanogaster*** (thin bands to the tip, no sex combs). Anatomy (S8): brick-red compound eyes covering most of the head side, facet normal map; 3 small ocelli on the vertex (optional at slice LOD); short antennae with a **feathery (branched) arista**; proboscis; **exactly two wings**, clear, folded flat over the abdomen at rest and reaching past its tip (a raised "display" pose is allowed), venation = long veins L1–L5 plus 2 cross-veins, no extra cells; **halteres**: one each side, attached to the hind thorax **just behind and below the wing base**, pale whitish-yellow, total length about **1/5 of wing length**, knob diameter **no more than 1/4 of compound-eye height** (parameter `haltereScale`, default per this rule); six legs, **same tan colour as the body**, each with 5 tarsal segments ending in **2 small claws** (and pads); black bristles, a few large ones on the thorax and scutellum (not a random fur); abdomen tan with a **thin** dark band at the rear edge of each tergite (not wasp stripes). Thorax may be a shade darker tan than the abdomen. ([SG] 2026-11-22; registry draft `neuro-fly-anatomy`; haltere proportion is an estimate, not a measurement, see the ruling's "Still open".)
- **Scale card:** Real-size card next to the case: "Real fruit fly: about 2 to 3 mm long." with a millimetre ruler and a 2.5 mm fly silhouette on it (range from registry `neuro-arena-scale`, short version for age 5). The "3 mm" in the reference sheet is not used as a single value. (Card text is UI-layer text, not baked into the art. **Pending:** `neuro-arena-scale` needs its primary source before the card ships.)
- Case = Fresnel/alpha material, no refraction.

### Final-quality checklist
- [ ] AD §3 equipment list present; no rainbow liquid; no holograms in the room. [GS]
- [ ] CO₂ pad on the microscope stage with still (anaesthetised) flies, hose to the CO₂ line. [GS]
- [ ] Fly exhibit passes the exhibit anatomy rule: adult female, feathery arista, two wings (L1–L5 + 2 cross-veins), haltere length ≈ 1/5 wing length and knob ≤ 1/4 eye height, tan legs with 5 tarsal segments and 2 claws, thin rear-edge bands, no random bristle fur. [GS]+[SG]
- [ ] Scale card reads "Real fruit fly: about 2 to 3 mm long." with a mm ruler and a 2.5 mm silhouette; range from `neuro-arena-scale` (primary source in registry: Pratt et al. 2024); no single value presented as exact; range 2 to 3 mm. [GS]+[SG]
- [ ] Monitor brain shows two optic lobes (fly brain shape). [GS]
- [ ] Entry view composed as the reference: Molly foreground, lab around, exhibit visible, no avatar; the hub does not hide Molly's face or the exhibit at 1280×720. [GS]+[PW]
- [ ] Interior scene within budgets. [PW]+[VT]

---

## §Neuro Lab
**Status: LOCKED** for panel look, palette and glow rules (the current in-game look is the lock). Arena fly: **LOCKED; primary source in registry (Pratt et al. 2024); human check of Methods pending** (`neuro-arena-scale`; [SG] ruled the anatomy 2026-11-22). The code changes the ruling lists for `client/src/neuro/flyView.ts` (feathery arista, add halteres and claws, legs `dark` → `chitin`, bands 7 % → 3–4 % on the rear edge) go to VS-14; build frozen this week.

### References
| File | Use |
|---|---|
| `docs/neurolab-shots/neurolab-arena-overview.png` | Layout, panels, honesty chips, arena look. |
| `docs/neurolab-shots/neurolab-learning-reward.png`, `neurolab-now-banner.png`, `neurolab-1280-ru-punish.png` | Reward/punish states, banner, RU layout. |
| `docs/art/concepts/round3/04_fly_exhibit_v2.jpg` (FIX) | Arena fly anatomy (aristae, claws, tergite bands); haltere size and leg colour from the §Molly Lab exhibit rule, not from the sheet. |

### Palette (exact, from `client/src/neuro/neuro.css`)
| Token | Hex |
|---|---|
| `--bg` | `#03060d` (gradients `#0b1630`, `#0e0b24`) |
| `--ink` / `--dim` / `--faint` | `#e9f1ff` / `#8fa3c4` / `#5d6f8f` |
| `--glass` / `--glass-strong` | `rgba(9,15,29,.66)` / `rgba(7,11,22,.92)` |
| `--line` / `--line-hi` | `rgba(120,190,255,.16)` / `.34` |
| `--cyan` `--gold` `--violet` `--green` `--red` | `#38e0ff` `#ffc23d` `#c472ff` `#4dff8f` `#ff4d6a` |
Fonts: Rajdhani (UI), Exo 2 (display). New colours need a reason here first.

### Rules
- Dark lab glass panels; **one loud thing per screen** (the learning centre), the rest quiet (as the CSS header says).
- Lab-Glow only on science objects: brain points, mushroom-body lines, odour clouds, spikes.
- Honesty chips REAL WIRING · FlyWire / MODEL on every panel.
- Every odour has an icon/shape as well as a colour (R2); odour clouds in the arena keep their tool icon visible near them.
- Molly portrait = the approved Molly face (re-render after task 2.5 if the face changes).
- **Arena fly** ([SG] 2026-11-22): Arena fly follows the §Molly Lab exhibit anatomy at arena LOD: halteres (same proportions), feathery arista, tan legs with 2 claws per leg, thin rear-edge tergite bands, about 2.5 mm long in world units (1 unit = 1 mm), 5 mm scale bar visible.
- Kids' path (VS-13): big picture cards, ≥ 44 px targets, no text-only step.

### Final-quality checklist
- [ ] Golden `?mock=1&quality=high` matches the current look; no new colours outside the palette. [GS]
- [ ] Honesty chips on every panel. [PW]
- [ ] Arena fly passes the arena fly rule: halteres (exhibit proportions), feathery arista, tan legs (not dark) with 2 claws, thin rear-edge bands, about 2.5 units long; 5 mm scale bar visible. [GS]+[SG]
- [ ] Odour clouds carry an icon/shape cue. [GS]
- [ ] No Lab-Glow on non-science UI. [GS]

---

## §Budgets
Final numbers for the slice (replace the spec §11.4 proposal). Global scene budgets stay as in `.claude/skills/perf-budget` (p95 ≤ 20 ms, ≤ 400 draw calls, ≤ 1.2M triangles, ≤ 384 MB textures).

| Asset | LOD0 tris | LOD1 tris | Materials | Textures | Draw calls |
|---|---|---|---|---|---|
| Hero (Finn, Barbara) | **≤ 10k** | **≤ 4k** (used on Low) | **≤ 3**: (1) opaque body+suit atlas, (2) visor glass (+ wing covers / antenna sleeves), (3) emissive emotion decal | **1 atlas 1024** (base, normal, ORM) KTX2 + **1 emotion atlas 512** (3 × 2 cells) | **≤ 3** per pass; only material 1 casts shadows (+1) |
| Hero rig | UAL skeleton unchanged + ≤ 6 extra bones (antenna sleeves, wing covers) | — | — | ≤ 8 face morph targets on LOD0 (eyes, mouth); none on LOD1 | — |
| Molly (3D, Q1 = b; one instance, close to camera) | ≤ 15k | ≤ 6k | ≤ 3 (body atlas, hair cards, star badge emissive in body atlas) | 1024 body + 512 hair | ≤ 3 |
| Giant fly exhibit | ≤ 15k (critique §4: 8–15k) | ≤ 5k | ≤ 3 (body, wings alpha, case Fresnel) | 1024 (eye facets by normal map; 2048 only if the golden shows blur) | ≤ 3 |
| Institute exterior | ≤ 40k | ≤ 12k | ≤ 5 (shared plaza atlas, glass, gold, emissive, star) | shared plaza atlas 2048 | ≤ 8 |
| Plaza static set (all buildings, ground, props) | ≤ 300k | — | shared atlases | ≤ 128 MB | ≤ 150 (instancing for repeated props) |
| Institute interior entry view (Q1 = b, incl. Molly and exhibit) | ≤ 300k | — | shared atlases | ≤ 128 MB | ≤ 200 (separate scene from the plaza; only what the fixed view sees) |

**Why the hero budget is confirmed (10k / 3 / 1024 / 3), not lowered or raised:**
- AD §5: target laptops are modern, so the critique's Chromebook number (6–8k) is not needed; the fallback preset uses LOD1 (4k).
- The same numbers hold for the Q2 Quaternius fallback: the kit's characters are low-poly, so 10k leaves room for the added helmet shell, sleeves, covers and one smoothing level; the work there is merging materials into one atlas, not cutting triangles.
- Stress scene (6 players + bots): 6 × 10k = 60k triangles (5 % of 1.2M) and 6 × (3 + 1 shadow) = 24 draw calls (6 % of 400). Plenty of room for the plaza and bots.
- Texture memory: one 1024 atlas set + a 512 emotion atlas ≈ 4–6 MB per hero in KTX2; 6 heroes ≈ 36 MB of 384 MB.
- 1024 is enough: at 1280×720 a full-body turntable shows the face at about 150 px; the face region gets ≥ 256 × 256 texels in the atlas.
- What I adjusted: the 3 materials are now **named** (so wing covers and antenna sleeves do not add a 4th), the emotion atlas (512) is explicit, and the rig/morph allowance is added. These are numbers for the asset check in VS-03; VS-01 records the real baseline and may tighten them.

---

## Reference register (verdicts for round 1–2 files used or excluded here)
Round 3 verdicts are in `PROVENANCE.md`. Round 1–2 files had no per-file verdict; these are added here and were copied into PROVENANCE (round 1–2 verdicts section) on 2026-11-22 as task 2.4 prep.

| File | Verdict | Rule |
|---|---|---|
| `round2/01_plaza_noon_A+detail.jpg` | ACCEPT; FIX for production: remove cacti/sprouts on regolith, pot into sealed planter or inside glass | AD §1, §2 header (basis approved by Artur); AD §4 + [SG] 2026-11-22 (plants) |
| `round2/01_plaza_street_sunset.jpg` | FIX (props and light only) | two Institutes in one layout |
| `round2/07_indoor_crew_clothes_atrium.jpg` | REJECT for heroes | AD §2: Finn is a toad, some heroes without bottoms |
| `round2/04_molly_lab_bench.jpg`, `04_molly_lab_wide.jpg` | superseded | replaced by `round3/04_molly_lab_combined.jpg` (AD §2 "combine two shots") |
| `round2/04_fly_exhibit.jpg` | superseded | replaced by `round3/04_fly_exhibit_v2.jpg` |
| `round2/02_lineup_v1.jpg`, `02_lineup_v2_bee-fixed.jpg` | not used | before the sealed-suit rule |
| `01_plaza_noon/sunset/night_A.jpg` | REJECT as reference | critique §1 (boxes, planet moves), R3 (night neon) |
| `01_plaza_noon_B-cinematic.jpg`, `01_plaza_noon_C-diorama.jpg`, `02_hero_finn_B/C` | REJECT | AD §1 (style A) |
| `02_hero_*_A.jpg`, `02_hero_finn_emotions_A.jpg` | not used | before morphology-specific suits (AD §2) |
| `03_molly_A-from-reference.jpg` | ACCEPT — canon, face reference (Artur 2026-11-23) | outfit and tablet not copied |
| `04_neuro_lab_fly_A.jpg` | REJECT | critique §4 anatomy |

## Gaps and queue (task 2.2)
New items in `art/queue.yaml` (4 images; total this week 11 + 4 = **15 = cap**):
| id | Element | Priority | Images |
|---|---|---|---|
| `molly-turn-v2` | §Molly | P0 | 1 |
| `institute-exterior-v1` | §Institute | P1 | 1 |
| `plaza-night-v1` | §Plaza (+ Toy Moon portal, Levi Shop at night) | P1 | 1 |
| `plaza-sunset-v2` | §Plaza | P2 | 1 |
**Update 2026-11-23:** `turn-barbara-v2`, `emo-barbara-v2`, `turn-fernando-v2`, `kids-turn-v4`, `emo-boy-v2`, `emo-girl-v2` are cancelled (canon approved by Artur). Week image count: 15 - 10 = **5** (4 gap items + `lineup-v4`, pending check).
After the [SG] ruling (2026-11-22) the prompts and acceptance of `plaza-night-v1`, `plaza-sunset-v2`, `institute-exterior-v1` (plants only in glass or sealed planters, sky colours, moon and ring lit from the sun side) and `molly-turn-v2` (CO₂ pad on the microscope stage in the microscope panel) were updated; image count unchanged.
**If a re-roll is needed** (an image fails review), slots are freed in this order, and those items move to next week: `turn-fernando-v2` (not in slice) → `lineup-v4` (not in slice) → `plaza-sunset-v2`. If Artur has not picked the kid faces by the Tuesday run, the 6 kid images (`kids-turn-v4`, `emo-boy-v2`, `emo-girl-v2`) do not run and their slots are free for re-rolls.
No image is needed for: Finn (crop views 1–4 of the existing sheet, no generation), Molly Lab, Neuro Lab.

## Open decisions with Artur (referenced, not decided)
Already decided by Artur and reflected above: Q1 = b (entry view, 3D Molly, no avatar inside), Q2 = a (2 sessions per hero, then the improved Quaternius base).

1. ~~Emotion display~~ **Decided by Artur 2026-11-23:** two channels, see [§Emotion display](#emotion-display-all-heroes). VS-11 unblocked.
2. ~~Canonical kid faces~~ **Decided by Artur 2026-11-23:** round3 sheets are canon, see §Kids.
3. ~~Molly outfit~~ **Decided 2026-11-23:** indoor crew clothes with bottoms (as `round3/07_indoor_v2_with_bottoms.jpg`) + a lab coat on top, see §Molly. Fallback: if `molly-turn-v2` face is not identical to the canon after 2 tries, keep the current game outfit (`art/molly-sheet.jpg`).

## Approval (task 2.5, filled by the main session from Artur's answer)
- Finn face: _pending_
- Barbara face: _pending_ (needs `turn-barbara-v2` ACCEPT first)
- Molly face and outfit: _pending_
