import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    testTimeout: 30_000,
    // beforeAll builds a fresh PGlite + pgvector per integration file; under a parallel run that outlasts 10 s.
    hookTimeout: 60_000,
    // next-intl's ESM imports `next/navigation` without an extension; let Vite resolve it (render tests).
    server: { deps: { inline: ['next-intl'] } },
  },
});
