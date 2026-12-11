import type { ExtractedEntities } from '../../../types/api.ts';
import { retrieveFromDomain, type HybridRetrievalOptions } from '../hybridRetriever.ts';
import type { DomainPipelineResult } from './agricultureRag.ts';

export function buildSchemesRetrievalQuery(
  query: string,
  entities: ExtractedEntities = {},
): string {
  const hints: string[] = [];
  if (entities.scheme_name?.length) hints.push(...entities.scheme_name);
  if (entities.location?.length) hints.push(...entities.location);
  if (entities.crop?.length) hints.push(...entities.crop);
  if (entities.animal_type?.length) hints.push(...entities.animal_type);

  const uniqueHints = Array.from(new Set(hints));
  return uniqueHints.length > 0 ? `${query} ${uniqueHints.join(' ')}` : query;
}

export function detectSchemeVerificationNotes(
  query: string,
  entities: ExtractedEntities = {},
): string[] {
  const notes: string[] = [];
  const lower = query.toLowerCase();
  if (
    entities.scheme_name?.some((s) => /annadata|rythu/i.test(s)) ||
    /annadata|rythu bharosa|andhra pradesh.*scheme|అన్నదాత|రైతు భరోసా/i.test(lower)
  ) {
    notes.push(
      'State scheme payout schedules and Government Orders (GOs) can change across fiscal years. Verify current-year Andhra Pradesh scheme notifications at your local Rythu Seva Kendra (RSK) or https://apagrisnet.gov.in.',
    );
  }
  return notes;
}

/**
 * Isolated Pipeline 2: Government Schemes RAG
 * Strictly retrieves only from the 'schemes' domain index (PM-KISAN, PMFBY, AIF, AP schemes).
 */
export async function runSchemesRag(
  query: string,
  entities: ExtractedEntities = {},
  options: HybridRetrievalOptions = {},
): Promise<DomainPipelineResult> {
  const startedAt = performance.now();
  const enrichedQuery = buildSchemesRetrievalQuery(query, entities);
  const retrieval = await retrieveFromDomain('schemes', enrichedQuery, options);
  const safetyNotes = detectSchemeVerificationNotes(query, entities);

  return {
    ...retrieval,
    domain: 'schemes',
    enriched_query: enrichedQuery,
    safety_notes: safetyNotes,
    latency_ms: Math.round(performance.now() - startedAt),
  };
}
