#!/bin/bash
# build -> patch -> gltf-transform (dedup, prune; no Draco/meshopt: the game's loader has no decoders yet)
set -e
cd "$(dirname "$0")/.."
PY=${PY:-/tmp/claude-0/bpyenv/bin/python}
mkdir -p build
npx --yes @gltf-transform/cli copy ../../../../client/public/models/astro_frog.glb build/astro_frog_plain.glb 2>&1 | tail -1
$PY src/molly_build.py | grep -E "tris|clips|wrote"
$PY src/molly_patch.py build/molly_raw.glb build/molly_patched.glb
npx --yes @gltf-transform/cli dedup build/molly_patched.glb build/molly_dedup.glb 2>&1 | tail -1
npx --yes @gltf-transform/cli prune build/molly_dedup.glb molly_v3c.glb 2>&1 | tail -1
npx --yes @gltf-transform/cli inspect molly_v3c.glb > build/inspect.txt 2>&1 || true
rm -rf build
