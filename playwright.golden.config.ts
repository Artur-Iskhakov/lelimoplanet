// Golden screenshots (VS-02): `npm run test:golden` compares, `npm run test:golden:update` rewrites tests/golden/.
// Separate from playwright.config.ts: needs a built dist/ and a few minutes of SwiftShader time, so it stays out of `npm run check`.
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: 'golden.spec.ts',
  timeout: 180_000,
  workers: 1,
  retries: 0,
  snapshotPathTemplate: '{testDir}/../golden/{arg}{ext}',
  // pixel-diff threshold: a pixel differs above 0.2 (YIQ colour distance), the image fails above 0.2% differing pixels
  // LEO_GOLDEN_STRICT=1: exact match, so every difference is written to test-results/ (to measure the noise)
  expect: { toMatchSnapshot: process.env.LEO_GOLDEN_STRICT ? { maxDiffPixels: 0, threshold: 0 } : { maxDiffPixelRatio: 0.002, threshold: 0.2 } },
  use: {
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  },
});
