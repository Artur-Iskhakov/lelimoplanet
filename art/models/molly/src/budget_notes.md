
## What this is (session 2 of 2, final under Q2 = a)
Molly is a procedural model (numpy geometry, Blender 5.3 `bpy`), the same pipeline as Finn and Barbara: build, patch, gltf-transform dedup and prune. **No third-party mesh was used**: the Quaternius human base could not be downloaded (quaternius.com is blocked in this environment), so the body is built in code. Only the 8 animation clips come from Quaternius (CC0), retargeted by `src/molly_retarget.py`. Canon: `docs/art/concepts/round4/03_molly_turn_v2.jpg` + STYLE_LOCK §Molly. Height 2.65 (about 1.02 x Finn), head about 4.9 heads high.

## What changed from v1 to v2 (art-director FIX list, 2026-11-23)
- **Face**: eyes about 30 % smaller than v1 (sclera 0.074 x 0.090 x 0.64 in head units, then the head is 15 % larger, so the net size is 0.74 of v1), placed lower, flatter eyeball, a radial soft iris texture, lids slightly lower. The neutral mouth is now a closed gentle smile (lip line, corners lifted). Real nose (ball + tip), cheek volume (two cheek ellipsoids + blush). Brows thinner.
- **Hair**: two front braids (bumpy plaits with a banded texture and navy ties), outer curtains and three flattened locks behind the shoulders (centre + left + right, different lengths), a hairline with a rolled edge and a parting line, headband and a bigger bow with tails.
- **Clothes**: open lab coat (front gap that widens to the hem, flared hem with a hem tube, rim tubes, lapel flaps, stand collar, pockets, rolled cuffs), polo with collar, flaps and crest (no letters), and a real pleated skirt RING (12 pleats, flare, hem ring). Star badge on the lapel, emissive.
- **Proportions**: head 1.15 x, body x,y 1.14 and z 0.93 (thicker, chibi), thicker limbs.
- **Goggles**: canon shape, a curved clear lens band with a frame and two clips, plus a strap round the head. Separate mesh `Molly_Goggles`, one primitive, third draw call.
- **Shoes**: rounder body, thick white sole, 3 laces, an ankle strap with a gold buckle. **Hands**: rounder palm, thicker and shorter fingers, bigger thumb.
- **Coat clipping**: fixed with leg weights, no extra bone: below the hips the coat, hem, pockets and skirt are weighted up to 55 % to the UpperLeg of their own side (smooth across x), so the hem follows each leg (see `renders/molly_poses.png`, Walk frames).

## Face lessons applied from the Finn and Barbara reviews
- Eyes matte (sclera 0.55, iris 0.60, pupil 0.60), iris `#6E8FA8` mid-tone with a darker rim, one small catch-light. No glossy black.
- Lids thin, not heavy. Brows are geometry, so the emotions read from the brows at small size.
- Hands and shoes not undersized. 128 px check (`renders/molly_emotions_128px_check_x2.png`): open mouths (laugh, surprised), smile, frown and brows read; sad / determined / thinking are subtle. At 64 px the faces are not told apart (same as Finn, U21 option A: emote icon above the head).

## Emotions
8 morph targets on `Molly_LOD0` (happy, laugh, surprised, thinking, sad, determined, blink, mouth_open): eyes (size, pupil, gaze), upper and lower lids, brows, mouth (width, corner lift, opening). Neutral = the basis shape (closed gentle smile). No emotion atlas.

## Notes, deviations and honest gaps against the canon sheet
- **Skeleton is NOT the UAL skeleton** (same as Finn): 20 bones, upright A-pose rest, clips retargeted offline. Foot placement is not IK-corrected.
- **Still more stylised than the canon**: the canon is a soft semi-realistic child (small nose, long face, soft skin shading); Molly is a toy. The head is a smooth ellipsoid with no jaw or chin shape; cheeks show as slightly visible bumps. The eyes read well but are simpler than the sheet.
- **Hair** is still solid shapes (no alpha strand cards, the third material is the emissive star). Braids read as plaits mostly from the banding; the canon braids are thinner and longer with loose end tufts. Hair is rigid (Head / Torso weights), no secondary motion.
- **Neck** is a little long and thin against the big head; the polo flaps at the collar are small.
- **Skirt** is a real ring but mostly hidden by the open coat; its pleats show only in the front opening. The coat shell is single-sided (inner side culled), so looking at the opening edge from the side shows a thin rim.
- **Goggles** are a flat-ish lens band on the crown; the canon lens is rounder and rests on the forehead. They share one geometry for LOD0 and LOD1.
- **Normal map** (optional item 8): not done. Pleats and coat folds are geometry only.
- Not done: seated microscope pose (separate task), hat attach check, in-game perf run (build frozen until 30.11), KTX2.

## Reproduce
`art/models/molly/src/molly_post.sh` (needs Blender 5.3 as a Python module at `/tmp/claude-0/bpyenv`, Pillow, `npx @gltf-transform/cli`) rebuilds `molly_v2.glb`; it first decodes the meshopt animation data of `client/public/models/astro_frog.glb` into `build/` (not committed). Renders: `python src/molly_render.py molly_v2.glb renders <turntable|emotions|px64|silhouette|poses|walk> [lod]` (`PX=128` for the 128 px check), `molly_compare.py` (sheet vs render), `molly_cvd.py`. This file: `python src/molly_measure.py molly_v2.glb BUDGET.md`.
