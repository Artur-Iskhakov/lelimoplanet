import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  testIgnore: 'golden.spec.ts', // run by playwright.golden.config.ts (npm run test:golden)
  timeout: 90_000,
  // 1 worker: software WebGL is CPU-bound and the CI runners have 2 cores. CI splits the tests into shards instead (ci.yml).
  // fullyParallel lets --shard split a file test by test (littlepath alone is half the e2e time); with 1 worker the tests
  // still run one after another. Every test must stand alone (own server via startServer), as they all do today.
  fullyParallel: true,
  workers: 1,
  // one line per test with its duration (CI default is 'dot'): the CI log shows which shard is slow
  reporter: 'list',
  // CI machines have a software GPU and slow CPUs: a timing test that fails once is retried (and reported as flaky)
  retries: process.env.CI ? 2 : 0,
  use: {
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
    viewport: { width: 1100, height: 620 },
  },
});
