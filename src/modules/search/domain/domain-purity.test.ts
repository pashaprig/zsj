import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('search/domain purity (CLAUDE.md hard rule)', () => {
  const files = readdirSync(__dirname).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

  it.each(files)('%s imports no next/*, Drizzle or fs', (file) => {
    const source = readFileSync(join(__dirname, file), 'utf8');
    const specifiers = [...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!);
    for (const s of specifiers) {
      expect(s).not.toMatch(/^next(\/|$)/);
      expect(s).not.toMatch(/drizzle/);
      expect(s).not.toMatch(/^(node:)?fs(\/|$)/);
    }
  });
});
