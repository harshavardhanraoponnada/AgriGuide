import type { NlpAnalysisResult, SupportedLanguage } from '../../types/api.ts';
import { detectLanguage } from './languageDetector.ts';
import { preprocessQuery } from './preprocessor.ts';
import { extractEntities } from './entityExtractor.ts';
import { classifyIntent } from './intentClassifier.ts';
import { classifyDomain } from './domainClassifier.ts';

export interface DetailedNlpAnalysis extends NlpAnalysisResult {
  domain_scores: {
    agriculture: number;
    schemes: number;
    livestock: number;
  };
  canonical_feature_text: string;
}

/**
 * Executes the complete independent 6-module NLP pipeline:
 * 1. Language Detection (English / Telugu Unicode + Romanized Telugu + hint override)
 * 2. Text Preprocessing & Telugu Concept Canonicalization
 * 3. Bilingual Named Entity Recognition (14 domain entity types)
 * 4. Multinomial Naive Bayes Intent Classification
 * 5. Multi-Label Domain Classification (agriculture | schemes | livestock | mixed | out_of_domain)
 * 6. Deterministic Query Router -> target_pipelines[]
 *
 * Completely independent of Gemini API.
 */
export function analyzeQuery(
  rawText: string,
  languageHint?: SupportedLanguage,
): DetailedNlpAnalysis {
  // Module 1: Language Detection
  const langResult = detectLanguage(rawText, languageHint);

  // Module 2: Text Preprocessing & Canonical Feature Expansion
  const preprocessed = preprocessQuery(rawText);

  // Module 3: Bilingual Entity Extraction
  const entities = extractEntities(preprocessed.normalized_text);

  // Module 4: Intent Classification
  const intentResult = classifyIntent(
    preprocessed.filtered_tokens,
    preprocessed.canonical_feature_text,
    entities,
  );

  // Module 5: Domain Classification & Multi-Domain Detection
  const domainResult = classifyDomain(preprocessed.filtered_tokens, entities);

  // Module 6: Query Router reconciliation
  let resolvedIntent: string = intentResult.intent;
  let resolvedIntentConfidence = intentResult.intent_confidence;

  if (domainResult.domain === 'out_of_domain') {
    resolvedIntent = 'out_of_domain';
    resolvedIntentConfidence = Math.max(intentResult.intent_confidence, domainResult.domain_confidence);
  } else if (domainResult.domain === 'mixed') {
    // Preserve scheme_eligibility if eligibility is explicitly requested alongside another domain,
    // otherwise mark mixed_advisory
    if (resolvedIntent !== 'scheme_eligibility') {
      resolvedIntent = 'mixed_advisory';
      resolvedIntentConfidence = Number(
        Math.min(0.95, (intentResult.intent_confidence + domainResult.domain_confidence) / 2).toFixed(3),
      );
    }
  } else if (resolvedIntent === 'out_of_domain') {
    // Reconcile when domain classifier strongly identified a domain via Telugu/entity features
    if (domainResult.domain === 'agriculture') resolvedIntent = 'crop_advisory';
    else if (domainResult.domain === 'schemes') resolvedIntent = 'scheme_information';
    else if (domainResult.domain === 'livestock') resolvedIntent = 'livestock_nutrition_management';
  }

  return {
    original_text: preprocessed.original_text,
    normalized_text: preprocessed.normalized_text,
    detected_language: langResult.detected_language,
    language_confidence: langResult.language_confidence,
    intent: resolvedIntent,
    intent_confidence: Number(resolvedIntentConfidence.toFixed(3)),
    domain: domainResult.domain,
    domain_confidence: domainResult.domain_confidence,
    target_pipelines: domainResult.target_pipelines,
    entities,
    domain_scores: domainResult.domain_scores,
    canonical_feature_text: preprocessed.canonical_feature_text,
  };
}
