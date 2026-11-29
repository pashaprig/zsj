import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-dom', async (orig) => ({ ...(await orig<typeof import('react-dom')>()), useFormStatus: () => state.status }));
const state = vi.hoisted(() => ({ status: { pending: false } }));


import { FocusOnAnswer, shouldFocus } from './form-bits';

describe('shouldFocus — focus moves to the notices on a refusal (SCR-02 validation, review F16)', () => {
  it.each([
    ['a field refusal', { kind: 'invalid' }, true],
    ['a conflict', { kind: 'conflict' }, true],
    ['a failure', { kind: 'error' }, true],
    ['an accepted send', { kind: 'ok' }, false],
    ['no answer yet', undefined, false],
  ])('%s → %s', (_n, answer, expected) => {
    expect(shouldFocus(answer)).toBe(expected);
  });

  it('renders a focusable container for the notices', () => {
    const out = renderToStaticMarkup(
      <FocusOnAnswer answer={undefined}>
        <p>notice</p>
      </FocusOnAnswer>,
    );
    expect(out).toMatch(/^<div[^>]*tabindex="-1"/);
    expect(out).toContain('<p>notice</p>');
  });
});
