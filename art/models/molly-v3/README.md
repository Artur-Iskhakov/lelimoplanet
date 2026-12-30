# Molly v3

A game-ready, rigged and animated Molly made from a raw TRELLIS image-to-3D mesh (geometry only), painted from the approved concept views and from rules: face, hair and coat from `03_molly_A-from-reference.jpg`, clothes from `round4/03_molly_turn_v2.jpg`. No colour of the raw TRELLIS texture is used.
Drop-in for v2: same root, armature, 20 bones, 8 clips, LOD names, height and units.

- Model: `molly_v3.glb` (measured numbers: `BUDGET.md`)
- Review sheets: `renders/`
- Build scripts: `src/` (`./src/build.sh` rebuilds everything from `input/` in about 5 minutes on 4 CPU cores, no GPU)

## Pipeline
| Step | Script | What it does |
|---|---|---|
| 1 | `s1_mesh.py` | Import a geometry-only copy of the raw GLB (`common.geometry_only_glb`: images, textures and samplers removed, image bytes zeroed, so the raw texture is never decoded). Weld the raw mesh (11,746 to 8,036 vertices, then closed and manifold). Delete the two small shells: the broken star blob (231 vertices) and the floating fragment (10). One Catmull-Clark level removes the facets, then a collapse decimate to the budget with the face, hands, knees and elbows kept denser (eyes and mouth denser again). The lid and lip lines are cut into the face as real edges. |
| 2 | `s2_uv_bake.py` | New 5-point star mesh (50 triangles, second material). Back-hair hem: the jagged TRELLIS lock tips are tucked in and a smooth 160-triangle sheet with a rounded hem (lowest in the middle, as in the concept back view) is laid over the lowest part of the hair. Which TRELLIS lock tips are tucked is decided by geometry (a lock lying on the sleeve faces the body, normal y < -0.5; this gives exactly the same vertices as the old colour test). A zero-area "mouth interior" strip along the lip line. New UVs: the face is one front-projected chart at 2.2x texel density, the rest is an angle-based unwrap. Per-texel surface maps (triangle, position, normal), ambient occlusion per vertex (64 rays) and inward thickness per vertex (thin parts: braids, ears, fingers). No colour is made here. |
| 3 | `s3a_register.py` | Fit the four concept views (front, back, side, mirrored side) to the model: scale and shift by silhouette overlap. **Region map** of the atlas (skin, hair, navy, white, dark): the concept class seen at each visible, facing texel (best-facing view wins); rules by position, normal and thickness (shoes, back hair, neck, face, jaw side, sleeves, hands past the cuff, bow; the braids on the chest are the thin parts in the braid zone; the locks lying on the sleeves; skin only on the body, hair only on the head / back hair / braids, navy only on the head, the top and skirt and the cuffs); a 3D speck filter; every texel no view sees takes the region of the nearest labelled surface in 3D (arm and body filled separately). **Rule base** `base.png`: each region's concept colour (lit middle tones), shaded by ambient occlusion and a soft top light, hue kept in the shadows. Then a smooth displacement field per view on the region maps (maximum 7 to 10 px). |
| 4 | `s3_paint.py` | Starts from the rule base. Camera projection of the concept views onto visible, facing texels, front view first, gated by the region map (skin and hair count as one region, except on the jaw side for the side views; the forced navy braid ties only on hair). The base takes the brightness of the projected picture around it (ratio field smoothed in 3D), so no seam shows where the projection ends. The concept's own star and its glow are masked out of the projection, so the lapel under the star mesh is plain coat. Rule-based fixes for what no concept view shows: neck and under-chin (a smooth skin tone fitted in 3D to the skin around), lash band and lower lid rim on the cut lines, mouth interior, strand pattern on the hair hem, inside of the coat and both hem undersides (lining shadow, navy only under the skirt), sleeve undersides and armpits (sleeve white), coat-back smudges, sock marks, the shoes (black Mary-Janes painted by rule: toe cap, thin white opening, strap), star colour. |
| 4b | `s3b_outfit.py` | The approved outfit (`docs/art/concepts/round4/03_molly_turn_v2.jpg`). The views used in step 4 show the first concept's clothes (cream top, bare knees, black shoes), which STYLE_LOCK §Molly says not to use. This step repaints only the clothes: the navy polo is projected from the sheet's front view (one scale and shift), the crest is a gold planet with a ring painted by rule (no letters; the sheet has pseudo-text), leggings, short socks and navy shoes with white soles, laces and strap are painted by rule in colours measured on the sheet. It also cleans the collar edge on the neck and the navy marks on the lapels. No texel above the chin line changes. Writes `atlas_outfit.png`; the rig's colour tests keep reading `atlas.png`, so the skin weights do not depend on the clothes. |
| 5 | `s4_rig.py`, `morphs.py`, `retarget.py` | Head-height fix and straight back hair (`common.warp`), scale to v2's height. v2's 20-bone skeleton placed on this body. Blender automatic (bone heat) weights, then rules: rigid head, hair on Head / Neck / Torso by height, spine by height, coat hem and skirt up to 55 % on the leg of their side (as in v2). LOD1 by decimation. 8 face morph targets (exported without morph normals: the closed-eye triangles have zero area and their normals gave spiky shading). 8 Quaternius clips retargeted with v2's method. |
| 6 | `post.mjs`, `measure.py` | Material fixes (metallic 0, emissive star), atlas as JPEG (4:4:4, quality 92), gltf-transform dedup, prune, resample, meshopt with one quantisation volume (so both LODs share one skin). `BUDGET.md` is written from the file. |
| - | `renders.sh`, `render.cjs`, `view.html`, `compose_renders.py` | Review sheets (three.js in headless Chromium). |

