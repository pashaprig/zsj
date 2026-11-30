import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import * as covers from '../../../../tests/fixtures/covers';
import { checkCoverHeader, COVER_OUTPUT } from '../domain/cover-rules';
import { createSharpCoverProcessor } from './sharp-cover-processor';

const processor = createSharpCoverProcessor();
const KB = 1024;

const reasonOf = async (bytes: Uint8Array) => checkCoverHeader(await processor.readHeader(bytes));

describe('sharp CoverProcessor — header by content (AC-03, ADR-0003)', () => {
  it.each([
    ['an SVG', covers.svgPicture, 'unsupported_type'],
    ['a text file named .jpg', covers.textNamedJpg, 'unsupported_type'],
    ['a truncated JPEG', covers.truncatedJpeg, 'unreadable'],
    ['a 500 px PNG', covers.smallPng, 'side_too_short'],
  ])('rejects %s with %s', async (_name, make, reason) => {
    expect(await reasonOf(await make())).toBe(reason);
  });

  it.each([
    ['the 6 000 × 6 000 PNG', covers.hugePng],
    ['a CMYK JPEG', covers.cmykJpeg],
    ['a sideways phone photo', covers.sidewaysPhoto],
    ['a phone JPEG with data after its end marker', covers.phoneJpegWithTrailer],
  ])('accepts %s', async (_name, make) => {
    expect(await reasonOf(await make())).toBeNull();
  });

  it('reads format, byte size and the upright pixel size', async () => {
    const bytes = await covers.sidewaysPhoto();
    expect(await processor.readHeader(bytes)).toEqual({
      format: 'jpeg',
      bytes: bytes.byteLength,
      width: 800,
      height: 1200,
    });
  });
});

describe('sharp CoverProcessor — WebP copies (ADR-0004)', () => {
  const meta = (b: Uint8Array) => sharp(b).metadata();

  it('makes upright, metadata-free sRGB WebP copies from a sideways photo', async () => {
    const { full, thumb } = await processor.process(await covers.sidewaysPhoto());
    for (const copy of [full, thumb]) {
      const m = await meta(copy);
      expect(m.format).toBe('webp');
      expect(m.space).toBe('srgb');
      expect(m.width).toBeLessThan(m.height!);
      expect(m.exif).toBeUndefined();
      expect(m.icc).toBeUndefined();
      expect(m.orientation).toBeUndefined();
    }
  });

  it('puts a transparent PNG on white, not black', async () => {
    const { full } = await processor.process(await covers.transparentPng());
    const { data, info } = await sharp(full).raw().toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
    for (const v of at(10, Math.floor(info.height / 2))) expect(v).toBeGreaterThan(240);
  });

  it('processes a phone JPEG with data after its end marker', async () => {
    const { full } = await processor.process(await covers.phoneJpegWithTrailer());
    expect((await meta(full)).format).toBe('webp');
  });

  it('converts a CMYK JPEG to sRGB keeping its colour', async () => {
    const { full } = await processor.process(await covers.cmykJpeg());
    expect((await meta(full)).space).toBe('srgb');
    const [r, g, b] = (await sharp(full).stats()).channels;
    expect(r!.mean).toBeGreaterThan(150);
    expect(g!.mean).toBeLessThan(110);
    expect(b!.mean).toBeLessThan(110);
  });

  it('scales the largest allowed picture to 1 600 and 560 px within the byte caps', async () => {
    const { full, thumb } = await processor.process(await covers.hugePng());
    const [mf, mt] = [await meta(full), await meta(thumb)];
    expect(Math.max(mf.width!, mf.height!)).toBe(COVER_OUTPUT.full.maxSide);
    expect(Math.max(mt.width!, mt.height!)).toBe(COVER_OUTPUT.thumb.maxSide);
    expect(full.byteLength).toBeLessThanOrEqual(300 * KB);
    expect(thumb.byteLength).toBeLessThanOrEqual(60 * KB);
  });

  it('never enlarges a small picture', async () => {
    const { full } = await processor.process(await covers.smallPage());
    const m = await meta(full);
    expect([m.width, m.height]).toEqual([900, 1200]);
  });

  it('steps the quality down until a noisy page fits its caps', async () => {
    const { full, thumb } = await processor.process(await covers.noisyPage());
    expect(full.byteLength).toBeLessThanOrEqual(COVER_OUTPUT.full.maxBytes);
    expect(thumb.byteLength).toBeLessThanOrEqual(COVER_OUTPUT.thumb.maxBytes);
  });
});

describe('sharp CoverProcessor — one Cover at a time (ADR-0003)', () => {
  it('never runs two process calls at once', async () => {
    let active = 0;
    let peak = 0;
    const observed = createSharpCoverProcessor({
      onJob: (phase) => {
        active += phase === 'start' ? 1 : -1;
        peak = Math.max(peak, active);
      },
    });
    const pic = await covers.smallPage();
    await Promise.all([observed.process(pic), observed.process(pic), observed.process(pic)]);
    expect(peak).toBe(1);
    expect(active).toBe(0);
  });

  it('keeps the queue running after a failed job', async () => {
    await expect(processor.process(await covers.textNamedJpg())).rejects.toThrow();
    await expect(processor.process(await covers.smallPage())).resolves.toHaveProperty('full');
  });
});
