import { formatIssueKey } from '@/modules/issues';
import { addVariant } from '@/modules/issues/server';
import { SESSION_ENDED, refuseRoute, requireAdminAction } from '../../../../../_lib/guard';
import { fileBytes, json, readUpload, respond, variantBody } from '../../../../_lib/upload';

export const dynamic = 'force-dynamic';

/** addVariant (openapi): the session first, then the size cap, then the form (ADR-0005). */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ key: string; language: string }> },
): Promise<Response> {
  const session = await requireAdminAction();
  if (session === SESSION_ENDED) return refuseRoute();
  try {
    const { key, language } = await ctx.params;
    const form = await readUpload(req);
    const added = await addVariant({ key, language, cover: await fileBytes(form, 'cover') });
    return json({ issue_key: formatIssueKey(added.key), variant: variantBody(added.variant) }, 201);
  } catch (err) {
    return respond(err);
  }
}
