# Asset pipeline (VS-03)

- `budgets.json`: limits per asset class (hero / game / prop) and per-asset overrides. Hero row = `docs/art/STYLE_LOCK.md`.
- `measure.mjs` / `report.mjs`: read every .glb/.gltf in `art/models` and `client/public/models` with `@gltf-transform/core`; `node tools/assets/report.mjs` prints measured vs limit and exits 1 on a violation. `tests/assets/budget.test.ts` runs it inside `npm run check` (about 1 s).
- `optimize.mjs`: offline dedup + prune + resize + meshopt (+ KTX2 when `toktx` exists). Run by hand; outputs are committed. CI never needs an encoder.
- KTX2 decoder smoke: `tests/e2e/ktx2-decoder.spec.ts` (Playwright, test-only page, Low and Medium presets). The client does NOT load KTX2 yet; wiring `KTX2Loader` into `client/src/modelLib.ts` is a follow-up after Saturday 20:00 Warsaw.
- Licences: gltf-transform core/extensions/functions MIT, meshoptimizer MIT, KTX-Software `toktx` Apache-2.0 (external binary, not a dependency), `sharp` 0.35.5 Apache-2.0 (transitive via gltf-transform functions; its prebuilt libvips is LGPL-3.0, dev machine only, never shipped), three.js Basis transcoder (already bundled with three) MIT/Apache-2.0.
