# Science-gate review — round 4 concepts (2026-11-23)

Copied by the main session from the science-gate agent's verdict (read-only gate). Images: `docs/art/concepts/round4/06_institute_exterior_v1.jpg`, `01_plaza_night_v1.jpg`, `01_plaza_sunset_v2.jpg`; comparison `round2/01_plaza_noon_A+detail.jpg`.

| Image | Verdict | Notes |
|---|---|---|
| `06_institute_exterior_v1` | FAIL as noon; **PASS WITH 3D FIXES as "late afternoon"** | Sun low on the right, shadows left → late afternoon. Near-full giant fits late afternoon, wrong for noon. Giant/moon look lit from upper-left — wrong side (sun is right). Sealed planter with cacti, greenery behind glass: PASS. Sky/ground PASS. |
| `01_plaza_night_v1` | **PASS WITH 3D FIXES** | Near-full giant at night correct. Lit side wrong: bright limb must face the horizon (sun below ground), any dark sliver on the upper edge; small moon same. Potted plant outside the greenhouse door (≈x1320,y495) breaks `plaza-no-outdoor-plants`. Navy sky PASS. A full giant is a strong night light → in 3D it is the night key light. |
| `01_plaza_sunset_v2` | **PASS WITH 3D FIXES** | Sun right, shadows left: consistent. Gibbous giant plausible; bright side must face the setting sun (right/lower-right) — compute in 3D. Same potted plant (≈x1325,y495); check the greenish item at ≈x1245,y628 (remove if a plant). Zenith slightly too deep for no-ozone air (shader tweak). |
| `round2/01_plaza_noon_A+detail` | **FAIL as noon reference for sky/plants** (known) | Full giant at noon (must be a crescent); open-air cacti/sprouts. Keep for layout and buildings only. No valid noon sky concept exists: build noon from the rules, or regenerate with a crescent giant. |

Rules adopted into `docs/art/STYLE_LOCK.md` §Plaza ("Sky bodies and sun — 3D build rules"). No registry changes needed (`sky-ringed-planet-fixed`, `plaza-no-outdoor-plants`, `plaza-sky-blue` already cover this). Limits: lit side judged at 2000 px; item at ≈x1245,y628 not verified at full resolution.
