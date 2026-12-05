import { getPublicCover } from '@/modules/issues/server';
import { toErrorResponse } from '@/shared/errors';

/** Asks the database on every request whether the variant is Published (ADR-0001, ADR-0002). */
export const dynamic = 'force-dynamic';

/** A Cover may sit in a browser or proxy for at most 60 s after it is replaced or unpublished (ADR-0002). */
const PUBLIC_60S = { 'Cache-Control': 'public, max-age=60' };

/**
 * GET /covers/{lang}/{issueKey}/{size}: a Published variant's Cover with an ETag, 304 when the browser holds
 * the current version, and one identical 404 for every miss — an unpublished variant looks like a missing one.
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ lang: string; key: string; size: string }> },
): Promise<Response> {
  const { lang, key, size } = await ctx.params;
  try {
    const cover = await getPublicCover(lang, key, size, req.headers.get('If-None-Match') ?? undefined);
    const headers = { ...PUBLIC_60S, ETag: cover.etag };
    if (cover.kind === 'not-modified') return new Response(null, { status: 304, headers });
    return new Response(new Uint8Array(cover.bytes), {
      status: 200,
      headers: { ...headers, 'Content-Type': 'image/webp' },
    });
  } catch (err) {
    const { status, body } = toErrorResponse(err);
    return Response.json(body, { status });
  }
}
