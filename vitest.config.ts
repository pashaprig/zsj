import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const LATENCY = 'tests/**/*-latency.int.test.ts';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    testTimeout: 30_000,
    // beforeAll builds a fresh PGlite + pgvector per integration file; under a parallel run that outlasts 10 s.
    hookTimeout: 60_000,
    // next-intl's ESM imports `next/navigation` without an extension; let Vite resolve it (render tests).
    server: { deps: { inline: ['next-intl'] } },
    projects: [
      {
        extends: true,
        test: {
          name: 'default',
          include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
          exclude: [LATENCY, '**/node_modules/**'],
          sequence: { groupOrder: 0 },
        },
      },
      {
        // spec §6 latency targets: measured after every other file has finished and one file at a time,
        // so the rest of the suite does not compete for the CPU (thresholds stay as the spec sets them).
        extends: true,
        test: {
          name: 'latency',
          include: [LATENCY],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
