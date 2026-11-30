/**
 * Cover rules — what picture the Admin may upload (AC-03, ADR-0003) and the copies the site keeps (ADR-0004).
 * Pure: the header is read elsewhere (the Cover processor) and judged here.
 */

/** Largest accepted upload: 10 MB, inclusive. */
export const COVER_MAX_BYTES = 10 * 1024 * 1024;
/** The longer side must be at least this many pixels, inclusive. */
export const COVER_MIN_SIDE = 600;
/** The longer side may be at most this many pixels, inclusive. */
export const COVER_MAX_SIDE = 6000;
/** Decode guard: at most 36 megapixels. */
export const COVER_MAX_PIXELS = 36_000_000;

/** Accepted formats, judged by content (sharp's metadata format names). CMYK JPEG is accepted. */
export const COVER_FORMATS: readonly string[] = ['jpeg', 'png', 'webp'];

/** The two WebP copies kept per Cover version: longer side and byte cap (ADR-0004). */
export const COVER_OUTPUT = {
  full: { maxSide: 1600, maxBytes: 300 * 1024 },
  thumb: { maxSide: 560, maxBytes: 60 * 1024 },
} as const;

export type CoverHeader = { format: string; bytes: number; width: number; height: number };

/** Why a picture is refused (openapi CoverError.reason; cover_required is decided by the form, not here). */
export type CoverRejection = 'unsupported_type' | 'unreadable' | 'file_too_large' | 'side_too_short' | 'side_too_long';
export type CoverReason = CoverRejection | 'cover_required';

/** null when the picture is acceptable, else the AC-03 reason. */
export function checkCoverHeader(header: CoverHeader | 'unreadable'): CoverRejection | null {
  if (header === 'unreadable') return 'unreadable';
  if (!COVER_FORMATS.includes(header.format)) return 'unsupported_type';
  if (header.bytes > COVER_MAX_BYTES) return 'file_too_large';
  const longer = Math.max(header.width, header.height);
  if (longer < COVER_MIN_SIDE) return 'side_too_short';
  if (longer > COVER_MAX_SIDE || header.width * header.height > COVER_MAX_PIXELS) return 'side_too_long';
  return null;
}
