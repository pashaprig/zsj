import { readAdminCover } from '@/modules/issues/server';
import { NotFoundError, toErrorResponse } from '@/shared/errors';
import { SESSION_ENDED, refuseRoute, requireAdminAction } from '../../../_lib/guard';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * getAdminCover (openapi): a Cover copy of any variant — also unpublished — for the Admin list
 * (sad.md flow 5). Guarded and never cached; the public Cover address stays Published-only (AC-11).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ variant: string; size: string }> }): Promise<Response> {
  const session = await requireAdminAction();
  if (session === SESSION_ENDED) return refuseRoute();
  const { variant, size } = await ctx.params;
  const cover = await readAdminCover(variant, size);
  if (!cover) {
    const { status, body } = toErrorResponse(new NotFoundError('Cover not found'));
    return Response.json(body, { status, headers: NO_STORE });
  }
  return new Response(new Uint8Array(cover.bytes), {
    status: 200,
    headers: { ...NO_STORE, 'Content-Type': 'image/webp' },
  });
}
