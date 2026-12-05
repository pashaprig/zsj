import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SESSION_COOKIE_NAME, checkSession } from '@/modules/auth';
import { UnauthorizedError, toErrorResponse } from '@/shared/errors';

/**
 * The Admin area lock (feature ADR-0002). Every Admin page calls requireAdminPage first; every
 * Admin action returns through adminAction and every route handler through adminRoute; the structural test (tests/admin-guard.test.ts)
 * fails the build when one forgets.
 */

import { SESSION_ENDED, type SessionEnded } from './session-ended';

export { SESSION_ENDED, type SessionEnded };

export type AdminSession = { id: string; signedInAt: Date; expiresAt: Date };

async function sessionCookie(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE_NAME)?.value;
}

/** A valid Admin session, or a redirect to the sign-in form that returns here (AC-04, AC-09). */
export async function requireAdminPage(path: string): Promise<AdminSession> {
  const result = checkSession(await sessionCookie());
  if (result.kind === 'valid') return result.session;
  const expired = result.kind === 'expired' ? '&expired=1' : '';
  redirect(`/admin/sign-in?next=${encodeURIComponent(path)}${expired}`);
}

/**
 * Refuse a request another site made the browser send (sad.md §8 Cross-site forgery): its Origin
 * is not this site, or Sec-Fetch-Site says it is not same-origin. A request with neither header
 * (a script) passes here and is judged by the session check alone.
 */
export async function requireSameOrigin(): Promise<boolean> {
  const h = await headers();
  const site = h.get('sec-fetch-site');
  if (site !== null && site !== 'same-origin') return false;
  const origin = h.get('origin');
  if (origin === null) return true;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  try {
    return host !== null && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** A valid Admin session for an action, or SESSION_ENDED — after which the action does nothing (AC-05). */
export async function requireAdminAction(): Promise<AdminSession | SessionEnded> {
  if (!(await requireSameOrigin())) return SESSION_ENDED;
  const result = checkSession(await sessionCookie());
  return result.kind === 'valid' ? result.session : SESSION_ENDED;
}

/** The refusal of an Admin route handler: 401 with the fixed envelope, no detail. */
export function refuseRoute(): Response {
  const { status, body } = toErrorResponse(new UnauthorizedError('Session ended'));
  return Response.json(body, { status });
}

/**
 * Run an Admin server action's body only with a valid same-origin session; otherwise SESSION_ENDED and
 * the body never runs (AC-12). Every Admin action returns through it as its first statement — the
 * structural test checks — so no branch can be dropped by mistake.
 */
export async function adminAction<T>(body: (session: AdminSession) => Promise<T>): Promise<T | SessionEnded> {
  const session = await requireAdminAction();
  if (session === SESSION_ENDED) return SESSION_ENDED;
  return body(session);
}

/** The same for an Admin route handler: without a session the answer is the 401 envelope and the body never runs. */
export async function adminRoute(body: (session: AdminSession) => Promise<Response>): Promise<Response> {
  const session = await requireAdminAction();
  if (session === SESSION_ENDED) return refuseRoute();
  return body(session);
}
