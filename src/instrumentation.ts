/**
 * Next.js startup hook: read the auth configuration and warm the Admin session cache, so the first
 * session check after a restart does not wait for the database (admin-login sad.md §11 risk 6); then sweep
 * the Cover files no variant refers to (issue-create ADR-0002).
 * The work sits behind the `nodejs` branch in its own module, so the edge compilation of this hook never
 * pulls in the database, the disk or sharp (an early `return` is not enough for the bundler).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startNode } = await import('./instrumentation-node');
    await startNode();
  }
}
