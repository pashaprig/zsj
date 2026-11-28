// Public API of the `issues` module. Everything outside the module imports only from here (ADR-0004).
export {
  FIRST_YEAR,
  compareIssues,
  formatIssueKey,
  formatIssueLabel,
  parseArchiveSegment,
  parseIssueKey,
  parseYear,
  type ArchiveSegment,
  type IssueKey,
} from './domain/issue-key';
export {
  LANGUAGES,
  coverPath,
  isLanguage,
  otherLanguage,
  parseCoverSize,
  type CoverSize,
  type Language,
} from './domain/language';
