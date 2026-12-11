import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { documentChunksMetadata, documents } from '../../db/schema.ts';
import type { RagPipelineDomain, RetrievalResponse, RetrievedChunk } from '../../types/api.ts';
import { preprocessQuery } from '../nlp/preprocessor.ts';
import { Bm25Index, type Bm25SearchHit } from './bm25Index.ts';
import {
  buildLocalHashedEmbedding,
  getActiveEmbeddingProvider,
  type EmbeddingProvider,
} from './embeddings.ts';
import {
  isQdrantConfigured,
  rankByCosineSimilarity,
  searchQdrantDense,
  type DenseSearchHit,
} from './vectorStore.ts';

export interface IndexedChunkCandidate {
  chunkId: string;
  documentId: string;
  title: string;
  organization: string;
  domain: RagPipelineDomain;
  content: string;
  sectionHeading: string | null;
  sourceUrl: string | null;
  lastVerifiedDate: string;
  embedding?: number[];
  embeddingProviderName?: string;
}

export interface HybridRetrievalOptions {
  topK?: number;
  rrfK?: number;
  embeddingProvider?: EmbeddingProvider;
}

export function computeTermOverlapBoost(query: string, chunkText: string, heading: string | null): number {
  const { filtered_tokens: queryTokens } = preprocessQuery(query);
  const uniqueQuery = Array.from(new Set(queryTokens.filter((t) => t.length > 1)));
  if (uniqueQuery.length === 0) return 0;

  const { filtered_tokens: docTokens } = preprocessQuery(`${heading ?? ''} ${chunkText}`);
  const docSet = new Set(docTokens);

  let matched = 0;
  for (const term of uniqueQuery) {
    if (docSet.has(term)) matched += 1;
  }

  return matched / uniqueQuery.length;
}

/**
 * Pure Reciprocal Rank Fusion (RRF) + Deterministic Reranker + Evidence Sufficiency Check.
 * Decoupled from DB/network so it can be deterministically unit-tested and benchmarked.
 */
export function fuseAndRerank(params: {
  query: string;
  domain: RagPipelineDomain;
  candidates: IndexedChunkCandidate[];
  denseHits: DenseSearchHit[];
  bm25Hits: Bm25SearchHit[];
  topK?: number;
  rrfK?: number;
}): RetrievalResponse {
  const { query, domain, candidates, denseHits, bm25Hits, topK = 5, rrfK = 60 } = params;
  const candidateMap = new Map(candidates.map((c) => [c.chunkId, c]));

  const denseScoreMap = new Map<string, number>();
  const denseRankMap = new Map<string, number>();
  denseHits.forEach((hit, index) => {
    denseScoreMap.set(hit.id, hit.score);
    denseRankMap.set(hit.id, index + 1);
  });

  const bm25ScoreMap = new Map<string, number>();
  const bm25RankMap = new Map<string, number>();
  bm25Hits.forEach((hit, index) => {
    bm25ScoreMap.set(hit.id, hit.score);
    bm25RankMap.set(hit.id, index + 1);
  });

  const unionIds = new Set<string>([...denseScoreMap.keys(), ...bm25ScoreMap.keys()]);
  const maxRrfTheoretical = 2 / (rrfK + 1);
  const scored: RetrievedChunk[] = [];

  for (const id of unionIds) {
    const candidate = candidateMap.get(id);
    if (!candidate) continue;

    const dRank = denseRankMap.get(id);
    const bRank = bm25RankMap.get(id);
    const rrfScore = (dRank ? 1 / (rrfK + dRank) : 0) + (bRank ? 1 / (rrfK + bRank) : 0);

    const denseScore = Math.max(0, denseScoreMap.get(id) ?? 0);
    const bm25Score = Math.max(0, bm25ScoreMap.get(id) ?? 0);
    const normalizedRrf = Math.min(1, rrfScore / maxRrfTheoretical);
    const overlapBoost = computeTermOverlapBoost(query, candidate.content, candidate.sectionHeading);

    // Reranker combines normalized RRF (50%), dense cosine similarity (30%), and query term coverage (20%)
    const rerankScore = normalizedRrf * 0.5 + Math.min(1, denseScore) * 0.3 + overlapBoost * 0.2;

    scored.push({
      chunk_id: candidate.chunkId,
      document_id: candidate.documentId,
      title: candidate.title,
      organization: candidate.organization,
      domain,
      content: candidate.content,
      source_url: candidate.sourceUrl,
      last_verified_date: candidate.lastVerifiedDate,
      dense_score: Number(denseScore.toFixed(4)),
      bm25_score: Number(bm25Score.toFixed(4)),
      fusion_score: Number(rrfScore.toFixed(5)),
      rerank_score: Number(rerankScore.toFixed(4)),
    });
  }

  scored.sort((a, b) => (b.rerank_score ?? 0) - (a.rerank_score ?? 0));
  const topResults = scored.slice(0, topK);

  // Calibrated Evidence Sufficiency Check:
  // High-dimensional neural embeddings (e.g., gemini-embedding-2 3072-dim) have a higher OOD cosine baseline (~0.44-0.55)
  // than local hashed bag-of-trigrams vectors (~0.0-0.12), so calibrate the semantic floor accordingly.
  const best = topResults[0];
  const bestCandidate = best ? candidateMap.get(best.chunk_id) : undefined;
  const isHighDimNeural =
    (bestCandidate?.embedding?.length ?? 0) >= 768 ||
    Boolean(bestCandidate?.embeddingProviderName?.startsWith('gemini-'));
  const lexicalDenseFloor = isHighDimNeural ? 0.56 : 0.15;

  const hasLexicalAndSemantic =
    Boolean(best) && best.bm25_score >= 0.45 && best.dense_score >= lexicalDenseFloor;
  const hasStrongSemantic = Boolean(best) && best.dense_score >= 0.72;
  const insufficientEvidence =
    !best || (!hasLexicalAndSemantic && !hasStrongSemantic) || (best.rerank_score ?? 0) < 0.22;

  return {
    domain,
    retrieved_chunks: topResults,
    insufficient_evidence: insufficientEvidence,
  };
}

