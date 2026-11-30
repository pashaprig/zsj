import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-dom', async (orig) => ({ ...(await orig<typeof import('react-dom')>()), useFormStatus: () => state.status }));
const state = vi.hoisted(() => ({ status: { pending: false } }));


import { ADMIN_STRINGS } from '../../_lib/strings';
import { FocusOnAnswer, FormActions, shouldFocus } from './form-bits';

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

describe('FormActions while sending (SCR-05 pending, review F9)', () => {
  it('disables the submit button and «Скасувати» while pending', () => {
    state.status = { pending: true };
    const out = renderToStaticMarkup(<FormActions label="Видалити" pendingLabel="Видалення…" cancelHref="/admin/issues" />);
    expect(out).toContain('Видалення…');
    expect(out).not.toContain('href="/admin/issues"');
    expect(out.match(/disabled=""/g)).toHaveLength(2);
    expect(out).toContain(ADMIN_STRINGS.form.cancel);
  });

  it('offers «Скасувати» as a link otherwise', () => {
    state.status = { pending: false };
    const out = renderToStaticMarkup(<FormActions label="Видалити" pendingLabel="Видалення…" cancelHref="/admin/issues" />);
    expect(out).toContain('href="/admin/issues"');
    expect(out.match(/disabled=""/g)).toBeNull();
  });
});
