#!/bin/bash
# build -> patch -> gltf-transform (dedup, prune; no Draco/meshopt: the game's loader has no decoders yet)
set -e
cd "$(dirname "$0")/.."
PY=${PY:-/tmp/claude-0/bpyenv/bin/python}
npx --yes @gltf-transform/cli copy ../../../client/public/models/astro_frog.glb build/astro_frog_plain.glb 2>&1 | tail -1
$PY src/barbara_build.py | grep -E "tris|clips|wrote"
$PY src/barbara_patch.py build/barbara_raw.glb build/barbara_patched.glb
npx --yes @gltf-transform/cli dedup build/barbara_patched.glb build/barbara_dedup.glb 2>&1 | tail -1
npx --yes @gltf-transform/cli prune build/barbara_dedup.glb barbara_v1.glb 2>&1 | tail -1
npx --yes @gltf-transform/cli inspect barbara_v1.glb > build/inspect.txt 2>&1 || true
