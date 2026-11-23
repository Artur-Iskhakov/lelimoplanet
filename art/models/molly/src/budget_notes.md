
## What this is (session 1 of max 2, Q2 = a)
Molly is a procedural model (numpy geometry, Blender 5.3 `bpy`), the same pipeline as Finn and Barbara: build, patch, gltf-transform dedup and prune. **No third-party mesh was used**: the Quaternius human base could not be downloaded (quaternius.com is blocked in this environment), so the body is built in code. Only the 8 animation clips come from Quaternius (CC0), retargeted by `src/molly_retarget.py`. Canon: `docs/art/concepts/round4/03_molly_turn_v2.jpg` + STYLE_LOCK §Molly. Height 2.75 = 1.05 x Finn, about 5.2 heads.

## Face lessons applied from the Finn and Barbara reviews
- Eyes: matte (sclera roughness 0.55, iris 0.60, pupil 0.60), iris `#6E8FA8`, one small catch-light (white disc, radius 0.016 on an eye of 0.074). No glossy black.
- Lids: thin skin caps with a thin lash line, not heavy; neutral upper lid covers 30 degrees of the eyeball, lower 20.
- Brows are real geometry (inner / outer height, arch), so anger, sadness, surprise and thinking read from the brows even at small size.
- Hands (palm + 4 fingers + thumb, 0.34 long, about 0.65 of the head height) and shoes (0.43 long, 0.2 wide) are not undersized.
- 128 px check (`renders/molly_emotions_128px_check_x2.png`): open mouth (laugh, surprised), smile, frown and brows are visible; sad vs determined vs thinking are subtle. At 64 px the faces are not told apart (same as Finn, U21 option A: emote icon above the head).

## Emotions
8 morph targets on `Molly_LOD0` (happy, laugh, surprised, thinking, sad, determined, blink, mouth_open). They move eyes (size, pupil, gaze), upper and lower lids, brows and mouth (width, corner lift, opening). No emotion atlas and no decal: the 512 atlas was not needed.

## Goggles
`Molly_Goggles` is a **separate mesh** (one primitive, material `Molly_Glass`, `BLEND`: frame and strap cells are opaque, the lens cell is 15 % alpha), skinned to `Head`, shared by both LODs. The game can hide it (`visible = false`). It counts as the third draw call.

## Notes, deviations and honest gaps against the canon sheet
- **Skeleton is NOT the UAL skeleton** (same decision as Finn): 20 bones, upright A-pose rest, clips retargeted offline. Foot placement is not IK-corrected.
- **Lab coat is rigid**: the coat hem hangs from `Hips` and does not follow the legs, so in Walk and Run the front thigh clips through the hem (visible in `renders/molly_poses.png`). The canon sheet has a knee-length flowing coat; a skirt-like secondary bone or leg weights are not done.
- **Hair** is a solid mass (cap + back sheet + two side locks), no alpha strand cards (the third material is the emissive star, so no alpha-test material was left). Canon has softer, wavier hair with a visible parting. In front view the two braids are hidden by the side locks (same colour); the braids read in 3/4 only. Hair is rigid (Head / Torso weights), no secondary motion.
- **Face**: eyes are large and a little "staring" (sclera crescent below the iris in some poses); the sheet has softer, smaller eyes with eyelid shadow. Nose is a small ball, no ears detail, no skin normal map.
- **Outfit**: the pleated skirt is a navy front panel proud of the coat (7 pleat ridges), not a real skirt around the body; the polo is only visible in the coat opening. Pockets, rolled cuffs, knit cuffs, crest emblem (ring + disc, no letters) and an emissive 5-point star badge are present. Shoes are chunky navy with two white straps, white socks.
- **Goggles** sit on the top of the head as a flat pair of lenses; the strap is a plain ring. The sheet shows a more curved wrap-around frame.
- Not done: the microscope seated pose (needs a seated clip), hat attach check, in-game perf run (build frozen until 30.11), normal map and KTX2.

## Reproduce
`art/models/molly/src/molly_post.sh` (needs Blender 5.3 as a Python module at `/tmp/claude-0/bpyenv`, Pillow, `npx @gltf-transform/cli`) rebuilds `molly_v1.glb`; it first decodes the meshopt animation data of `client/public/models/astro_frog.glb` into `build/` (not committed). Renders: `python src/molly_render.py molly_v1.glb renders <turntable|emotions|px64|silhouette|poses|walk> [lod]` (`PX=128` for the 128 px check), `molly_compare.py` (sheet vs render), `molly_cvd.py`. This file: `python src/molly_measure.py molly_v1.glb BUDGET.md`.
