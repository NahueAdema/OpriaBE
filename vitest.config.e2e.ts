import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // Every suite creates real rows in the same database. Running files in
    // parallel makes the notification worker pick jobs from unrelated suites.
    fileParallelism: false,
    // Dev and prod share a remote Neon database; allow for network latency.
    // The availability suite creates two tenants and five staff in beforeAll.
    testTimeout: 30_000,
    hookTimeout: 45_000,
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATABASE_URL:
        process.env.DATABASE_URL ??
        'postgres://opria:opria@127.0.0.1:5433/opria_test',
      JWT_ACCESS_SECRET:
        process.env.JWT_ACCESS_SECRET ??
        'test-secret-with-at-least-32-characters!!',
    },
  },
});
