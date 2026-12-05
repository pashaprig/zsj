import { NotFoundError, ValidationError } from '@/shared/errors';
import { matchToPublished, replacementCounts } from '../domain/matching';
import { fromProposal } from '../domain/preview-document';
import { proposeSplit } from '../domain/split-proposal';
import type { DocxReader, PreviewStore, PublishedArticles, VariantLookup } from './ports';

export type UploadDeps = {
  previews: Pick<PreviewStore, 'put'>;
  variants: VariantLookup;
  published: PublishedArticles;
  readDocx: DocxReader;
};

export type UploadInput = { variantId: string; sessionId: string; bytes: Uint8Array };
export type UploadResult = { variantId: string; version: string; articleCount: number; replaces: number | null };

type Refusal = { reason: string; format?: string };

/** The refusal the docx reader raised (it carries only a reason and the legacy format), else null. */
function refusalOf(err: unknown): Refusal | null {
  if (!(err instanceof Error) || err.name !== 'DocxReadError') return null;
  const { reason, format } = err as Error & Refusal;
  return format === undefined ? { reason } : { reason, format };
}

/** The Admin uploads a variant's Word file: the variant must exist, the file must be readable and have titles (AC-10, AC-12, AC-15, AC-17). */
export async function uploadVariantFile(input: UploadInput, deps: UploadDeps): Promise<UploadResult> {
  const variant = await deps.variants.variantById(input.variantId);
  if (!variant) throw new NotFoundError('No such variant');

  let paragraphs;
  try {
    paragraphs = await deps.readDocx(input.bytes);
  } catch (err) {
    const file = refusalOf(err);
    if (file) throw new ValidationError('The file cannot be used', { file });
    throw err;
  }

  const proposal = proposeSplit(paragraphs);
  if (proposal.kind === 'no_titles') throw new ValidationError('No article titles found', { file: { reason: 'no_titles' } });

  let document = fromProposal(proposal, paragraphs, variant.language);
  const published = await deps.published.publishedArticlesOf(variant.id);
  if (published.length > 0) document = matchToPublished(document, published);

  const version = await deps.previews.put(variant.id, input.sessionId, document);
  return {
    variantId: variant.id,
    version,
    articleCount: document.articles.length,
    replaces: published.length > 0 ? replacementCounts(document).replaces : null,
  };
}
