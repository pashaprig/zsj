import { warmAuth } from '@/modules/auth';
import { sweepCovers } from '@/modules/issues/server';

const failed = (event: string, err: unknown) =>
  console.error(JSON.stringify({ event, error: err instanceof Error ? err.name : 'unknown' }));

/**
 * Node-runtime startup work (see instrumentation.ts). Each step logs its own failure and never throws —
 * the public site must boot whatever happens to auth or the disk (admin-login AC-03).
 */
export async function startNode(): Promise<void> {
  try {
    await warmAuth();
  } catch (err) {
    failed('auth.warm_up.failed', err);
  }
  try {
    await sweepCovers();
  } catch (err) {
    failed('issues.cover.sweep.failed', err);
  }
}
