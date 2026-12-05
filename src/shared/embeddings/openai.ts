import { EmbedderUnavailable, type Embedder } from './index';

const MODEL = 'text-embedding-3-small';
const DIMENSIONS = 512;
const ENDPOINT = 'https://api.openai.com/v1/embeddings';

export interface OpenAiEmbedderOptions {
  apiKey: string;
  fetch?: typeof globalThis.fetch;
  batchSize?: number;
  timeoutMs: number;
}

/** OpenAI adapter for the Embedder port. Error messages name only the kind of failure, never the input. */
export function createOpenAiEmbedder(options: OpenAiEmbedderOptions): Embedder {
  const { apiKey, timeoutMs, batchSize = 100 } = options;
  const doFetch = options.fetch ?? globalThis.fetch;

  async function embedBatch(input: string[]): Promise<number[][]> {
    let response: Response;
    try {
      response = await doFetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: MODEL, input, dimensions: DIMENSIONS }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      throw new EmbedderUnavailable(timedOut ? 'Embeddings request timed out' : 'Embeddings request failed (network)');
    }
    if (!response.ok) {
      throw new EmbedderUnavailable(`Embeddings provider answered HTTP ${response.status}`);
    }
    let data: { index?: number; embedding?: unknown }[];
    try {
      data = ((await response.json()) as { data: typeof data }).data;
    } catch {
      throw new EmbedderUnavailable('Embeddings provider answered with an unreadable body');
    }
    if (!Array.isArray(data) || data.length !== input.length) {
      throw new EmbedderUnavailable('Embeddings provider returned the wrong number of vectors');
    }
    const ordered = [...data].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    return ordered.map((item) => {
      const v = item.embedding;
      if (!Array.isArray(v) || v.length !== DIMENSIONS) {
        throw new EmbedderUnavailable(`Embeddings provider returned a vector of the wrong length (expected ${DIMENSIONS})`);
      }
      return v as number[];
    });
  }

  return {
    model: MODEL,
    dimensions: DIMENSIONS,
    async embed(texts) {
      const out: number[][] = [];
      for (let i = 0; i < texts.length; i += batchSize) {
        out.push(...(await embedBatch(texts.slice(i, i + batchSize))));
      }
      return out;
    },
  };
}
