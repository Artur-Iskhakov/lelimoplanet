# ADR 003: Plaza within the draw-call and triangle budget (merge by material, per-copy culling)

- Status: accepted (tech-lead, reversible), 2026-12-13
- Context: VS-01 stress test (`tests/e2e/perf-slice.spec.ts`, Medium, 6 avatars, bots on). Budgets: `.claude/skills/perf-budget`, `docs/art/STYLE_LOCK.md` §Budgets (≤ 400 calls, ≤ 1.2 M triangles, ≤ 384 MB textures).

## Context
The first stress run reported 1314 calls / 3.22 M triangles. Two causes:
1. The spec measured the **story intro** camera (a new player starts with it): it hangs 670 m above the island and sees everything.
   At play height on the plaza the same scene was 772 calls / 2.36 M triangles.
2. At play height: the hand-made astronauts were 27 meshes each (×2 with the shadow pass; 12 of them with the crew NPCs: ~450 calls);
   model trees were instanced per 100 m chunk, so a chunk touching the view or the sun's 110 m shadow box drew every tree in
   full in both passes (1.5 M triangles); grass, rocks and the terrain were one island-wide mesh each, never culled.

## Decision
- **Merge by material, same pixels.** `client/src/merge.ts`: `rigidMerge` turns a hand-made rig (avatar, procedural monsters) into
  one skinned mesh per material, each piece bound with weight 1 to the group it hung from (the groups animate it as before);
  `mergeStatic` / `mergeGrouped` merge static props that share a material (plaza, shop, lab, camps, Toy Moon, Zip loot).
  Equal materials that were created per piece (pylons, crates, camp shells, toy colours, portal rings) are now created once.
- **Per-copy culling.** `client/src/culledInstances.ts`: model trees and rocks are tested one by one each frame against the view and
  against "does its shadow reach the view" (sun shadow box + a sphere around the copy and its shadow). Trees beyond the preset's
  `treeLod` use a meshopt-simplified copy of their own mesh (three's `SimplifyModifier`, ≤ 80 % of the triangles or the original is kept;
  leaf cards keep the original). Runs from `Engine.preRender`, so any render (also golden shots) is culled for its own camera.
- **Grass**: blade cones are open-ended (the base caps faced the ground); tufts beyond the preset's `grassR` are not drawn and shrink
  to nothing over the last quarter (no pop). **Terrain**: 6 × 6 tiles sharing one vertex buffer, culled per tile.
- The spec skips the intro (as the other specs do); the overview is reported in the PR, not asserted.
- **Random stream unchanged.** three.js draws a random UUID per new object; the extra objects (tiles, merged meshes,
  per-copy instances) are created inside `quietRandom()` (private generator), and the props keep their per-piece materials
  (`mergeStatic` groups by material settings), so the seeded golden runs roll the same new-player suit colour as before.
- Hero GLB models (Finn, Barbara) are skinned and never merged: `rigidMerge` only folds the hand-made astronaut and monsters.

## Consequences
- Plaza at play height (Medium): ~300 calls, 0.66–0.93 M triangles depending on the camera direction (was 772 / 2.36 M).
  Intro overview: ~510 calls / 1.1 M (was 1410 / 3.25 M); a few seconds once per new player.
- Shadow casting on the merged avatars: accent, glow and visor pieces no longer cast (they sit inside the body's silhouette).
- New hand-made meshes added to an avatar or a procedural monster are merged automatically; a piece that must move or hide
  on its own needs its own group (a bone) or the `skip` list.
- Presets: Low (no shadows, no grass, no model trees), Medium (`grassR` 90 m, `treeLod` 80 m), High (140 m, 120 m).
- Risk: far trees (> `treeLod`) and the Violet Woods' alien trees show their simplified copy; golden diffs vs the base build: noon 0.00 %, sunset 0.04 %, night = the star-field noise the base build has too (art-director review).
