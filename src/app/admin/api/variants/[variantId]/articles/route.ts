import { uploadVariantFile } from '@/modules/ingest/server';
import { NotFoundError, ValidationError } from '@/shared/errors';
import { adminRoute } from '../../../../_lib/guard';
import { WORD_LIMIT, fileBytes, isUuid, json, readUpload, respond } from '../../../_lib/upload';

export const dynamic = 'force-dynamic';

/** uploadVariantFile (openapi): the session first, then the 10 MB cap, then the form (ADR-0005). */
export async function POST(req: Request, ctx: { params: Promise<{ variantId: string }> }): Promise<Response> {
  return adminRoute(async (session) => {
    try {
      const { variantId } = await ctx.params;
      if (!isUuid(variantId)) throw new NotFoundError('The variant does not exist');
      const form = await readUpload(req, WORD_LIMIT);
      const bytes = await fileBytes(form, 'file');
      if (!bytes) throw new ValidationError('A file is required', { file: { reason: 'file_required' } });
      const preview = await uploadVariantFile({ variantId, sessionId: session.id, bytes });
      return json(
        {
          preview: {
            variant_id: preview.variantId,
            version: preview.version,
            article_count: preview.articleCount,
            replaces: preview.replaces,
          },
        },
        200,
      );
    } catch (err) {
      return respond(err);
    }
  });
}
