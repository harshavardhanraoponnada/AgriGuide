export interface LatencySummary {
  count: number;
  mean_ms: number;
  p50_ms: number;
  p95_ms: number;
  max_ms: number;
}

/**
 * Precision@K = (# relevant items in top K) / K
 */
export function computePrecisionAtK(
  retrievedIds: string[],
  relevantIds: Set<string>,
  k: number,
): number {
  if (k <= 0) return 0;
  const topK = retrievedIds.slice(0, k);
  const hits = topK.filter((id) => relevantIds.has(id)).length;
  return Number((hits / k).toFixed(4));
}

/**
 * Recall@K = (# unique relevant items in top K) / (# total relevant items)
 */
export function computeRecallAtK(
  retrievedIds: string[],
  relevantIds: Set<string>,
  k: number,
): number {
  if (relevantIds.size === 0 || k <= 0) return 0;
  const uniqueTopK = new Set(retrievedIds.slice(0, k));
  let hits = 0;
  for (const id of uniqueTopK) {
    if (relevantIds.has(id)) hits += 1;
  }
  return Number((hits / relevantIds.size).toFixed(4));
}

/**
 * Reciprocal Rank = 1 / rank of first relevant item (0 if none retrieved)
 */
export function computeReciprocalRank(
  retrievedIds: string[],
  relevantIds: Set<string>,
): number {
  for (let i = 0; i < retrievedIds.length; i += 1) {
    if (relevantIds.has(retrievedIds[i])) {
      return Number((1 / (i + 1)).toFixed(4));
    }
  }
  return 0;
}

/**
 * Binary nDCG@K = DCG@K / IDCG@K using log2(rank + 1) discount
 */
export function computeNdcgAtK(
  retrievedIds: string[],
  relevantIds: Set<string>,
  k: number,
): number {
  if (relevantIds.size === 0 || k <= 0) return 0;

  const topK = retrievedIds.slice(0, k);
  let dcg = 0;
  for (let i = 0; i < topK.length; i += 1) {
    if (relevantIds.has(topK[i])) {
      dcg += 1 / Math.log2(i + 2);
    }
  }

  const idealCount = Math.min(k, relevantIds.size);
  let idcg = 0;
  for (let i = 0; i < idealCount; i += 1) {
    idcg += 1 / Math.log2(i + 2);
  }

  return idcg > 0 ? Number((dcg / idcg).toFixed(4)) : 0;
}

export function computeLatencyPercentiles(latenciesMs: number[]): LatencySummary {
  if (latenciesMs.length === 0) {
    return { count: 0, mean_ms: 0, p50_ms: 0, p95_ms: 0, max_ms: 0 };
  }
  const sorted = [...latenciesMs].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const pick = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
  return {
    count: sorted.length,
    mean_ms: Number((sum / sorted.length).toFixed(2)),
    p50_ms: Number(pick(0.5).toFixed(2)),
    p95_ms: Number(pick(0.95).toFixed(2)),
    max_ms: Number(sorted[sorted.length - 1].toFixed(2)),
  };
}
