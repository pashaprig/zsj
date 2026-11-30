import { formatIssueKey, type IssueKey, type StoredVariant } from '@/modules/issues';
import { ValidationError, toErrorResponse } from '@/shared/errors';

/**
 * Shared steps of the three upload route handlers (ADR-0005). The handler itself returns through
 * adminRoute() first; only then does it come here: the 21 MB cap before the body is read,
 * then the multipart parse.
 */

/** Two 10 MB Covers plus the fields (nginx allows the same on these paths). */
export const UPLOAD_MAX_BYTES = 21 * 1024 * 1024;

const tooLarge = () => new ValidationError('Body too large', { body: 'body_too_large' });

/** A body that is not a readable multipart form is the sender's mistake: 400, not a server failure. */
async function parseForm(read: () => Promise<FormData>): Promise<FormData> {
  try {
    return await read();
  } catch {
    throw new ValidationError('Malformed body', { body: 'malformed' });
  }
}

/** Reads a body of unknown length, giving up once it passes the cap. */
async function readCapped(body: ReadableStream<Uint8Array>): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > UPLOAD_MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

/** The multipart form; a ValidationError body_too_large without reading a declared oversize body, or malformed. */
export async function readUpload(req: Request): Promise<FormData> {
  const declared = req.headers.get('content-length');
  if (declared !== null) {
    if (Number(declared) > UPLOAD_MAX_BYTES) throw tooLarge();
    return parseForm(() => req.formData());
  }
  if (!req.body) return new FormData();
  const bytes = await readCapped(req.body);
  if (!bytes) throw tooLarge();
  return parseForm(() =>
    new Response(bytes, { headers: { 'content-type': req.headers.get('content-type') ?? '' } }).formData(),
  );
}

/** A form file as bytes; absent or empty → undefined (the use case answers cover_required). */
export async function fileBytes(form: FormData, name: string): Promise<Uint8Array | undefined> {
  const value = form.get(name);
  if (!(value instanceof Blob) || value.size === 0) return undefined;
  return new Uint8Array(await value.arrayBuffer());
}

const NO_STORE = { 'Cache-Control': 'no-store' };

export const json = (body: unknown, status: number) => Response.json(body, { status, headers: NO_STORE });

/** Any thrown value → the contract's error envelope; never a stack trace or file name. */
export function respond(err: unknown): Response {
  const { status, body } = toErrorResponse(err);
  if (status === 500)
    console.error(
      JSON.stringify({ event: 'issues.upload.failed', error: err instanceof Error ? err.name : 'unknown' }),
    );
  return json(body, status);
}

/** A variant in the contract's snake_case shape (openapi Variant). */
export const variantBody = (v: StoredVariant) => ({
  id: v.id,
  language: v.language,
  cover_version: v.coverVersion,
  published_at: v.publishedAt ? v.publishedAt.toISOString() : null,
});

export const keyOf = (i: { year: number; numberLow: number; numberHigh: number }): IssueKey => ({
  year: i.year,
  low: i.numberLow,
  high: i.numberHigh,
});

export { formatIssueKey };
