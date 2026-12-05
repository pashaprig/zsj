import { setImmediate as yieldToEventLoop } from 'node:timers/promises';
import { Unzip, UnzipInflate, UnzipPassThrough, unzipSync } from 'fflate';
import { SaxesParser } from 'saxes';
import type { Paragraph } from '../domain/paragraph';

export type LegacyFormat = 'doc' | 'rtf' | 'odt';
export type RefusalReason = 'legacy_format' | 'not_docx' | 'unreadable';

/** A refused file. Carries only the reason (and the legacy format), never bytes, names or text. */
export class DocxReadError extends Error {
  constructor(
    readonly reason: RefusalReason,
    readonly format?: LegacyFormat,
  ) {
    super(`docx refused: ${reason}`);
    this.name = 'DocxReadError';
  }
}

const DOCUMENT_PART = 'word/document.xml';
const STYLES_PART = 'word/styles.xml';
const CAPS: Readonly<Record<string, number>> = {
  [DOCUMENT_PART]: 50 * 1024 * 1024,
  [STYLES_PART]: 5 * 1024 * 1024,
};
const ODT_MIMETYPE = 'application/vnd.oasis.opendocument.text';
const OLE_HEADER = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP_CHUNK = 16 * 1024; // compressed bytes pushed per step, bounds the output of one step
const XML_CHUNK = 256 * 1024; // characters parsed per slice before yielding

const startsWith = (bytes: Uint8Array, prefix: readonly number[]) =>
  bytes.length >= prefix.length && prefix.every((b, i) => bytes[i] === b);

type Classified = LegacyFormat | 'docx' | 'not_docx' | 'broken_zip';

function classify(bytes: Uint8Array): Classified {
  if (startsWith(bytes, OLE_HEADER)) return 'doc';
  if (startsWith(bytes, [0x7b, 0x5c, 0x72, 0x74, 0x66])) return 'rtf'; // {\rtf
  if (!startsWith(bytes, [0x50, 0x4b])) return 'not_docx'; // PK
  const names = new Set<string>();
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (file) => {
        names.add(file.name);
        return file.name === 'mimetype' && file.originalSize <= 256;
      },
    });
  } catch {
    return 'broken_zip';
  }
  const mimetype = files['mimetype'];
  if (mimetype && new TextDecoder().decode(mimetype).trim() === ODT_MIMETYPE) return 'odt';
  return names.has(DOCUMENT_PART) ? 'docx' : 'not_docx';
}

export function sniffFormat(bytes: Uint8Array): LegacyFormat | 'docx' | 'not_docx' {
  const kind = classify(bytes);
  return kind === 'broken_zip' ? 'not_docx' : kind;
}

