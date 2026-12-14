---
name: perf-budget
description: Use before merging rendering or asset changes: check frame time, draw calls, triangles and texture memory against budgets.
---

# perf-budget

Budgets (modern laptops, main preset): p95 frame ≤ 20 ms, draw calls ≤ 400, triangles ≤ 1.2M, textures ≤ 384 MB; fallback preset must still run. Measure with the perf HUD / renderer.info on the stress scene; write numbers into the PR.
