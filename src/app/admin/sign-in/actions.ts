'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE_GRACE_MS, SESSION_COOKIE_NAME, signIn, signOut } from '@/modules/auth';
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
  let result: Awaited<ReturnType<typeof signIn>>;
  try {
    result = await signIn({
      password: typeof password === 'string' ? password : '',
      rawAddress: (await headers()).get('x-real-ip') ?? undefined,
      next: typeof next === 'string' ? next : undefined,
    });
  } catch (err) {
    // A database error has no other handled path: the form says «unavailable», not a crash (review F8).
    console.error(
      JSON.stringify({ event: 'auth.sign_in.failed', error: err instanceof Error ? err.name : 'unknown' }),
    );
    return { kind: 'unavailable' };
  }

  switch (result.kind) {
    case 'ok':
      (await cookies()).set(SESSION_COOKIE_NAME, result.cookieValue, {
        httpOnly: true,
        secure: getEnv().NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/admin',
        expires: new Date(result.expiresAt.getTime() + SESSION_COOKIE_GRACE_MS),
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

/**
 * «Вийти» (sad.md §6 flow 4): ends this session in every browser, clears the cookie and shows the
 * sign-in form. A sign-out posted from another site changes nothing.
 */
export async function signOutAction(): Promise<void> {
  if (!(await requireSameOrigin())) return;
  const jar = await cookies();
  await signOut(jar.get(SESSION_COOKIE_NAME)?.value);
  jar.delete({ name: SESSION_COOKIE_NAME, path: '/admin' });
  redirect('/admin/sign-in');
}
