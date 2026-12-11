import type { RagPipelineDomain } from '../../types/api.ts';
import { cosineSimilarity } from './embeddings.ts';

export interface VectorPointRecord {
  pointId: string;
  documentId: number;
  chunkIndex: number;
  domain: RagPipelineDomain;
  vector: number[];
  payload: Record<string, unknown>;
}

export interface DenseSearchHit {
  id: string;
  score: number;
}

const DEFAULT_COLLECTION_BY_DOMAIN: Record<RagPipelineDomain, string> = {
  agriculture: 'agriguide_agriculture',
  schemes: 'agriguide_schemes',
  livestock: 'agriguide_livestock',
};

export function getQdrantCollectionName(domain: RagPipelineDomain): string {
  if (domain === 'agriculture') {
    return process.env['QDRANT_COLLECTION_AGRICULTURE']?.trim() || DEFAULT_COLLECTION_BY_DOMAIN.agriculture;
  }
  if (domain === 'schemes') {
    return process.env['QDRANT_COLLECTION_SCHEMES']?.trim() || DEFAULT_COLLECTION_BY_DOMAIN.schemes;
  }
  return process.env['QDRANT_COLLECTION_LIVESTOCK']?.trim() || DEFAULT_COLLECTION_BY_DOMAIN.livestock;
}

export function isQdrantConfigured(): boolean {
  return Boolean(process.env['QDRANT_URL']?.trim());
}

function getQdrantHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = process.env['QDRANT_API_KEY']?.trim();
  if (apiKey) {
    headers['api-key'] = apiKey;
  }
  return headers;
}

function getQdrantBaseUrl(): string {
  return (process.env['QDRANT_URL'] ?? '').trim().replace(/\/+$/, '');
}

export async function ensureQdrantCollection(
  domain: RagPipelineDomain,
  vectorSize: number,
): Promise<void> {
  if (!isQdrantConfigured()) return;
  const baseUrl = getQdrantBaseUrl();
  const collection = getQdrantCollectionName(domain);
  const headers = getQdrantHeaders();

  const checkRes = await fetch(`${baseUrl}/collections/${encodeURIComponent(collection)}`, {
    method: 'GET',
    headers,
  });
  if (checkRes.ok) return;

  const createRes = await fetch(`${baseUrl}/collections/${encodeURIComponent(collection)}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      vectors: {
        size: vectorSize,
        distance: 'Cosine',
      },
    }),
  });
  if (!createRes.ok) {
    const body = await createRes.text().catch(() => '');
    throw new Error(`Failed to create Qdrant collection ${collection}: HTTP ${createRes.status} ${body}`);
  }
}

export async function upsertPointsToQdrant(
  domain: RagPipelineDomain,
  points: VectorPointRecord[],
): Promise<void> {
  if (!isQdrantConfigured() || points.length === 0) return;
  const vectorSize = points[0].vector.length;
  await ensureQdrantCollection(domain, vectorSize);

  const baseUrl = getQdrantBaseUrl();
  const collection = getQdrantCollectionName(domain);
  const res = await fetch(
    `${baseUrl}/collections/${encodeURIComponent(collection)}/points?wait=true`,
    {
      method: 'PUT',
      headers: getQdrantHeaders(),
      body: JSON.stringify({
        points: points.map((p) => ({
          id: p.pointId,
          vector: p.vector,
          payload: {
            document_id: p.documentId,
            chunk_index: p.chunkIndex,
            domain: p.domain,
            ...p.payload,
          },
        })),
      }),
    },
  );
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Qdrant upsert failed for ${collection}: HTTP ${res.status} ${body}`);
  }
}

export async function deleteDocumentFromQdrant(
  domain: RagPipelineDomain,
  documentId: number,
): Promise<void> {
  if (!isQdrantConfigured()) return;
  const baseUrl = getQdrantBaseUrl();
  const collection = getQdrantCollectionName(domain);

  await fetch(`${baseUrl}/collections/${encodeURIComponent(collection)}/points/delete?wait=true`, {
    method: 'POST',
    headers: getQdrantHeaders(),
    body: JSON.stringify({
      filter: {
        must: [{ key: 'document_id', match: { value: documentId } }],
      },
    }),
  }).catch((err) => {
    console.warn(`Qdrant deletion warning for doc ${documentId} in ${collection}:`, err);
  });
}

export async function searchQdrantDense(
  domain: RagPipelineDomain,
  queryVector: number[],
  topK = 10,
): Promise<DenseSearchHit[]> {
  if (!isQdrantConfigured()) return [];
  const baseUrl = getQdrantBaseUrl();
  const collection = getQdrantCollectionName(domain);

  const res = await fetch(`${baseUrl}/collections/${encodeURIComponent(collection)}/points/search`, {
    method: 'POST',
    headers: getQdrantHeaders(),
    body: JSON.stringify({
      vector: queryVector,
      limit: topK,
      with_payload: false,
    }),
  });
  if (!res.ok) {
    throw new Error(`Qdrant search failed for ${collection}: HTTP ${res.status}`);
  }
  const data = (await res.json()) as { result?: { id: string | number; score: number }[] };
  return (data.result ?? []).map((item) => ({
    id: String(item.id),
    score: Number(item.score.toFixed(6)),
  }));
}

/**
 * Pure cosine similarity ranking used both by the PostgreSQL-persisted local dense vector store
 * and unit tests when Qdrant is not externally configured.
 */
export function rankByCosineSimilarity(
  queryVector: number[],
  candidates: { id: string; vector: number[] }[],
  topK = 10,
): DenseSearchHit[] {
  const scored: DenseSearchHit[] = [];
  for (const candidate of candidates) {
    if (!Array.isArray(candidate.vector) || candidate.vector.length === 0) continue;
    if (candidate.vector.length !== queryVector.length) continue;
    const sim = cosineSimilarity(queryVector, candidate.vector);
    scored.push({ id: candidate.id, score: Number(sim.toFixed(6)) });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}
