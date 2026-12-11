import type {
  ExtractedEntities,
  RagPipelineDomain,
  RetrievedChunk,
} from '../../../types/api.ts';
import type { HybridRetrievalOptions } from '../hybridRetriever.ts';
import { runAgricultureRag, type DomainPipelineResult } from './agricultureRag.ts';
import { runSchemesRag } from './schemesRag.ts';
import { runLivestockRag, type LivestockPipelineResult } from './livestockRag.ts';

export interface MultiDomainRagResult {
  pipelines_invoked: RagPipelineDomain[];
  per_domain_results: Partial<Record<RagPipelineDomain, DomainPipelineResult>>;
  aggregated_chunks: RetrievedChunk[];
  insufficient_evidence: boolean;
  safety_notes: string[];
  veterinary_alert_required: boolean;
  retrieval_latency_ms: number;
}

/**
 * Executes 1, 2, or all 3 logically isolated domain RAG pipelines in parallel
 * based on the independent NLP Query Router output, then aggregates evidence cleanly
 * with strict source provenance and zero cross-domain index mixing.
 */
export async function executeDomainRagPipelines(
  targetPipelines: RagPipelineDomain[],
  query: string,
  entities: ExtractedEntities = {},
  options: HybridRetrievalOptions = {},
): Promise<MultiDomainRagResult> {
  const startedAt = performance.now();
  const uniquePipelines = Array.from(new Set(targetPipelines));

  if (uniquePipelines.length === 0) {
    return {
      pipelines_invoked: [],
      per_domain_results: {},
      aggregated_chunks: [],
      insufficient_evidence: true,
      safety_notes: [],
      veterinary_alert_required: false,
      retrieval_latency_ms: 0,
    };
  }

  // Per-pipeline topK balances context budget cleanly for mixed-domain queries
  const perDomainTopK =
    options.topK ?? (uniquePipelines.length === 1 ? 5 : uniquePipelines.length === 2 ? 3 : 2);

  const runs = await Promise.all(
    uniquePipelines.map(async (domain) => {
      const domainOpts: HybridRetrievalOptions = { ...options, topK: perDomainTopK };
      if (domain === 'agriculture') {
        return { domain, result: await runAgricultureRag(query, entities, domainOpts) };
      }
      if (domain === 'schemes') {
        return { domain, result: await runSchemesRag(query, entities, domainOpts) };
      }
      return { domain, result: await runLivestockRag(query, entities, domainOpts) };
    }),
  );

  const perDomainResults: Partial<Record<RagPipelineDomain, DomainPipelineResult>> = {};
  const seenChunkIds = new Set<string>();
  const aggregatedChunks: RetrievedChunk[] = [];
  const safetyNotesSet = new Set<string>();
  let veterinaryAlertRequired = false;
  let anyPipelineSufficient = false;

  for (const { domain, result } of runs) {
    perDomainResults[domain] = result;
    if (!result.insufficient_evidence) {
      anyPipelineSufficient = true;
    }
    for (const note of result.safety_notes) {
      safetyNotesSet.add(note);
    }
    if (domain === 'livestock' && (result as LivestockPipelineResult).veterinary_alert_required) {
      veterinaryAlertRequired = true;
    }
    for (const chunk of result.retrieved_chunks) {
      if (!seenChunkIds.has(chunk.chunk_id)) {
        seenChunkIds.add(chunk.chunk_id);
        aggregatedChunks.push(chunk);
      }
    }
  }

  aggregatedChunks.sort((a, b) => (b.rerank_score ?? 0) - (a.rerank_score ?? 0));

  return {
    pipelines_invoked: uniquePipelines,
    per_domain_results: perDomainResults,
    aggregated_chunks: aggregatedChunks,
    insufficient_evidence: !anyPipelineSufficient || aggregatedChunks.length === 0,
    safety_notes: Array.from(safetyNotesSet),
    veterinary_alert_required: veterinaryAlertRequired,
    retrieval_latency_ms: Math.round(performance.now() - startedAt),
  };
}
