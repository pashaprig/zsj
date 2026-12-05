import { formatIssueKey, type IssueKey, type StoredVariant } from '@/modules/issues';
import { ValidationError, toErrorResponse } from '@/shared/errors';

/**
 * Shared steps of the three upload route handlers (ADR-0005). The handler itself returns through
 * adminRoute() first; only then does it come here: the 21 MB cap before the body is read,
 * then the multipart parse.
 */

/** Two 10 MB Covers plus the fields (nginx allows the same on these paths). */
export const UPLOAD_MAX_BYTES = 21 * 1024 * 1024;

/** A Word file is capped at 10 MB. */
export const WORD_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

export interface UploadLimit {
  /** The cap in bytes. */
  maxBytes: number;
  /** The details of the refusal when the body is over the cap. */
  tooLargeDetails: Record<string, unknown>;
}

const COVER_LIMIT: UploadLimit = { maxBytes: UPLOAD_MAX_BYTES, tooLargeDetails: { body: 'body_too_large' } };

/** The Word file route's cap: over it, details.file.reason is file_too_large. */
export const WORD_LIMIT: UploadLimit = {
  maxBytes: WORD_UPLOAD_MAX_BYTES,
  tooLargeDetails: { file: { reason: 'file_too_large' } },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID_RE.test(value);

/** A body that is not a readable multipart form is the sender's mistake: 400, not a server failure. */
async function parseForm(read: () => Promise<FormData>): Promise<FormData> {
  try {
    return await read();
  } catch {
    throw new ValidationError('Malformed body', { body: 'malformed' });
  }
}

/** Reads a body of unknown length, giving up once it passes the cap. */
async function readCapped(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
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

/** The multipart form; a ValidationError (the limit's too-large details) without reading a declared oversize body, or malformed. */
export async function readUpload(req: Request, limit: UploadLimit = COVER_LIMIT): Promise<FormData> {
  const tooLarge = () => new ValidationError('Body too large', limit.tooLargeDetails);
  const declared = req.headers.get('content-length');
  if (declared !== null) {
    if (Number(declared) > limit.maxBytes) throw tooLarge();
    return parseForm(() => req.formData());
  }
  if (!req.body) return new FormData();
  const bytes = await readCapped(req.body, limit.maxBytes);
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
