import { getGeminiClient, isGeminiConfigured } from '../llm/geminiClient.ts';
import { preprocessQuery } from '../nlp/preprocessor.ts';

export const GEMINI_EMBEDDING_MODEL = 'gemini-embedding-2';
export const LOCAL_HASH_EMBEDDING_DIM = 256;

export interface EmbeddingProvider {
  readonly name: string;
  embedTexts(texts: string[]): Promise<number[][]>;
}

export function l2Normalize(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i += 1) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return vec;
  return vec.map((v) => v / norm);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function fnv1aHash(token: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic multilingual hashed bag-of-ngrams embedding used for offline unit tests
 * or when external embedding APIs are disabled in test mode.
 */
export function buildLocalHashedEmbedding(text: string, dim = LOCAL_HASH_EMBEDDING_DIM): number[] {
  const vec = new Array<number>(dim).fill(0);
  const { filtered_tokens: tokens } = preprocessQuery(text);

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const h = fnv1aHash(tok);
    const idx = h % dim;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 1.0;

    // Add bigram feature for phrase semantics
    if (i + 1 < tokens.length) {
      const bigram = `${tok}_${tokens[i + 1]}`;
      const bh = fnv1aHash(bigram);
      vec[bh % dim] += ((bh & 1) === 0 ? 1 : -1) * 0.7;
    }

    // Add character 4-gram features for morphological variants (e.g. fertiliz* / vaccinat*)
    if (tok.length >= 4 && /^[a-z0-9]+$/.test(tok)) {
      for (let j = 0; j <= tok.length - 4; j += 1) {
        const gram = tok.slice(j, j + 4);
        const gh = fnv1aHash(`g:${gram}`);
        vec[gh % dim] += ((gh & 1) === 0 ? 1 : -1) * 0.35;
      }
    }
  }

  return l2Normalize(vec);
}

export const localHashEmbeddingProvider: EmbeddingProvider = {
  name: 'local-hashed-multilingual-256',
  async embedTexts(texts: string[]): Promise<number[][]> {
    return texts.map((t) => buildLocalHashedEmbedding(t, LOCAL_HASH_EMBEDDING_DIM));
  },
};

export const geminiEmbeddingProvider: EmbeddingProvider = {
  name: GEMINI_EMBEDDING_MODEL,
  async embedTexts(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const ai = getGeminiClient();
    const vectors: number[][] = [];

    // Embed each text individually (embedContent treats string arrays as parts of one content)
    // in bounded concurrent batches of 6.
    const concurrency = 6;
    for (let i = 0; i < texts.length; i += concurrency) {
      const batch = texts.slice(i, i + concurrency);
      const batchVectors = await Promise.all(
        batch.map(async (text) => {
          const result = await ai.models.embedContent({
            model: GEMINI_EMBEDDING_MODEL,
            contents: text,
          });
          const values = result.embeddings?.[0]?.values;
          if (!values || values.length === 0) {
            throw new Error(`Empty embedding vector returned by ${GEMINI_EMBEDDING_MODEL}.`);
          }
          return l2Normalize(values);
        }),
      );
      vectors.push(...batchVectors);
    }
    return vectors;
  },
};

export function getActiveEmbeddingProvider(preferLocal = false): EmbeddingProvider {
  if (!preferLocal && isGeminiConfigured()) {
    return geminiEmbeddingProvider;
  }
  return localHashEmbeddingProvider;
}
