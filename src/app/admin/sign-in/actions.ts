'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE_NAME, signIn } from '@/modules/auth';
import { getEnv } from '@/shared/env';
import { requireSameOrigin } from '../_lib/guard';
import { INITIAL_SIGN_IN_STATE, type SignInFormState } from './form-state';

/**
 * The sign-in form's action (sad.md §6 flow 1). Open to Visitors, so it checks only the origin;
 * on success it sets the session cookie and redirects to the safe Admin area target.
 */
export async function signInAction(_previous: SignInFormState, formData: FormData): Promise<SignInFormState> {
  if (!(await requireSameOrigin())) return INITIAL_SIGN_IN_STATE;
  const password = formData.get('password');
  const next = formData.get('next');
  const result = await signIn({
    password: typeof password === 'string' ? password : '',
    rawAddress: (await headers()).get('x-real-ip') ?? undefined,
    next: typeof next === 'string' ? next : undefined,
  });

  switch (result.kind) {
    case 'ok':
      (await cookies()).set(SESSION_COOKIE_NAME, result.cookieValue, {
        httpOnly: true,
        secure: getEnv().NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/admin',
        expires: result.expiresAt,
      });
      redirect(result.returnTo);
    case 'wrong':
      return { kind: result.pauseStarted ? 'pause_started' : 'wrong' };
    case 'paused':
      return { kind: 'paused', minutesLeft: result.minutesLeft };
    default:
      return { kind: result.kind };
  }
}
