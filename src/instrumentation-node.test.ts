import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ warm: vi.fn(), sweep: vi.fn() }));
vi.mock('@/modules/auth', () => ({ warmAuth: state.warm }));
vi.mock('@/modules/issues/server', () => ({ sweepCovers: state.sweep }));

import { startNode } from './instrumentation-node';

describe('startNode (admin-login AC-03, review 2026-11-28 F7)', () => {
  it('does not wait for the session warm-up: a silent database never holds up the public site', async () => {
    state.warm.mockReturnValue(new Promise(() => {}));
    state.sweep.mockResolvedValue(0);
    const outcome = await Promise.race([
      startNode().then(() => 'started'),
      new Promise((r) => setTimeout(() => r('still waiting'), 200)),
    ]);
    expect(outcome).toBe('started');
    expect(state.warm).toHaveBeenCalledOnce();
  });
});