## Generated or by hand
- **Generated by AI, not by us:** the raw mesh (`input/molly_trellis_v1.glb`, TRELLIS v1, seed 42; only its geometry is used) and the concept views (Gemini). No new generation was made for v3.
- **Computed by script from those inputs:** the reduced mesh, UVs, the region map, the rule-painted base (ambient occlusion), the registration, the concept projection, the skin weights (bone heat), LOD1, the retargeted clips.
- **Decided by hand (numbers typed into `src/common.py` after looking at renders):**
  - the head proportion fix (`WARP_ROWS`): eyes, nose, mouth and chin rows of the concept; the TRELLIS face was about 15 px too short below the eyes;
  - the back-hair squeeze (TRELLIS swept the hair backwards; the concept side view has it hanging straight);
  - the face landmarks (eye corners, lid curves, brow row, lip line), read off the concept at 10x;
  - the face row offset of the front picture (`FACE_ROW_SHIFT`: 0.8 px at the eyes to 3.5 px at the chin), so the face renders as the one Artur approved;
  - the joint positions of the skeleton;
  - the star: position (concept pixel 446, 356), size, shape and colours;
  - all morph target displacement fields (`morphs.py`);
  - the back-hair hem sheet (`HEM_*`, `hem_z`, `hem_y` in `common.py`): width, hem curve, surface fit;
  - the painted parts: lash band, lower lid rim, mouth interior (teeth, tongue), shoes (cap, opening, strap), the zones and colours of the rule-based fixes in `s3_paint.py` (under the coat, sleeves, neck, socks, coat back) and the region rules in `s3a_register.py` (where skin, hair and navy may be; jaw side; bow);
  - the box of the concept front view that is projected without the material test (cream top with its navy panels, skirt).
- No GUI work: everything is reproducible from `input/`.

## Decisions worth knowing
- **Star side.** The canon picture has the star on the viewer's left, which is Molly's right lapel. The model follows the picture.
- **Two materials, two draw calls per LOD** (limit 3): `Molly_Body` and `Molly_Glow`. One 1024 texture serves base colour and the star's emissive. 2048 was not needed: the concept face is only about 170 px wide, the atlas gives it about 290 px.
- **JPEG atlas** (about 0.3 MB instead of 1.2 MB as PNG). Swap the encoder in `post.mjs` if a lossless atlas is wanted.
- **meshopt + quantisation**, like the other heroes in `client/public/models/`; the game loader already has the decoder. `node post.mjs raw.glb out.glb --plain` writes an uncompressed file.
- **v2's goggles are not in v3**: the picture the mesh was made from has none (the approved outfit sheet does, see Known defects). The game must not look for `Molly_Goggles`.
- **No painted glow round the star.** The glow is the star's emissive only; with the star mesh hidden the lapel is clean.
- **Shoes are paint on the TRELLIS shoe shape**: the strap is not geometry.
- **Rest pose**: arms hang at about 60 degrees below horizontal (the TRELLIS pose), not 45.

## Licences
| Part | Source | Licence |
|---|---|---|
| Raw mesh (geometry only) | TRELLIS v1 (`trellis-community/TRELLIS` Hugging Face Space), run on our own concept picture | TRELLIS code and weights: MIT. The Space bakes the raw texture with NVIDIA nvdiffrast (NVIDIA Source Code License: non-commercial, research/evaluation only), so **that texture is not used at all**: the build imports a geometry-only copy (`common.geometry_only_glb`) and no step reads the raw image. The shipped atlas comes only from the concept views (projection) and from rules (region colours, ambient occlusion, painted parts); nvdiffrast output is not in it. The raw GLB stays a build input and is not shipped |
| Concept views `input/molly_*.png` | Gemini, cropped from `docs/art/concepts/03_molly_A-from-reference.jpg` (PROVENANCE row 21); a generated character, no photo of a real child | project asset |
| Outfit view `input/molly_turn_v2_front.png` | Gemini, crop (90, 30, 660, 1110) of `docs/art/concepts/round4/03_molly_turn_v2.jpg` | project asset |
| 8 animation clips | Quaternius Ultimate Space Kit (`art/models/_sources/astro_frog.glb`), animation keys only, retargeted | CC0 |
| `retarget.py` | copied unchanged from Molly v2 | own work |
| Everything else in `src/` | own work | project |
| Tools | Blender 5.3 as `bpy` (GPL, tool only), numpy, Pillow, gltf-transform, meshoptimizer, sharp, three.js, Playwright | free / open source |

## Known defects (after polish pass 2)
- What no concept view shows (top of the head, undersides, her left side beyond the mirrored view) is a flat region colour with shading, no painted detail.
- Skin weights differ a little from the first v3: the "hair below the chin" test in `s4_rig.py` reads the atlas, and finds 908 vertices instead of 942. Positions, normals, UVs, triangles, morphs, bones, names and all clip keys are byte-identical; no tearing was seen in the 8 clips.
- The polo collar, laces and strap are paint, not geometry.
- The safety goggles of the approved sheet are not modelled (STYLE_LOCK wants them as a separate mesh).
- Seen from below, the inside of the coat is a closed grey "floor" with a dark block under the skirt (visible in the last Death frame).
- The coat hem follows the legs (55 %), so in Jump_Idle, Run and Death the hem stretches with the stride; no tearing was found in any of the 8 clips.
- Not checked in the game itself: only in the review renderer (`renders/`).
