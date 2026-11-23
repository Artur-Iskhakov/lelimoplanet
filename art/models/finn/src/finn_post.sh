#!/bin/bash
# build -> patch -> gltf-transform (dedup, prune; no Draco/meshopt: the game's loader has no decoders yet)
set -e
cd "$(dirname "$0")/.."
PY=${PY:-/tmp/claude-0/bpyenv/bin/python}
npx --yes @gltf-transform/cli copy ../../../client/public/models/astro_frog.glb build/astro_frog_plain.glb 2>&1 | tail -1
$PY src/finn_build.py | grep -E "tris|clips|wrote"
$PY src/finn_patch.py build/finn_raw.glb build/finn_patched.glb
npx --yes @gltf-transform/cli dedup build/finn_patched.glb build/finn_dedup.glb 2>&1 | tail -1
npx --yes @gltf-transform/cli prune build/finn_dedup.glb finn_v2.glb 2>&1 | tail -1
npx --yes @gltf-transform/cli inspect finn_v2.glb > build/inspect.txt 2>&1 || true
