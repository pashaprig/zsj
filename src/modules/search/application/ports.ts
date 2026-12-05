import type { Language } from '@/modules/issues';

/** The transaction a writer runs in; opaque here, the infra adapter narrows it. */
export type SearchTx = unknown;

export type NearestPassage = { articleId: string; content: string; similarity: number };

export type PassageRow = {
  articleId: string;
  language: Language;
  content: string;
  embedding: number[];
  model: string;
};

export interface PassageIndex {
  /** Best passage per article of one language, most similar first, at most `limit` articles. */
  nearest(language: Language, vector: number[], limit: number): Promise<NearestPassage[]>;
}

export interface PassageWriter {
  /** Replace the passages of these articles inside the given transaction. */
  replace(tx: SearchTx, articleIds: string[], rows: PassageRow[]): Promise<void>;
}

export interface MonthlyCount {
  /** Count one search in the month; false when the limit is already reached. */
  tryCount(month: string, limit: number): Promise<boolean>;
}

export interface MinuteWindow {
  /** Record and allow a search from this address, or refuse it (refusals are not recorded). */
  allow(addressKey: string, nowMs: number): boolean;
}
