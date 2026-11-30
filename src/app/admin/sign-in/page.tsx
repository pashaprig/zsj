import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE_NAME, checkSession, getAuthStatus, safeReturnTarget } from '@/modules/auth';
import { ADMIN_STRINGS } from '../_lib/strings';
import { SignInForm } from './sign-in-form';

export const metadata: Metadata = { title: ADMIN_STRINGS.signIn.title };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);

/**
 * SCR-01 — the sign-in page, open to Visitors (allow-listed in the structural guard test). The same
 * page answers every Admin address a Visitor opens (AC-04).
 */
export default async function SignInPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const unavailable = getAuthStatus() === 'unavailable';
  if (!unavailable && checkSession((await cookies()).get(SESSION_COOKIE_NAME)?.value).kind === 'valid') {
    redirect('/admin');
  }
  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
      <p className="text-sm font-medium text-muted-foreground">{ADMIN_STRINGS.brand}</p>
      <h1 className="text-2xl font-bold">{ADMIN_STRINGS.signIn.heading}</h1>
      <SignInForm unavailable={unavailable} expired={one(params.expired) === '1'} next={safeReturnTarget(one(params.next))} />
    </div>
  );
}
