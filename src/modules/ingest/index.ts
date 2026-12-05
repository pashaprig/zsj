// Public API of the `ingest` module — isomorphic: pure domain helpers and types only, safe to import from
// client components (the Admin preview). Server-only use cases live in `./server`.
export {
  applyCorrection,
  type Correction,
  type CorrectionContext,
  type CorrectionError,
  type CorrectionResult,
  type SeoFieldError,
} from './domain/corrections';
export { fromProposal, type PreviewArticle, type PreviewDocument, type PreviewMatch } from './domain/preview-document';
export { checkPublish, problemsOf, type PreviewProblem, type PreviewRef } from './domain/publish-rules';
export { SEO_DESCRIPTION_MAX, SEO_TITLE_MAX, prefillSeoDescription, prefillSeoTitle } from './domain/seo-prefill';
