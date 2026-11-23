
## Size and wiring
- Measured LOD0 bounding box: 1.65 wide (wings), 2.46 high (antenna tips), 0.88 deep. **Helmet top is at 2.08 = 0.8 x Finn (2.60)**; the antenna tips add about 0.38. `fitModel(obj, {height})` on the whole bounding box would scale Barbara to Finn's height: the game must scale Barbara with Finn's factor times 0.8 (or fit on the `Head` bone height), not fit her bbox separately.
- Wings stick out about 0.37 on each side of the widest body point (belly 0.90 wide), i.e. about +41 % of body width per side (STYLE_LOCK asks >= 25 %).
- Antennae: 0.36 long on a 1.0 helmet height (36 %, asked >= 20 %), thick (radius 0.04-0.06), mottled matte, rounded dark tip.
- Shoulder pad to pad about 1.0 x 0.8; helmet 1.04 x 0.8 wide: helmet / shoulders about 1.0-1.1 (Finn lesson: >= 1.0).

## v2 changes (session 2 of 2, final, art-director list of 2026-11-23)
1. Eyes: tall ovals 0.30 x 0.38 (v1: 0.256 round), area +72 %, near-black (`#0B0605`), roughness 0.06, catch-light 0.08 across (v1: 0.06). Visor tint lowered from 18 % to 12 % opacity so the face reads through it.
2. Face: a painted planar fur map (256 px block inside the 1024 atlas, no extra texture) with a dark crown band and a **V stripe** running down between the eyes, light muzzle, baked per-pixel noise plus ~2,600 fur strands as fuzz (instead of a normal map, which would be a 4th image). Rounder, wider muzzle bump and a bigger nose.
3. Proportions: chubby pear. Body is 0.90 wide at the belly, hip joint lowered from 0.82 to 0.66 (legs 25 % of the height, were 31 %), thighs 0.21 radius (were 0.17), arms 0.125 radius at the shoulder (were 0.105), arms 34 degrees out so the big hands clear the belly.
4. Suit: two big front pouches with flaps and buttons, two side pockets with flaps (LOD0), thick belt piping (0.042 tube) plus a hip ring (LOD0), chunky cuff rings (0.036), thick yellow collar, large yellow knee pads and ankle rings, grey boot soles.
5. Antennae: thicker, matte, mottled texture cell, rounded tip ball, bigger sealed collars.
6. Wings: 4 angular two-layer wings (fore 0.98 x 0.64, hind 0.66 x 0.40, v1: 0.80 x 0.40 and 0.52 x 0.26), irregular Voronoi membrane cells and 5 long veins painted into one atlas cell (no regular grid).
7. A thumb on each hand (LOD0 tube, LOD1 small ellipsoid).
8. Checks: emotions rendered again with the darker eyes (`renders/barbara_emotions_6.png`, 64 and 128 px strips, greyscale and deuteranopia copies); wing flutter strip `renders/barbara_wing_flutter_idle.png`.

## What the wing flutter is
Wing bones `Wing.L/R` (parent `Torso`) are keyed in Idle, Walk, Run, Jump_Idle and Wave as a rigid swing (amplitude 0.12-0.35 rad, 4-6 half-cycles per clip). The strip shows the wings at different angles between Idle frames 0, 5, 10, 15, 20, 25, so the flutter works, but it is small and rigid (flat shapes, no membrane deformation, no wing flap in Punch / Death / HitReact).

## Notes, deviations and honest gaps
- **No normal map**: the fur is colour only (baked fuzz noise), the surface stays smooth. At game distance the fuzz is visible as grain, up close it still reads as a stylised plastic-and-felt face, not true fur.
- **Eyelids** are skin-coloured caps; at the larger eye size the upper lids read as heavy yellow hoods / brows in happy, laugh, sad and determined (see the emotion sheet). The V stripe is partly hidden between the big eyes; mostly the crown band and the narrow V tip show.
- **Eyes** are near-black, but the path-traced review shows grey patches from the visor reflection and the sky-like light; in the game it depends on the environment map.
- **Glyph contrast at 128 px**: the glyph shapes (smile arc, `> <`, `!`, `?`, tear, chevron) can still be told apart on the 128 px strip, but the thin strokes are weak against the dark crown, eyes and tinted visor; at 64 px the glyphs are below 1 px and the faces are not told apart (same physical limit as Finn; U21 option A, emote icon above the head, is a wiring job).
- **No vertical helmet seam** (the sheet has one); one horizontal seam ring only. **No normal-map softening** of edges; softness comes from rounded primitives.
- **Hands**: 4 grey fingers + a grey thumb, simple tubes. Side pockets sit at the height of the hands in the idle pose and the hands may clip them in Walk / Run (not checked per frame).
- **Retarget**: same limitations as Finn (hinge clamp, no foot IK; Barbara has shorter legs, so foot slide is not measured). Run / Jump / Punch / Death cycles were checked at single frames only (`renders/barbara_poses.png`).
- **Sheet vs model** (`renders/barbara_vs_sheet.png`): the sheet is more refined (glossy suit, thin accurate seams, soft fur), the model's belly is rounder / wider than the sheet's, the yellow is slightly more orange, the wings on the sheet are placed further up the back.
- Not done: Toy Moon hat attach check (antennae sit where a hat would go), 8-angle x 4-pose turntable (4 angles of the rest pose + 8 poses rendered), in-game perf run (frozen until 30.11), KTX2 (no `toktx`).

## Reproduce
`art/models/barbara/src/barbara_post.sh` (needs Blender 5.3 as a Python module at `/tmp/claude-0/bpyenv`, Pillow, numpy, `npx @gltf-transform/cli`) rebuilds `barbara_v2.glb`; it decodes the meshopt animation data of `client/public/models/astro_frog.glb` (Quaternius CC0 clips) into `build/` (not committed). Renders: `python src/barbara_render.py barbara_v2.glb renders <turntable|emotions|px64|silhouette|poses|walk|flutter> [lod]` (`PX=128` for the 128 px check), `barbara_compare.py` (sheet vs render), `barbara_cvd.py` (grayscale / deuteranopia). This file: `python src/barbara_measure.py barbara_v2.glb BUDGET.md`.
