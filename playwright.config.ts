import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  testIgnore: 'golden.spec.ts', // run by playwright.golden.config.ts (npm run test:golden)
  timeout: 90_000,
  workers: 1,
  // CI machines have a software GPU and slow CPUs: a timing test that fails once is retried (and reported as flaky)
  retries: process.env.CI ? 2 : 0,
  use: {
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
    viewport: { width: 1100, height: 620 },
  },
});