/**
 * Executes isolated hybrid retrieval (Dense Vector Search + BM25 -> RRF -> Reranking -> Evidence Check)
 * strictly within a single RAG domain ('agriculture' | 'schemes' | 'livestock').
 */
export async function retrieveFromDomain(
  domain: RagPipelineDomain,
  query: string,
  options: HybridRetrievalOptions = {},
): Promise<RetrievalResponse> {
  const topK = Math.min(20, Math.max(1, options.topK ?? 5));
  const candidatePool = Math.max(topK * 3, 15);

  const rows = await db
    .select({
      chunkId: documentChunksMetadata.vectorPointId,
      documentId: documents.id,
      title: documents.title,
      organization: documents.sourceOrganization,
      content: documentChunksMetadata.content,
      sectionHeading: documentChunksMetadata.sectionHeading,
      metadata: documentChunksMetadata.metadata,
      sourceUrl: documents.sourceUrl,
      lastVerifiedDate: documents.lastVerifiedDate,
    })
    .from(documentChunksMetadata)
    .innerJoin(documents, eq(documentChunksMetadata.documentId, documents.id))
    .where(and(eq(documents.domain, domain), eq(documents.status, 'indexed')));

  if (rows.length === 0) {
    return {
      domain,
      retrieved_chunks: [],
      insufficient_evidence: true,
    };
  }

  const candidates: IndexedChunkCandidate[] = rows.map((row) => {
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    const rawEmbedding = Array.isArray(meta['embedding']) ? (meta['embedding'] as number[]) : undefined;
    const providerName =
      typeof meta['embedding_provider'] === 'string' ? meta['embedding_provider'] : undefined;
    return {
      chunkId: row.chunkId,
      documentId: String(row.documentId),
      title: row.title,
      organization: row.organization,
      domain,
      content: row.content,
      sectionHeading: row.sectionHeading,
      sourceUrl: row.sourceUrl,
      lastVerifiedDate: row.lastVerifiedDate,
      embedding: rawEmbedding,
      embeddingProviderName: providerName,
    };
  });

  // 1. Sparse BM25 Search (isolated to this domain)
  const bm25 = new Bm25Index(
    candidates.map((c) => ({
      id: c.chunkId,
      text: `${c.title} ${c.sectionHeading ?? ''} ${c.content}`,
    })),
  );
  const bm25Hits = bm25.search(query, candidatePool);

  // 2. Dense Vector Search (Qdrant if configured, otherwise persisted PostgreSQL cosine vectors)
  const activeProvider = options.embeddingProvider ?? getActiveEmbeddingProvider();
  let denseHits: DenseSearchHit[] = [];

  // Match query embedding space to stored chunk embedding space
  const storedProviderName = candidates.find((c) => c.embeddingProviderName)?.embeddingProviderName;
  const queryVector =
    storedProviderName === 'local-hashed-multilingual-256'
      ? buildLocalHashedEmbedding(query)
      : (await activeProvider.embedTexts([query]))[0];

  if (isQdrantConfigured()) {
    try {
      denseHits = await searchQdrantDense(domain, queryVector, candidatePool);
    } catch (err) {
      console.warn(`Qdrant dense search failed for ${domain}, using persisted PostgreSQL vectors:`, err);
      denseHits = rankByCosineSimilarity(
        queryVector,
        candidates
          .filter((c) => c.embedding && c.embedding.length === queryVector.length)
          .map((c) => ({ id: c.chunkId, vector: c.embedding! })),
        candidatePool,
      );
    }
  } else {
    denseHits = rankByCosineSimilarity(
      queryVector,
      candidates
        .filter((c) => c.embedding && c.embedding.length === queryVector.length)
        .map((c) => ({ id: c.chunkId, vector: c.embedding! })),
      candidatePool,
    );
  }

  return fuseAndRerank({
    query,
    domain,
    candidates,
    denseHits,
    bm25Hits,
    topK,
    rrfK: options.rrfK ?? 60,
  });
}
