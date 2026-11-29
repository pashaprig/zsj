import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ADMIN_STRINGS } from '../../_lib/strings';
import { CoverPicker, coverReasonText, precheckCover, sniffType } from './cover-picker';

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array<number>(16).fill(0)]);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const WEBP = bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50);
const PDF = bytes(0x25, 0x50, 0x44, 0x46);

const file = (head: Uint8Array, size = head.length, name = 'cover.jpg') => {
  const body = new Uint8Array(size);
  body.set(head.subarray(0, Math.min(head.length, size)));
  return new File([body], name);
};
const dims = (width: number, height: number) => async () => ({ width, height });

describe('sniffType — the type by content, not by name (AC-03)', () => {
  it.each([
    ['jpeg', JPEG],
    ['png', PNG],
    ['webp', WEBP],
    [null, PDF],
  ])('%s', (type, head) => {
    expect(sniffType(head)).toBe(type);
  });
});

describe('precheckCover — the browser pre-check (AC-03; the server stays the judge)', () => {
  it('accepts a good picture', async () => {
    expect(await precheckCover(file(JPEG), dims(1200, 1700))).toBeNull();
  });

  it.each([
    ['a PDF named cover.jpg', file(PDF), dims(1200, 1700), 'unsupported_type'],
    ['a picture over 10 MB', file(PNG, 10 * 1024 * 1024 + 1), dims(1200, 1700), 'file_too_large'],
    ['a longer side under 600 px', file(WEBP), dims(400, 599), 'side_too_short'],
    ['a longer side over 6 000 px', file(JPEG), dims(6001, 100), 'side_too_long'],
    [
      'a picture the browser cannot decode',
      file(JPEG),
      async () => {
        throw new Error('decode');
      },
      'unreadable',
    ],
  ])('rejects %s', async (_n, f, d, reason) => {
    expect(await precheckCover(f, d)).toBe(reason);
  });
});

describe('CoverPicker', () => {
  const S = ADMIN_STRINGS.covers;

  it('offers to choose a file when empty', () => {
    const html = renderToStaticMarkup(
      <CoverPicker id="cover-ru" label="Обкладинка (RU)" file={null} onChange={() => {}} />,
    );
    expect(html).toContain(S.choose);
    expect(html).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(html).not.toContain('aria-invalid="true"');
  });

  it('keeps the chosen picture with its size and offers «Змінити» / «Прибрати»', () => {
    const chosen = new File([new Uint8Array(2 * 1024 * 1024)], 'cover.jpg');
    const html = renderToStaticMarkup(
      <CoverPicker id="cover-ru" label="Обкладинка" file={chosen} onChange={() => {}} />,
    );
    expect(html).toContain('cover.jpg');
    expect(html).toContain('2,0 МБ');
    expect(html).toContain(S.change);
    expect(html).toContain(S.remove);
  });

  it('shows the reason, linked by aria-describedby, with aria-invalid', () => {
    const html = renderToStaticMarkup(
      <CoverPicker id="cover-ru" label="Обкладинка" file={null} error="file_too_large" onChange={() => {}} />,
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="cover-ru-error"');
    expect(html).toContain('id="cover-ru-error"');
    expect(html).toContain(coverReasonText('file_too_large'));
  });

  it('has a Ukrainian text for every reason', () => {
    const reasons = [
      'cover_required',
      'unsupported_type',
      'unreadable',
      'file_too_large',
      'side_too_short',
      'side_too_long',
    ] as const;
    for (const r of reasons) expect(coverReasonText(r)).toMatch(/\S/);
    expect(coverReasonText('unsupported_type')).toBe('Не JPEG, PNG чи WebP');
    expect(coverReasonText('cover_required')).toBe('Оберіть обкладинку');
  });
});
