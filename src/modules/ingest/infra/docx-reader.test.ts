import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { Paragraph } from '../domain/paragraph';
import { readDocx, sniffFormat } from './docx-reader';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const MB = 1024 * 1024;

const STYLES = `<?xml version="1.0" encoding="UTF-8"?>
<w:styles ${W}>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/>
    <w:pPr><w:outlineLvl w:val="0"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="32"/></w:rPr>
  </w:style>
</w:styles>`;

const doc = (body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${body}</w:body></w:document>`;

const run = (text: string, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t>${text}</w:t></w:r>`;
const para = (inner: string, pPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${inner}</w:p>`;

function docx(documentXml: string, extra: Record<string, Uint8Array> = {}, styles: string | null = STYLES): Uint8Array {
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<Types/>'),
    'word/document.xml': strToU8(documentXml),
    ...extra,
  };
  if (styles !== null) files['word/styles.xml'] = strToU8(styles);
  return zipSync(files);
}

async function refusal(promise: Promise<unknown>): Promise<{ reason?: string; format?: string }> {
  try {
    await promise;
  } catch (err) {
    return err as { reason?: string; format?: string };
  }
  throw new Error('expected readDocx to refuse, but it resolved');
}

describe('readDocx — happy file', () => {
  it('returns the non-empty paragraphs in order with style, formatting and table flag', async () => {
    const bytes = docx(
      doc(
        para(run('Big title'), '<w:pStyle w:val="Heading1"/>') +
          para(run('Plain '), '<w:pStyle w:val="Normal"/>').replace('</w:p>', run('text') + '</w:p>') +
          para(run('LOUD', '<w:b/><w:caps/><w:sz w:val="28"/>'), '<w:pStyle w:val="Normal"/>') +
          para('', '<w:pStyle w:val="Normal"/>') +
          `<w:tbl><w:tr><w:tc>${para(run('Cell text'), '<w:pStyle w:val="Normal"/>')}</w:tc></w:tr></w:tbl>`,
      ),
    );

    const paragraphs: Paragraph[] = await readDocx(bytes);

    expect(paragraphs.map((p) => p.text)).toEqual(['Big title', 'Plain text', 'LOUD', 'Cell text']);

    // style resolved from styles.xml: name, outline level, bold and size (32 half-points = 16 pt) from the style
    expect(paragraphs[0]).toEqual({
      text: 'Big title',
      styleId: 'Heading1',
      styleName: 'heading 1',
      outlineLevel: 0,
      bold: true,
      allCaps: false,
      fontSize: 16,
      inTable: false,
    });
    // plain paragraph: nothing special
    expect(paragraphs[1]).toEqual({
      text: 'Plain text',
      styleId: 'Normal',
      styleName: 'Normal',
      outlineLevel: null,
      bold: false,
      allCaps: false,
      fontSize: null,
      inTable: false,
    });
    // direct run properties: bold, caps, 28 half-points = 14 pt
    expect(paragraphs[2]).toMatchObject({ bold: true, allCaps: true, fontSize: 14, inTable: false });
    // table paragraph
    expect(paragraphs[3]).toMatchObject({ text: 'Cell text', inTable: true });
  });

  it('lets direct run properties override the paragraph style (bold switched off)', async () => {
    const bytes = docx(doc(para(run('Not bold', '<w:b w:val="0"/>'), '<w:pStyle w:val="Heading1"/>')));
    const [p] = await readDocx(bytes);
    expect(p).toMatchObject({ text: 'Not bold', styleId: 'Heading1', bold: false });
  });

  it('reads an outline level set directly on the paragraph', async () => {
    const bytes = docx(doc(para(run('Direct'), '<w:pStyle w:val="Normal"/><w:outlineLvl w:val="2"/>')));
    const [p] = await readDocx(bytes);
    expect(p?.outlineLevel).toBe(2);
  });

  it('ignores headers, footers, comments and tracked-change metadata', async () => {
    const part = (t: string) => strToU8(doc(para(run(t))));
    const bytes = docx(
      doc(
        para(
          run('Kept', '<w:b/><w:rPrChange w:id="1" w:author="a" w:date="2026-01-01T00:00:00Z"><w:rPr><w:b w:val="0"/></w:rPr></w:rPrChange>') +
            '<w:del w:id="2" w:author="a"><w:r><w:delText>Deleted words</w:delText></w:r></w:del>',
          '<w:pStyle w:val="Normal"/>',
        ),
      ),
      {
        'word/header1.xml': part('Header words'),
        'word/footer1.xml': part('Footer words'),
        'word/comments.xml': part('Comment words'),
        'word/media/image1.png': new Uint8Array([137, 80, 78, 71]),
      },
    );
    const paragraphs = await readDocx(bytes);
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]).toMatchObject({ text: 'Kept', bold: true });
  });
});

describe('readDocx — refusals', () => {
  it('legacy .doc (OLE header) -> legacy_format, format doc', async () => {
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
    expect(await refusal(readDocx(ole))).toMatchObject({ reason: 'legacy_format', format: 'doc' });
  });

  it('.rtf -> legacy_format, format rtf', async () => {
    const rtf = strToU8('{\\rtf1\\ansi Hello}');
    expect(await refusal(readDocx(rtf))).toMatchObject({ reason: 'legacy_format', format: 'rtf' });
  });

  it('.odt (zip with the OpenDocument mimetype entry) -> legacy_format, format odt', async () => {
    const odt = zipSync({
      mimetype: strToU8('application/vnd.oasis.opendocument.text'),
      'content.xml': strToU8('<office:document-content/>'),
    });
    expect(await refusal(readDocx(odt))).toMatchObject({ reason: 'legacy_format', format: 'odt' });
  });

  it('a PNG, a PDF, a plain zip and empty bytes -> not_docx', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const pdf = strToU8('%PDF-1.7\n%%EOF');
    const plainZip = zipSync({ 'readme.txt': strToU8('hello') });
    for (const bytes of [png, pdf, plainZip, new Uint8Array(0)]) {
      expect(await refusal(readDocx(bytes))).toMatchObject({ reason: 'not_docx' });
    }
  });

  it('a truncated zip -> unreadable', async () => {
    const whole = docx(doc(para(run('Some text to make the archive a bit longer'))));
    const truncated = whole.slice(0, Math.floor(whole.length / 2));
    expect(await refusal(readDocx(truncated))).toMatchObject({ reason: 'unreadable' });
  });

  it('a docx without word/styles.xml (missing part) -> unreadable', async () => {
    const bytes = docx(doc(para(run('x'))), {}, null);
    expect(await refusal(readDocx(bytes))).toMatchObject({ reason: 'unreadable' });
  });

  it('document.xml inflating past 50 MB (zip bomb) -> unreadable', async () => {
    const head = strToU8(`<w:document ${W}><w:body><w:p><w:r><w:t>`);
    const filler = new Uint8Array(51 * MB).fill(0x61); // 'a'
    const tail = strToU8('</w:t></w:r></w:p></w:body></w:document>');
    const xml = new Uint8Array(head.length + filler.length + tail.length);
    xml.set(head, 0);
    xml.set(filler, head.length);
    xml.set(tail, head.length + filler.length);
    const bytes = zipSync({ 'word/document.xml': xml, 'word/styles.xml': strToU8(STYLES) });
    expect(bytes.length).toBeLessThan(MB); // compresses well: the declared-small archive is the bomb
    expect(await refusal(readDocx(bytes))).toMatchObject({ reason: 'unreadable' });
  }, 60_000);

  it('styles.xml inflating past 5 MB -> unreadable', async () => {
    const head = strToU8(`<w:styles ${W}><!--`);
    const filler = new Uint8Array(6 * MB).fill(0x61);
    const tail = strToU8('--></w:styles>');
    const styles = new Uint8Array(head.length + filler.length + tail.length);
    styles.set(head, 0);
    styles.set(filler, head.length);
    styles.set(tail, head.length + filler.length);
    const bytes = zipSync({ 'word/document.xml': strToU8(doc(para(run('x')))), 'word/styles.xml': styles });
    expect(await refusal(readDocx(bytes))).toMatchObject({ reason: 'unreadable' });
  }, 60_000);

  it('document.xml with a DOCTYPE -> unreadable', async () => {
    const xml = `<?xml version="1.0"?><!DOCTYPE w:document [<!ENTITY boom "x">]><w:document ${W}><w:body>${para(run('&boom;'))}</w:body></w:document>`;
    expect(await refusal(readDocx(docx(xml)))).toMatchObject({ reason: 'unreadable' });
  });

  it('document.xml that does not parse -> unreadable', async () => {
    const xml = `<w:document ${W}><w:body><w:p><w:r><w:t>unclosed</w:body></w:document>`;
    expect(await refusal(readDocx(docx(xml)))).toMatchObject({ reason: 'unreadable' });
  });
});

describe('sniffFormat', () => {
  it('names each format by its signature, ignoring any file name', () => {
    expect(sniffFormat(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))).toBe('doc');
    expect(sniffFormat(strToU8('{\\rtf1'))).toBe('rtf');
    expect(
      sniffFormat(zipSync({ mimetype: strToU8('application/vnd.oasis.opendocument.text') })),
    ).toBe('odt');
    expect(sniffFormat(docx(doc(para(run('x')))))).toBe('docx');
    expect(sniffFormat(zipSync({ 'a.txt': strToU8('a') }))).toBe('not_docx');
    expect(sniffFormat(strToU8('hello'))).toBe('not_docx');
  });
});

describe('readDocx — one file at a time', () => {
  it('a second file waits for the first: they finish in the order they were submitted', async () => {
    // First file is large (many paragraphs, yields to the event loop); second is tiny.
    // Without a queue the tiny one would finish first.
    const bigBody = Array.from({ length: 60_000 }, (_, i) => para(run(`Paragraph number ${i}`))).join('');
    const big = docx(doc(bigBody));
    const small = docx(doc(para(run('tiny'))));
    const finished: string[] = [];

    const first = readDocx(big).then((r) => {
      finished.push('first');
      return r;
    });
    const second = readDocx(small).then((r) => {
      finished.push('second');
      return r;
    });
    const [a, b] = await Promise.all([first, second]);

    expect(finished).toEqual(['first', 'second']);
    expect(a).toHaveLength(60_000);
    expect(b.map((p) => p.text)).toEqual(['tiny']);
  }, 60_000);

  it('a refused file does not block the next one', async () => {
    const bad = refusal(readDocx(strToU8('nope')));
    const good = readDocx(docx(doc(para(run('after')))));
    expect((await bad).reason).toBe('not_docx');
    expect((await good).map((p) => p.text)).toEqual(['after']);
  });
});
