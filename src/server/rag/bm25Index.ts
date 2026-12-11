import { preprocessQuery } from '../nlp/preprocessor.ts';

export interface Bm25Document {
  id: string;
  text: string;
}

export interface Bm25SearchHit {
  id: string;
  score: number;
}

const BM25_EXTRA_STOPWORDS = new Set([
  'who',
  'what',
  'when',
  'where',
  'why',
  'how',
  'which',
  'whom',
  'whose',
  'does',
  'did',
  'done',
  'can',
  'could',
  'would',
  'should',
  'will',
  'shall',
  'may',
  'might',
  'must',
  'about',
  'tell',
  'please',
  'give',
  'get',
  'got',
  'have',
  'has',
  'had',
  'was',
  'were',
  'been',
  'being',
  'yesterday',
  'today',
  'tomorrow',
  'ఎలా',
  'ఏమి',
  'ఎవరు',
  'ఎప్పుడు',
  'ఎక్కడ',
  'చెప్పండి',
]);

/**
 * Okapi BM25 sparse keyword retrieval engine (k1 = 1.5, b = 0.75)
 * with Unicode-safe bilingual English & Telugu canonical tokenization.
 */
export class Bm25Index {
  private readonly k1: number;
  private readonly b: number;
  private readonly docs: { id: string; length: number; tf: Map<string, number> }[] = [];
  private readonly docFreq = new Map<string, number>();
  private avgDocLength = 0;

  constructor(documents: Bm25Document[], k1 = 1.5, b = 0.75) {
    this.k1 = k1;
    this.b = b;

    let totalLen = 0;
    for (const doc of documents) {
      const tokens = this.tokenize(doc.text);
      const tf = new Map<string, number>();
      for (const token of tokens) {
        tf.set(token, (tf.get(token) ?? 0) + 1);
      }
      for (const term of tf.keys()) {
        this.docFreq.set(term, (this.docFreq.get(term) ?? 0) + 1);
      }
      this.docs.push({ id: doc.id, length: tokens.length, tf });
      totalLen += tokens.length;
    }

    this.avgDocLength = this.docs.length > 0 ? totalLen / this.docs.length : 1;
  }

  private tokenize(text: string): string[] {
    const { filtered_tokens } = preprocessQuery(text);
    return filtered_tokens.filter((token) => !BM25_EXTRA_STOPWORDS.has(token));
  }

  search(query: string, topK = 10): Bm25SearchHit[] {
    if (this.docs.length === 0) return [];
    const queryTerms = Array.from(new Set(this.tokenize(query)));
    if (queryTerms.length === 0) return [];

    const N = this.docs.length;
    const hits: Bm25SearchHit[] = [];

    for (const doc of this.docs) {
      let score = 0;
      for (const term of queryTerms) {
        const freq = doc.tf.get(term) ?? 0;
        if (freq === 0) continue;
        const df = this.docFreq.get(term) ?? 0;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        const numerator = freq * (this.k1 + 1);
        const denominator = freq + this.k1 * (1 - this.b + this.b * (doc.length / this.avgDocLength));
        score += idf * (numerator / denominator);
      }

      if (score > 0) {
        hits.push({ id: doc.id, score: Number(score.toFixed(6)) });
      }
    }

    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, topK);
  }
}
