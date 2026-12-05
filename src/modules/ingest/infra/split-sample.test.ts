import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { tagKey } from '@/modules/issues';
import { proposeSplit } from '../domain/split-proposal';
import { readDocx } from './docx-reader';

// The sample is gitignored (real readers' letters): the test runs where the file is present and is skipped
// otherwise. Only the expected titles are committed (tests/fixtures/docx/). On failure, print nothing but
// counts and the expected titles — never the file's text.
const SAMPLE = fileURLToPath(new URL('../../../../newspappers/11.2026/11 rus 2026.docx', import.meta.url));
const TITLES = fileURLToPath(
  new URL('../../../../tests/fixtures/docx/issue-11-2026-ru.titles.json', import.meta.url),
);
const REQUIRED_RECALL = 0.9; // spec §6: ≥ 90% of the article titles matched
const REQUIRED_PRECISION = 0.8; // guards against a proposal that simply calls every paragraph a title

/** tagKey-style comparison, also blind to quotes, dashes and stray spaces (they vary in the print layout). */
const normalise = (text: string) => tagKey(text).replace(/[^\p{L}\p{N}]+/gu, '');

type Fixture = { titles: (string | null)[] };

describe('split proposal on the sample Russian variant of Issue №11 (spec §6)', () => {
  it.skipIf(!existsSync(SAMPLE))('matches at least 90% of the expected article titles', async () => {
    const expected = (JSON.parse(readFileSync(TITLES, 'utf8')) as Fixture).titles;
    const proposal = proposeSplit(await readDocx(readFileSync(SAMPLE)));
    expect(proposal.kind).toBe('articles');
    if (proposal.kind !== 'articles') return;

    const proposed = proposal.articles.filter((a) => !a.fragment).map((a) => normalise(a.title));
    const remaining = new Map<string, number>();
    for (const title of proposed) remaining.set(title, (remaining.get(title) ?? 0) + 1);

    const missed: string[] = [];
    let matched = 0;
    expected.forEach((title, position) => {
      if (title === null) {
        // names a private person: matched by position only
        if (position < proposed.length) matched += 1;
        else missed.push(`#${position + 1} (by position)`);
        return;
      }
      const key = normalise(title);
      const left = remaining.get(key) ?? 0;
      if (left > 0) {
        remaining.set(key, left - 1);
        matched += 1;
      } else missed.push(title);
    });

    const recall = matched / expected.length;
    const precision = matched / proposed.length;
    expect(
      recall,
      `matched ${matched} of ${expected.length} expected titles (${proposed.length} proposed); missed: ${missed.join(' | ')}`,
    ).toBeGreaterThanOrEqual(REQUIRED_RECALL);
    expect(precision, `${matched} of ${proposed.length} proposed titles are expected ones`).toBeGreaterThanOrEqual(
      REQUIRED_PRECISION,
    );
  });
});
