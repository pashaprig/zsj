/** The article body: an ordered array of text blocks, rendered as React text, never HTML (AC-06). Pure. */
import { ValidationError } from '@/shared/errors';

export type Block = { kind: 'paragraph' | 'subheading'; text: string };

export function parseBody(value: unknown): Block[] {
  if (!Array.isArray(value)) throw new ValidationError('Article body must be an array of blocks');
  return value.map((item, i): Block => {
    const block = item as { kind?: unknown; text?: unknown } | null;
    if (
      typeof block !== 'object' ||
      block === null ||
      (block.kind !== 'paragraph' && block.kind !== 'subheading') ||
      typeof block.text !== 'string' ||
      block.text === ''
    ) {
      throw new ValidationError(`Invalid article body block at ${i}`);
    }
    return { kind: block.kind, text: block.text };
  });
}

export function bodyLength(blocks: readonly Block[]): number {
  return blocks.reduce((sum, b) => sum + b.text.length, 0);
}
