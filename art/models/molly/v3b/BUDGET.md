# Molly v3b (variant B): measured budget, session 1

Generated from `molly_v3b.glb` (747 KB on disk) on 2026-11-24. Limits: `docs/art/STYLE_LOCK.md` §Budgets (hero row). `tools/assets/report.mjs` (from `main`, budgets.json hero class, run on a copy of this file) prints:
`ok  art/models/molly/v3b/molly_v3b.glb  729 KB  tris 9446/3208  mats 3  draws 3  morphs 8  tex 2@1024`.
(`tools/assets` is not in this branch; `budgets.json` has no glob for `art/models/molly/v3b/*.glb`, so adding one is part of merging this variant.)

| Item | Measured | Limit | Result |
|---|---|---|---|
| LOD0 triangles (`Molly_LOD0` + `Molly_Goggles`) | **9,446** = 8,762 body + 684 goggles | <= 10,000 | PASS |
| LOD1 triangles (`Molly_LOD1` + `Molly_Goggles`) | **3,892** = 3,208 body + 684 goggles (the report counts LOD1 without goggles: 3,208) | <= 4,000 | PASS |
| Materials | 3: Molly_Glass (BLEND), Molly_Body, Molly_Glow | <= 3 | PASS |
| Draw calls per LOD | 3 (body 2 + goggles 1) | <= 3 | PASS |
| Bones | 20 (same names and rest layout idea as v2/Finn; positions re-fitted to the MakeHuman body) | same rig | PASS |
| Clips | Idle, Walk, Run, Jump_Idle, Wave, Punch, Death, HitReact (Quaternius CC0, retargeted by `src/molly_retarget.py`, reused from v2) | 8 | PASS (checked in `renders/molly_poses.png`) |
| Face morphs (LOD0) | 8: happy, laugh, surprised, thinking, sad, determined, blink, mouth_open | <= 8 | PASS |
| Textures | `molly_atlas_1024` 1024x1024 (115 KB PNG), `molly_orm_256` 256x256 (0.9 KB); no emotion atlas (emotions are geometry morphs) | 1024 atlas + 512 emotion atlas | PASS |
| Texture memory (RGBA8 + mips) | about 5.7 MB | well inside 384 MB total | PASS |

## Triangles per part (LOD0, from `src/parts_report.py`)
MakeHuman skin: head 2,600, hands 698, legs (leggings) 560 = 3,858. Procedural: coat 320 (+ rims, lapels, hem, collar), sleeves 260, hair cap 360 + back hair 200 + hairlines, braids (core + 8 woven links each) about 600, eyes 200 + lids 336, shoes and soles 456, skirt 144, headband and bow, brows, mouth overlay.

## What is MakeHuman and what was done by hand
Only geometry: `base.obj` (hm08, 13,380 body verts) + `caucasian-female-child.target` (child, female) + `head-fat-incr` x 0.35 + `head-round` x 0.55 (all CC0, commit a8bc2d54, see `mh_source/CC0_NOTICE.md`). By hand in `src/skin_build.py`: eye region enlarged x 1.28, cheeks filled, nose pulled back (x 0.62), head enlarged x 1.2 about the neck (head about 1/5.5 of height), lower face compressed 7.5 % (rounder), split into head / hands / leggings, Blender Decimate (collapse, X symmetry) to the budget, LOD1 decimated again from LOD0. The torso, upper arms and feet of the MakeHuman body are not used (clothes and shoes cover them). Texture, hair, clothes, eyes, lids, brows, mouth overlay, goggles: procedural (numpy, Pillow, `src/v3b_model.py`, `src/v3b_atlas.py`). Skin is painted by `paint_face`: warm base, cooler form shading toward ears and jaw, cheek blush, soft shade under and above the eyes, nose-tip warmth, nostrils, lips, faint freckles. Skin planar front mapping, hands/leggings flat cells.

## Face: how the expressions work
MakeHuman sockets hold procedural eyeballs (sclera + iris disc with pupil and catch-light painted in the atlas). Upper and lower lids are spherical caps textured from the face atlas by position (they match the skin); their rim ring is dark. Brows are ribbons conformed to the skull by ray casting; the mouth is an overlay (lip ring, teeth strip, dark interior) conformed to the skin and morphed in width, corner lift and opening. The MakeHuman skin itself is static (no skin morph targets), which is what keeps the 8 morphs cheap and symmetric.

## Honest gaps against the canon (next session)
- Face similarity to canon about 50 %: natural child proportions and a real nose, jaw, cheeks and lids now (v2 was a toy), but eyes are still smaller, rounder and more "staring" than the canon almond eyes (no lash flare, no lid crease geometry, iris too blue-saturated); mouth is small and pale (canon has a wide closed smile with plump lips); nose still a bit long; face a little narrow and the forehead tall; ears hidden by hair.
- Hair: cap + one back sheet. Canon has a centre part with swept bangs over the temples, volume, braids that start at the ear and hang as thin plaits. Our plaits are crude (chain of ellipsoids), the back sheet is flat and wedge-shaped, the hair texture is plain strands.
- Bow is a blob (canon has a big flat bow). Skirt pleats barely read. Shoes are blunt (canon Mary Janes are sleeker); leggings are long and thin (canon shows bare legs and knee socks).
- No normal map; no KTX2 (no toktx here). Not tested in the game (art-only branch).
- `skin_build.py` needs `build/mh_child.npz` from `mh_load.py` and the read-only MakeHuman clone at `/tmp/claude-0/mh`; the glb is committed, build/ is not.

## Rebuild
`PY=/tmp/claude-0/bpyenv/bin/python $PY src/mh_load.py && $PY src/skin_build.py && bash src/v3b_post.sh` (needs npx for gltf-transform). Renders: `$PY src/molly_render.py molly_v3b.glb renders <turntable|emotions|px64|silhouette|face|poses> <lod>`; sheets: `src/molly_compare.py`, `src/v3b_face_compare.py`.
