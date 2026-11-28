import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ADMIN_STRINGS as S, minutesPhrase } from '../_lib/strings';
import { INITIAL_SIGN_IN_STATE, type SignInFormState } from './form-state';
import { SignInFormView } from './sign-in-form';

function view(opts: { state?: SignInFormState; unavailable?: boolean; expired?: boolean; pending?: boolean; next?: string }) {
  return renderToStaticMarkup(
    <SignInFormView
      state={opts.state ?? INITIAL_SIGN_IN_STATE}
      unavailable={opts.unavailable ?? false}
      expired={opts.expired ?? false}
      pending={opts.pending ?? false}
      next={opts.next ?? '/admin'}
    />,
  );
}

const alerts = (html: string) => html.match(/role="alert"/g)?.length ?? 0;

describe('minutesPhrase (AC-07 plural forms)', () => {
  it.each([
    [1, '1 хвилину'],
    [2, '2 хвилини'],
    [4, '4 хвилини'],
    [5, '5 хвилин'],
    [11, '11 хвилин'],
    [12, '12 хвилин'],
    [15, '15 хвилин'],
    [21, '21 хвилину'],
  ])('%i → %s', (n, text) => {
    expect(minutesPhrase(n)).toBe(text);
  });
});

describe('SCR-01 sign-in form states', () => {
  it('default: heading, one password field, «Увійти», validated next, no alert', () => {
    const html = view({ next: '/admin/issues' });
    expect(html.match(/<input/g)).toHaveLength(2); // password + hidden next
    expect(html).toMatch(/<input[^>]*type="password"[^>]*>/);
    expect(html).toMatch(/autoComplete="current-password"|autocomplete="current-password"/);
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="next"[^>]*value="\/admin\/issues"/);
    expect(html).toContain(`>${S.signIn.submit}<`);
    expect(alerts(html)).toBe(0);
  });

  it('validation: «Введіть пароль» under the field, field invalid (AC-02)', () => {
    const html = view({ state: { kind: 'empty' } });
    expect(html).toContain('Введіть пароль');
    expect(html).toMatch(/aria-invalid="true"/);
    expect(html).toMatch(/aria-describedby="password-message"/);
    expect(alerts(html)).toBe(1);
  });

  it('error: «Неправильний пароль» with no hint (AC-02)', () => {
    const html = view({ state: { kind: 'wrong' } });
    expect(html).toContain('Неправильний пароль');
    expect(alerts(html)).toBe(1);
  });

  it('error + pause-started: the field message and the pause alert (AC-07)', () => {
    const html = view({ state: { kind: 'pause_started' } });
    expect(html).toContain('Неправильний пароль');
    expect(html).toContain(S.signIn.pauseStarted);
    expect(html).not.toMatch(/<input[^>]*disabled=""/);
  });

  it('paused: «Забагато спроб» with the minutes left, form enabled (AC-07)', () => {
    const html = view({ state: { kind: 'paused', minutesLeft: 12 } });
    expect(html).toContain('Забагато спроб. Спробуйте через 12 хвилин.');
    expect(html).not.toContain('Неправильний пароль');
    expect(html).not.toMatch(/<input[^>]*disabled=""/);
  });

  it('session-expired: the note above the form while nothing was submitted (AC-09)', () => {
    expect(view({ expired: true })).toContain(S.signIn.sessionExpired);
    expect(view({ expired: true, state: { kind: 'wrong' } })).not.toContain(S.signIn.sessionExpired);
  });

  it('unavailable: the destructive alert, disabled field and button, and it wins over every other notice (AC-03)', () => {
    const cases: { unavailable: boolean; state: SignInFormState }[] = [
      { unavailable: true, state: INITIAL_SIGN_IN_STATE },
      { unavailable: false, state: { kind: 'unavailable' } },
      { unavailable: true, state: { kind: 'paused', minutesLeft: 3 } },
    ];
    for (const { unavailable, state } of cases) {
      const html = view({ unavailable, expired: true, state });
      expect(html).toContain(S.signIn.unavailable);
      expect(html).not.toContain(S.signIn.sessionExpired);
      expect(html).not.toContain('Забагато спроб');
      expect(html).toMatch(/<input[^>]*type="password"[^>]*disabled=""/);
      expect(html).toMatch(/<button[^>]*disabled=""/);
      expect(alerts(html)).toBe(1);
    }
  });

  it('pending: «Вхід…», button disabled, field read-only', () => {
    const html = view({ pending: true });
    expect(html).toContain(S.signIn.pending);
    expect(html).toMatch(/<button[^>]*disabled=""/);
    expect(html).toMatch(/<input[^>]*type="password"[^>]*readOnly=""|<input[^>]*readonly=""/i);
  });

  it('never puts a password into the page', () => {
    const html = view({ state: { kind: 'wrong' } });
    expect(html).not.toMatch(/type="password"[^>]*value=/);
  });
});
