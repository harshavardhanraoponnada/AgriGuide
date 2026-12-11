import type { ExtractedEntities } from '../../../types/api.ts';
import { retrieveFromDomain, type HybridRetrievalOptions } from '../hybridRetriever.ts';
import type { DomainPipelineResult } from './agricultureRag.ts';

const VETERINARY_RED_FLAG_DISEASES = new Set([
  'Mastitis',
  'Foot and Mouth Disease (FMD)',
  'Hemorrhagic Septicemia (HS)',
  'Black Quarter (BQ)',
  'Brucellosis',
  'Lumpy Skin Disease (LSD)',
  'Bloat / Tympany',
  'Milk Fever',
]);

const VETERINARY_RED_FLAG_SYMPTOMS = new Set([
  'Fever',
  'Swollen udder',
  'Clots or blood in milk',
  'Loss of appetite',
  'Mouth or hoof blisters',
  'Diarrhea / Scours',
]);

export interface LivestockPipelineResult extends DomainPipelineResult {
  veterinary_alert_required: boolean;
}

export function buildLivestockRetrievalQuery(
  query: string,
  entities: ExtractedEntities = {},
): string {
  const hints: string[] = [];
  if (entities.animal_type?.length) hints.push(...entities.animal_type);
  if (entities.disease?.length) hints.push(...entities.disease);
  if (entities.symptoms?.length) hints.push(...entities.symptoms);
  if (entities.season?.length) hints.push(...entities.season);

  const uniqueHints = Array.from(new Set(hints));
  return uniqueHints.length > 0 ? `${query} ${uniqueHints.join(' ')}` : query;
}

export function evaluateVeterinaryGuardrail(
  query: string,
  entities: ExtractedEntities = {},
): { alertRequired: boolean; safetyNotes: string[] } {
  const hasRedFlagDisease = Boolean(
    entities.disease?.some((d) => VETERINARY_RED_FLAG_DISEASES.has(d)),
  );
  const hasRedFlagSymptom = Boolean(
    entities.symptoms?.some((s) => VETERINARY_RED_FLAG_SYMPTOMS.has(s)),
  );
  const hasClinicalKeywords =
    /\b(antibiotic|injection|medicine|dosage|bloat|bleeding|collapse|unable to stand|abortion|mastitis|swollen udder|clots in milk|fever)\b|పొదుగు వాపు|జ్వరం|గాలికుంటు|గొంతువాపు|మందు/i.test(
      query,
    );

  const alertRequired = hasRedFlagDisease || hasRedFlagSymptom || hasClinicalKeywords;
  const safetyNotes: string[] = [];

  if (alertRequired) {
    safetyNotes.push(
      'VETERINARY SAFETY GUARDRAIL: Clinical symptoms or infectious animal diseases require immediate physical examination by a registered veterinarian or Government Veterinary Hospital (1962 helpline where active). Do not administer unverified antibiotics or injections without veterinary prescription.',
    );
  }

  return { alertRequired, safetyNotes };
}

/**
 * Isolated Pipeline 3: Livestock RAG
 * Strictly retrieves only from the 'livestock' domain index (NDDB / DAHD / ICAR-IVRI)
 * and enforces mandatory veterinary safety guardrails.
 */
export async function runLivestockRag(
  query: string,
  entities: ExtractedEntities = {},
  options: HybridRetrievalOptions = {},
): Promise<LivestockPipelineResult> {
  const startedAt = performance.now();
  const enrichedQuery = buildLivestockRetrievalQuery(query, entities);
  const retrieval = await retrieveFromDomain('livestock', enrichedQuery, options);
  const { alertRequired, safetyNotes } = evaluateVeterinaryGuardrail(query, entities);

  return {
    ...retrieval,
    domain: 'livestock',
    enriched_query: enrichedQuery,
    safety_notes: safetyNotes,
    veterinary_alert_required: alertRequired,
    latency_ms: Math.round(performance.now() - startedAt),
  };
}
