import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'], exclude: ['tests/e2e/**', 'node_modules/**'],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 30_000,
    pool: 'forks',
    fileParallelism: true,
    // real-server timing tests can miss a deadline on a slow CI machine: one retry there (reported as flaky)
    retry: process.env.CI ? 1 : 0,
  },
});
