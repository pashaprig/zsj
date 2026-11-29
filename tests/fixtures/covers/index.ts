/**
 * Sample Cover pictures, generated with the real sharp at test time (no large binaries in git):
 * the worst allowed PNG (6 000 × 6 000), a phone photo stored sideways (EXIF orientation 6), a CMYK JPEG,
 * a too-small PNG, an SVG, a text document named `.jpg`, a truncated JPEG and a noisy page that needs
 * a lower WebP quality to fit the byte caps (sad.md §2 Conventions, Tests).
 */
import sharp from 'sharp';

const RED = { r: 204, g: 51, b: 51 };

/** A landscape-stored 1 200 × 800 JPEG whose EXIF says «rotate 90°» — upright it is 800 × 1 200. */
export const sidewaysPhoto = () =>
  sharp({ create: { width: 1200, height: 800, channels: 3, background: RED } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();

/** A red 1 000 × 1 400 page stored in print colours. */
export const cmykJpeg = () =>
  sharp({ create: { width: 1000, height: 1400, channels: 3, background: RED } })
    .toColourspace('cmyk')
    .jpeg()
    .toBuffer();

/** The largest allowed picture: 6 000 × 6 000 PNG. */
export const hugePng = () =>
  sharp({ create: { width: 6000, height: 6000, channels: 3, background: { r: 240, g: 230, b: 200 } } })
    .png()
    .toBuffer();

/** Longer side 500 px — under the 600 px minimum. */
export const smallPng = () =>
  sharp({ create: { width: 400, height: 500, channels: 3, background: RED } })
    .png()
    .toBuffer();

/** A small page (900 × 1 200) — smaller than the full copy, must not be enlarged. */
export const smallPage = () =>
  sharp({ create: { width: 900, height: 1200, channels: 3, background: RED } })
    .webp()
    .toBuffer();

/** Gaussian noise 2 000 × 2 800 — its copies exceed the byte caps at the start quality. */
export const noisyPage = () =>
  sharp({
    create: { width: 2000, height: 2800, channels: 3, background: RED, noise: { type: 'gaussian', mean: 128, sigma: 60 } },
  })
    .png()
    .toBuffer();

export const svgPicture = () =>
  Promise.resolve(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="red"/></svg>',
    ),
  );

/** A text document renamed `.jpg`. */
export const textNamedJpg = () => Promise.resolve(Buffer.from('Minutes of the editorial meeting. Not a picture.'));

/** The first half of a valid JPEG. */
export const truncatedJpeg = async () => {
  const jpg = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: RED } })
    .jpeg()
    .toBuffer();
  return jpg.subarray(0, Math.floor(jpg.length / 2));
};

/** A phone photo with a block after its end marker (Samsung SEFH/SEFT trailer, a Motion Photo's MP4). */
export const phoneJpegWithTrailer = async () => {
  const jpg = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: RED } })
    .jpeg()
    .toBuffer();
  return Buffer.concat([jpg, Buffer.from('....ftypmp42 motion photo video data SEFH\u0000\u0000SEFT')]);
};

/** A 1 000 × 1 400 PNG whose left half is fully transparent. */
export const transparentPng = () =>
  sharp({ create: { width: 1000, height: 1400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      {
        input: { create: { width: 500, height: 1400, channels: 4, background: { ...RED, alpha: 1 } } },
        left: 500,
        top: 0,
      },
    ])
    .png()
    .toBuffer();
