import { warmAuth } from '@/modules/auth';
import { sweepCovers } from '@/modules/issues/server';

const failed = (event: string, err: unknown) =>
  console.error(JSON.stringify({ event, error: err instanceof Error ? err.name : 'unknown' }));

/**
 * Node-runtime startup work (see instrumentation.ts). Each step logs its own failure and never throws —
 * the public site must boot whatever happens to auth or the disk (admin-login AC-03).
 */
export async function startNode(): Promise<void> {
  // Not awaited: Next.js serves nothing until register() returns, and a silent database must not hold
  // up the public site (review 2026-11-28 F7). warm() logs and retries its own failures.
  void Promise.resolve()
    .then(warmAuth)
    .catch((err: unknown) => failed('auth.warm_up.failed', err));
  try {
    await sweepCovers();
  } catch (err) {
    failed('issues.cover.sweep.failed', err);
  }
}
