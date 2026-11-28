/**
 * Next.js startup hook: read the auth configuration and warm the Admin session cache, so the first
 * session check after a restart does not wait for the database (admin-login sad.md §11 risk 6).
 * Errors are logged, never thrown — the public site must boot whatever happens to auth (AC-03).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try {
    const { warmAuth } = await import('@/modules/auth');
    await warmAuth();
  } catch (err) {
    console.error(JSON.stringify({ event: 'auth.warm_up.failed', error: err instanceof Error ? err.name : 'unknown' }));
  }
}
