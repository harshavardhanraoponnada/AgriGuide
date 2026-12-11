import type { ExtractedEntities, RetrievalResponse } from '../../../types/api.ts';
import { retrieveFromDomain, type HybridRetrievalOptions } from '../hybridRetriever.ts';

export interface DomainPipelineResult extends RetrievalResponse {
  enriched_query: string;
  safety_notes: string[];
  latency_ms: number;
}

export function buildAgricultureRetrievalQuery(
  query: string,
  entities: ExtractedEntities = {},
): string {
  const hints: string[] = [];
  if (entities.crop?.length) hints.push(...entities.crop);
  if (entities.season?.length) hints.push(...entities.season);
  if (entities.soil_type?.length) hints.push(...entities.soil_type);
  if (entities.fertilizer?.length) hints.push(...entities.fertilizer);
  if (entities.pest?.length) hints.push(...entities.pest);
  if (entities.disease?.length) hints.push(...entities.disease);
  if (entities.district?.length) hints.push(...entities.district);

  const uniqueHints = Array.from(new Set(hints));
  return uniqueHints.length > 0 ? `${query} ${uniqueHints.join(' ')}` : query;
}

export function detectAgronomySafetyNotes(query: string, entities: ExtractedEntities = {}): string[] {
  const notes: string[] = [];
  const lower = query.toLowerCase();
  if (
    entities.pest?.length ||
    entities.disease?.length ||
    /spray|pesticide|insecticide|fungicide|chemical|dosage|పురుగు మందు/i.test(lower)
  ) {
    notes.push(
      'Before applying any chemical pesticide or fungicide, verify Economic Threshold Levels (ETL) and recommended label dosage with your local Krishi Vigyan Kendra (KVK) or Agricultural Extension Officer.',
    );
  }
  return notes;
}

/**
 * Isolated Pipeline 1: Agriculture RAG
 * Strictly retrieves only from the 'agriculture' domain index (ICAR / ANGRAU / KVK documents).
 */
export async function runAgricultureRag(
  query: string,
  entities: ExtractedEntities = {},
  options: HybridRetrievalOptions = {},
): Promise<DomainPipelineResult> {
  const startedAt = performance.now();
  const enrichedQuery = buildAgricultureRetrievalQuery(query, entities);
  const retrieval = await retrieveFromDomain('agriculture', enrichedQuery, options);
  const safetyNotes = detectAgronomySafetyNotes(query, entities);

  return {
    ...retrieval,
    domain: 'agriculture',
    enriched_query: enrichedQuery,
    safety_notes: safetyNotes,
    latency_ms: Math.round(performance.now() - startedAt),
  };
}
