/**
 * The Cover processor on sharp (ADR-0003, ADR-0004): reads the header by content without decoding pixels,
 * then makes upright, sRGB, metadata-free WebP copies within the byte caps — one Cover at a time per process.
 */
import sharp, { type OutputInfo } from 'sharp';
import type { CoverCopies, CoverProcessor } from '../application/admin-ports';
import { COVER_MAX_PIXELS, COVER_OUTPUT, type CoverHeader } from '../domain/cover-rules';

sharp.cache(false);
sharp.concurrency(1);

/** WebP qualities tried in turn until a copy fits its byte cap. */
const QUALITIES = [82, 74, 66, 58, 50, 42, 34, 26, 18];

/** Process-wide queue: a promise chain, so two uploads never double the peak memory. */
let tail: Promise<unknown> = Promise.resolve();
function runExclusive<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(job, job);
  tail = run.catch(() => undefined);
  return run;
}

/**
 * Without decoding: a JPEG has its end marker (EOI) after the start of its scan — phones may append data
 * after it (Samsung SEFH/SEFT, a Motion Photo's video) — a PNG holds IEND, a WebP's RIFF size covers the file.
 */
function looksComplete(format: string, b: Uint8Array): boolean {
  if (format === 'jpeg') {
    const buf = Buffer.from(b.buffer, b.byteOffset, b.byteLength);
    const scan = buf.indexOf(Buffer.from([0xff, 0xda]));
    return scan >= 0 && buf.indexOf(Buffer.from([0xff, 0xd9]), scan + 2) >= 0;
  }
  if (format === 'png') return Buffer.from(b.buffer, b.byteOffset, b.byteLength).includes('IEND');
  if (format === 'webp') {
    const riffSize = Buffer.from(b.buffer, b.byteOffset, b.byteLength).readUInt32LE(4);
    return riffSize + 8 <= b.length;
  }
  return true;
}

type Raw = { data: Buffer; info: OutputInfo };

/**
 * The highest quality of the ladder whose copy fits the cap (ADR-0004), else the lowest one. Most Covers fit at
 * the first quality; otherwise a binary search over the rest — a WebP gets smaller as its quality drops — so a
 * dense picture costs about four encodes instead of nine (spec §6 create ≤ 5 s; review 2026-11-29 R6).
 */
async function encodeWithin(raw: Raw, maxBytes: number): Promise<Uint8Array> {
  const { width, height, channels } = raw.info;
  const encode = (quality: number) =>
    sharp(raw.data, { raw: { width, height, channels } }).webp({ quality }).toBuffer();
  const first = await encode(QUALITIES[0]!);
  if (first.byteLength <= maxBytes) return new Uint8Array(first);
  // Invariant: QUALITIES[lo - 1] is too big; the answer is the first index in [lo, hi] that fits, or the last.
  let lo = 1;
  let hi = QUALITIES.length - 1;
  let best: Buffer | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const out = await encode(QUALITIES[mid]!);
    if (out.byteLength <= maxBytes) {
      best = out;
      hi = mid - 1;
    } else {
      lo = mid + 1;
      if (mid === QUALITIES.length - 1) best = out; // nothing fits: keep the lowest quality, as before
    }
  }
  return new Uint8Array(best ?? (await encode(QUALITIES[QUALITIES.length - 1]!)));
}

const resizeInside = (side: number) => ({ width: side, height: side, fit: 'inside' as const, withoutEnlargement: true });

async function makeCopies(bytes: Uint8Array): Promise<CoverCopies> {
  const full: Raw = await sharp(bytes, { limitInputPixels: COVER_MAX_PIXELS, failOn: 'truncated' })
    .rotate()
    .toColourspace('srgb')
    .resize(resizeInside(COVER_OUTPUT.full.maxSide))
    // Transparent areas look white in a picture viewer; dropping the alpha would leave them black.
    .flatten({ background: '#ffffff' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = full.info;
  const thumb: Raw = await sharp(full.data, { raw: { width, height, channels } })
    .resize(resizeInside(COVER_OUTPUT.thumb.maxSide))
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    full: await encodeWithin(full, COVER_OUTPUT.full.maxBytes),
    thumb: await encodeWithin(thumb, COVER_OUTPUT.thumb.maxBytes),
  };
}

export type SharpCoverProcessorOptions = {
  /** Observes the queue (tests): called when a job starts and ends. */
  onJob?: (phase: 'start' | 'end') => void;
};

export function createSharpCoverProcessor(options: SharpCoverProcessorOptions = {}): CoverProcessor {
  return {
    async readHeader(bytes) {
      try {
        const m = await sharp(bytes).metadata();
        if (!m.width || !m.height) return 'unreadable';
        const format = m.format ?? '';
        if (!looksComplete(format, bytes)) return 'unreadable';
        const sideways = (m.orientation ?? 1) >= 5;
        const header: CoverHeader = {
          format,
          bytes: bytes.byteLength,
          width: sideways ? m.height : m.width,
          height: sideways ? m.width : m.height,
        };
        return header;
      } catch (err) {
        // libvips names a buffer it has no loader for: judged by content, not by the file name.
        if (err instanceof Error && /unsupported image format/i.test(err.message)) {
          return { format: '', bytes: bytes.byteLength, width: 0, height: 0 };
        }
        return 'unreadable';
      }
    },
    process(bytes) {
      return runExclusive(async () => {
        options.onJob?.('start');
        try {
          return await makeCopies(bytes);
        } finally {
          options.onJob?.('end');
        }
      });
    },
  };
}
