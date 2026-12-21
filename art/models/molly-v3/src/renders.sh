#!/bin/bash
# Review renders for Molly v3 (three.js in headless Chromium, SwiftShader). usage: ./renders.sh [glb]
set -e
cd "$(dirname "$0")"
GLB=${1:-../molly_v3.glb}; OUT=../renders; TMP=${MOLLY_BUILD:-../build}/shots; mkdir -p $OUT $TMP
V2=${V2_GLB:-$TMP/molly_v2.glb}
[ -f "$V2" ] || git show 26744db505523a5f90d564b90fb21edb65ca7ac9:art/models/molly/molly_v2.glb > "$V2"
N='"light":"neutral"'
node render.cjs $GLB $TMP/front.png "{$N,\"w\":620,\"h\":1024,\"region\":[0.5,1.06],\"fov\":12,\"views\":[{\"yaw\":0}]}" | tee $TMP/info.json | cut -c1-80
node render.cjs $V2  $TMP/v2front.png "{$N,\"w\":620,\"h\":1024,\"region\":[0.5,1.06],\"fov\":12,\"views\":[{\"yaw\":0}]}" > /dev/null
for L in 0 1; do node render.cjs $GLB $TMP/tt$L.png "{$N,\"lod\":$L,\"w\":480,\"h\":760,\"views\":[{\"yaw\":0},{\"yaw\":45},{\"yaw\":90},{\"yaw\":180}]}" > /dev/null; done
node render.cjs $GLB $TMP/face.png "{$N,\"region\":[0.865,0.205],\"fov\":20,\"w\":480,\"h\":480,\"views\":[{\"yaw\":0},{\"yaw\":30},{\"yaw\":-30},{\"yaw\":90}]}" > /dev/null
node render.cjs $GLB $TMP/poses1.png "{$N,\"w\":400,\"h\":640,\"region\":[0.5,1.25],\"views\":[{\"yaw\":25,\"clip\":\"Idle\",\"t\":0.3},{\"yaw\":25,\"clip\":\"Walk\",\"t\":0.2},{\"yaw\":25,\"clip\":\"Walk\",\"t\":0.7},{\"yaw\":25,\"clip\":\"Run\",\"t\":0.14},{\"yaw\":25,\"clip\":\"Run\",\"t\":0.42}]}" > /dev/null
node render.cjs $GLB $TMP/poses2.png "{$N,\"w\":400,\"h\":640,\"region\":[0.5,1.25],\"views\":[{\"yaw\":25,\"clip\":\"Wave\",\"t\":0.5},{\"yaw\":25,\"clip\":\"Wave\",\"t\":1.0},{\"yaw\":25,\"clip\":\"Punch\",\"t\":0.3},{\"yaw\":25,\"clip\":\"Punch\",\"t\":0.45},{\"yaw\":90,\"clip\":\"Walk\",\"t\":0.2}]}" > /dev/null
node render.cjs $GLB $TMP/poses3.png "{$N,\"w\":400,\"h\":640,\"region\":[0.5,1.25],\"views\":[{\"yaw\":90,\"clip\":\"Run\",\"t\":0.14},{\"yaw\":180,\"clip\":\"Run\",\"t\":0.42},{\"yaw\":155,\"clip\":\"Wave\",\"t\":1.0},{\"yaw\":90,\"clip\":\"Punch\",\"t\":0.4},{\"yaw\":180,\"clip\":\"Walk\",\"t\":0.7}]}" > /dev/null
node render.cjs $GLB $TMP/poses4.png "{$N,\"w\":400,\"h\":640,\"region\":[0.62,1.95],\"views\":[{\"yaw\":25,\"clip\":\"Jump_Idle\",\"t\":0.25},{\"yaw\":90,\"clip\":\"Jump_Idle\",\"t\":0.25},{\"yaw\":25,\"clip\":\"HitReact\",\"t\":0.16},{\"yaw\":30,\"clip\":\"Death\",\"t\":0.25},{\"yaw\":0,\"pitch\":40,\"clip\":\"Death\",\"t\":0.76}]}" > /dev/null
M='"region":[0.865,0.205],"fov":20,"w":320,"h":320'
node render.cjs $GLB $TMP/morph1.png "{$N,$M,\"views\":[{\"yaw\":0},{\"yaw\":0,\"morph\":{\"happy\":1}},{\"yaw\":0,\"morph\":{\"laugh\":1}},{\"yaw\":0,\"morph\":{\"surprised\":1}},{\"yaw\":0,\"morph\":{\"thinking\":1}}]}" > /dev/null
node render.cjs $GLB $TMP/morph2.png "{$N,$M,\"views\":[{\"yaw\":0,\"morph\":{\"sad\":1}},{\"yaw\":0,\"morph\":{\"determined\":1}},{\"yaw\":0,\"morph\":{\"blink\":1}},{\"yaw\":0,\"morph\":{\"mouth_open\":1}},{\"yaw\":30,\"morph\":{\"blink\":1,\"happy\":1}}]}" > /dev/null
# game scale: the character 64 px and 128 px tall, LOD0 and LOD1, third-person angles
for PX in 64 128; do for L in 0 1; do
  H=$((PX * 115 / 100)); node render.cjs $GLB $TMP/px${PX}_$L.png "{$N,\"lod\":$L,\"w\":$PX,\"h\":$H,\"region\":[0.5,1.15],\"views\":[{\"yaw\":0},{\"yaw\":45},{\"yaw\":180},{\"yaw\":135,\"clip\":\"Walk\",\"t\":0.2},{\"yaw\":25,\"clip\":\"Run\",\"t\":0.14},{\"yaw\":20,\"clip\":\"Wave\",\"t\":1.0}]}" > /dev/null
done; done
${PY:-python3} compose_renders.py $TMP $OUT
