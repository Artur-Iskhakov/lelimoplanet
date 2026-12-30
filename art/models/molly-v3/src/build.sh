#!/bin/bash
# Molly v3: full rebuild from input/ (about 5 minutes on 4 CPU cores, no GPU).
# Needs: python 3.13 with `pip install bpy` (Blender 5.3 as a module), numpy, Pillow; node with the repo's node_modules
# (@gltf-transform/*, meshoptimizer, sharp, three, playwright for the renders).
# Intermediate files go to $MOLLY_BUILD (default ../build, git-ignored).
set -e
cd "$(dirname "$0")"
PY=${PY:-python3}
export MOLLY_BUILD=${MOLLY_BUILD:-$(pwd)/../build}
mkdir -p "$MOLLY_BUILD"
Q='INFO|Draco|MeshOpt|Deprecat|use_nodes|Read blend|Saved as|^$'
echo "== 1/6 clean + reduce";       $PY s1_mesh.py      2>&1 | grep -vE "$Q"
echo "== 2/6 star, UVs, bake";      $PY s2_uv_bake.py   2>&1 | grep -vE "$Q"
echo "== 3/6 register concept";     $PY s3a_register.py 2>&1 | grep -vE "$Q"
echo "== 4/6 paint atlas";          $PY s3_paint.py     2>&1 | grep -vE "$Q"
echo "== 4b outfit";              $PY s3b_outfit.py  2>&1 | grep -vE "$Q"
node decode_clips.mjs ../../_sources/astro_frog.glb "$MOLLY_BUILD/astro_frog_plain.glb"
echo "== 5/6 rig, LOD1, morphs, clips"; $PY s4_rig.py   2>&1 | grep -vE "$Q"
echo "== 6/6 post";                 node post.mjs "$MOLLY_BUILD/raw.glb" ../molly_v3.glb 2>&1 | grep -v "^prune"
echo "== renders"; ./renders.sh ../molly_v3.glb
$PY measure.py ../molly_v3.glb ../BUDGET.md | head -24