/** Inflates the two parts, counting real output and stopping at each part's cap. */
function extractParts(bytes: Uint8Array): Map<string, Uint8Array> {
  const chunks = new Map<string, Uint8Array[]>();
  const sizes = new Map<string, number>();
  const done = new Set<string>();
  let failed = false;

  const unzip = new Unzip((file) => {
    const cap = CAPS[file.name];
    if (cap === undefined) return;
    chunks.set(file.name, []);
    sizes.set(file.name, 0);
    file.ondata = (err, data, final) => {
      if (err || failed) {
        failed = true;
        return;
      }
      const total = (sizes.get(file.name) ?? 0) + data.length;
      if (total > cap) {
        failed = true;
        file.terminate();
        return;
      }
      sizes.set(file.name, total);
      chunks.get(file.name)?.push(data);
      if (final) done.add(file.name);
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  unzip.register(UnzipPassThrough);

  try {
    for (let i = 0; i < bytes.length && !failed; i += ZIP_CHUNK) {
      unzip.push(bytes.subarray(i, i + ZIP_CHUNK), i + ZIP_CHUNK >= bytes.length);
    }
  } catch {
    failed = true;
  }
  if (failed || done.size !== Object.keys(CAPS).length) throw new DocxReadError('unreadable');

  const parts = new Map<string, Uint8Array>();
  for (const [name, list] of chunks) {
    const out = new Uint8Array(sizes.get(name) ?? 0);
    let offset = 0;
    for (const c of list) {
      out.set(c, offset);
      offset += c.length;
    }
    parts.set(name, out);
  }
  return parts;
}

// --- run properties -------------------------------------------------------------------------

type Attrs = Record<string, string>;
type RunProps = { bold: boolean | null; caps: boolean | null; size: number | null };
const noRunProps = (): RunProps => ({ bold: null, caps: null, size: null });

const toggle = (attrs: Attrs) => !['0', 'false', 'off'].includes(attrs['w:val'] ?? '');

function applyRunProp(props: RunProps, name: string, attrs: Attrs) {
  if (name === 'w:b') props.bold = toggle(attrs);
  else if (name === 'w:caps') props.caps = toggle(attrs);
  else if (name === 'w:sz') {
    const half = Number(attrs['w:val']);
    if (Number.isFinite(half)) props.size = half / 2;
  }
}

const intAttr = (attrs: Attrs): number | null => {
  const n = Number.parseInt(attrs['w:val'] ?? '', 10);
  return Number.isNaN(n) ? null : n;
};

/** Feeds the XML to a strict, DTD-refusing saxes parser in slices, yielding to the event loop. */
async function parseXml(
  xml: Uint8Array,
  onOpen: (name: string, attrs: Attrs) => void,
  onClose: (name: string) => void,
  onText?: (text: string) => void,
) {
  const parser = new SaxesParser();
  parser.on('doctype', () => {
    throw new Error('DTD refused');
  });
  parser.on('opentag', (tag) => onOpen(tag.name, tag.attributes as Attrs));
  parser.on('closetag', (tag) => onClose(tag.name));
  if (onText) parser.on('text', onText);
  try {
    const text = new TextDecoder().decode(xml);
    for (let i = 0; i < text.length; i += XML_CHUNK) {
      parser.write(text.slice(i, i + XML_CHUNK));
      await yieldToEventLoop();
    }
    parser.close();
  } catch {
    throw new DocxReadError('unreadable');
  }
}

// --- styles ---------------------------------------------------------------------------------

type StyleInfo = { name: string; outlineLevel: number | null; props: RunProps };
type Styles = { byId: Map<string, StyleInfo>; defaultId: string };

async function readStyles(xml: Uint8Array): Promise<Styles> {
  const byId = new Map<string, StyleInfo>();
  let defaultId = '';
  let current: { id: string; info: StyleInfo } | null = null;
  let inPPr = false;
  let inRPr = false;

  await parseXml(
    xml,
    (name, attrs) => {
      if (name === 'w:style') {
        const id = attrs['w:styleId'] ?? '';
        current = { id, info: { name: '', outlineLevel: null, props: noRunProps() } };
        if (attrs['w:type'] === 'paragraph' && attrs['w:default'] === '1') defaultId = id;
      } else if (!current) return;
      else if (name === 'w:name') current.info.name = attrs['w:val'] ?? '';
      else if (name === 'w:pPr') inPPr = true;
      else if (name === 'w:rPr') inRPr = true;
      else if (name === 'w:outlineLvl' && inPPr) current.info.outlineLevel = intAttr(attrs);
      else if (inRPr) applyRunProp(current.info.props, name, attrs);
    },
    (name) => {
      if (name === 'w:pPr') inPPr = false;
      else if (name === 'w:rPr') inRPr = false;
      else if (name === 'w:style' && current) {
        byId.set(current.id, current.info);
        current = null;
      }
    },
  );
  return { byId, defaultId };
}

// --- document -------------------------------------------------------------------------------

type Run = RunProps & { text: string };
type Draft = { styleId: string | null; outlineLevel: number | null; runs: Run[] };

const isIgnored = (name: string) => name === 'w:del' || name === 'w:moveFrom' || name.endsWith('Change');

function finish(draft: Draft, styles: Styles, inTable: boolean): Paragraph | null {
  const text = draft.runs
    .map((r) => r.text)
    .join('')
    .trim();
  if (!text) return null;
  const styleId = draft.styleId ?? styles.defaultId;
  const style = styles.byId.get(styleId);
  const effective = draft.runs.map((r) => ({
    bold: r.bold ?? style?.props.bold ?? false,
    caps: r.caps ?? style?.props.caps ?? false,
    size: r.size ?? style?.props.size ?? null,
  }));
  const sizes = effective.map((r) => r.size).filter((s): s is number => s !== null);
  return {
    text,
    styleId,
    styleName: style?.name ?? '',
    outlineLevel: draft.outlineLevel ?? style?.outlineLevel ?? null,
    bold: effective.every((r) => r.bold),
    allCaps: effective.every((r) => r.caps),
    fontSize: sizes.length > 0 ? Math.max(...sizes) : null,
    inTable,
  };
}

async function readParagraphs(xml: Uint8Array, styles: Styles): Promise<Paragraph[]> {
  const paragraphs: Paragraph[] = [];
  let ignoredDepth = 0;
  let tableDepth = 0;
  let draft: Draft | null = null;
  let run: Run | null = null;
  let inPPr = false;
  let inPPrMark = false; // w:rPr inside w:pPr describes the paragraph mark, not the text
  let inRPr = false;
  let inText = false;

  await parseXml(
    xml,
    (name, attrs) => {
      if (ignoredDepth > 0 || isIgnored(name)) {
        ignoredDepth++;
        return;
      }
      if (name === 'w:tbl') tableDepth++;
      else if (name === 'w:p') draft = { styleId: null, outlineLevel: null, runs: [] };
      else if (!draft) return;
      else if (name === 'w:pPr') inPPr = true;
      else if (name === 'w:pStyle' && inPPr && !inPPrMark) draft.styleId = attrs['w:val'] ?? null;
      else if (name === 'w:outlineLvl' && inPPr && !inPPrMark) draft.outlineLevel = intAttr(attrs);
      else if (name === 'w:r') run = { ...noRunProps(), text: '' };
      else if (name === 'w:rPr') {
        if (run) inRPr = true;
        else if (inPPr) inPPrMark = true;
      } else if (name === 'w:t') inText = true;
      else if (inRPr && run) applyRunProp(run, name, attrs);
    },
    (name) => {
      if (ignoredDepth > 0) {
        ignoredDepth--;
        return;
      }
      if (name === 'w:tbl') tableDepth--;
      else if (name === 'w:pPr') inPPr = false;
      else if (name === 'w:rPr') {
        inRPr = false;
        inPPrMark = false;
      } else if (name === 'w:t') inText = false;
      else if (name === 'w:r' && run) {
        if (run.text) draft?.runs.push(run);
        run = null;
      } else if (name === 'w:p' && draft) {
        const paragraph = finish(draft, styles, tableDepth > 0);
        if (paragraph) paragraphs.push(paragraph);
        draft = null;
      }
    },
    (text) => {
      if (inText && run && ignoredDepth === 0) run.text += text;
    },
  );
  return paragraphs;
}

// --- public entry, one file at a time ---------------------------------------------------------

async function read(bytes: Uint8Array): Promise<Paragraph[]> {
  const kind = classify(bytes);
  if (kind === 'doc' || kind === 'rtf' || kind === 'odt') throw new DocxReadError('legacy_format', kind);
  if (kind === 'not_docx') throw new DocxReadError('not_docx');
  if (kind === 'broken_zip') throw new DocxReadError('unreadable');

  const parts = extractParts(bytes);
  const stylesXml = parts.get(STYLES_PART);
  const documentXml = parts.get(DOCUMENT_PART);
  if (!stylesXml || !documentXml) throw new DocxReadError('unreadable');
  const styles = await readStyles(stylesXml);
  return readParagraphs(documentXml, styles);
}

// Process-wide: a big file is held in memory and parsed in slices; reading one at a time keeps that bounded.
let queueTail: Promise<unknown> = Promise.resolve();

export function readDocx(bytes: Uint8Array): Promise<Paragraph[]> {
  const result = queueTail.then(() => read(bytes));
  queueTail = result.catch(() => undefined);
  return result;
}
