import { replaceCover } from '@/modules/issues/server';
import { SESSION_ENDED, refuseRoute, requireAdminAction } from '../../../../_lib/guard';
import { fileBytes, json, readUpload, respond, variantBody } from '../../../_lib/upload';

export const dynamic = 'force-dynamic';

/** replaceCover (openapi): the session first, then the size cap, then the form (ADR-0005). */
export async function PUT(req: Request, ctx: { params: Promise<{ variantId: string }> }): Promise<Response> {
  const session = await requireAdminAction();
  if (session === SESSION_ENDED) return refuseRoute();
  try {
    const { variantId } = await ctx.params;
    const form = await readUpload(req);
    const variant = await replaceCover({ variantId, cover: await fileBytes(form, 'cover') });
    return json({ variant: variantBody(variant) }, 200);
  } catch (err) {
    return respond(err);
  }
}
