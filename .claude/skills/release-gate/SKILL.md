---
name: release-gate
description: Use on Friday before the Saturday build: run all gates and decide go/no-go.
---

# release-gate

Run `npm run check`, `npm run test:e2e`, golden screenshots, perf budget; collect science-gate, safety-gate, ux5-gate verdicts for touched features; update CHANGELOG and PLAYTEST_SATURDAY.md; record GO/NO-GO in `docs/ops/GATES.md`.
