export type SupportedLanguage = 'en' | 'te' | 'auto';
export type ResolvedLanguage = 'en' | 'te';

export type AdvisoryDomain =
  | 'agriculture'
  | 'schemes'
  | 'livestock'
  | 'mixed'
  | 'out_of_domain';

export type RagPipelineDomain = 'agriculture' | 'schemes' | 'livestock';

export type EligibilityOutcome = 'Eligible' | 'Not eligible' | 'Needs more information';

export interface ExtractedEntities {
  crop?: string[];
  soil_type?: string[];
  location?: string[];
  district?: string[];
  land_area?: string[];
  season?: string[];
  fertilizer?: string[];
  pest?: string[];
  disease?: string[];
  scheme_name?: string[];
  animal_type?: string[];
  animal_age?: string[];
  symptoms?: string[];
  quantities?: string[];
}

export interface NlpAnalysisResult {
  original_text: string;
  normalized_text: string;
  detected_language: ResolvedLanguage;
  language_confidence: number;
  intent: string;
  intent_confidence: number;
  domain: AdvisoryDomain;
  domain_confidence: number;
  target_pipelines: RagPipelineDomain[];
  entities: ExtractedEntities;
}

export interface RetrievedChunk {
  chunk_id: string;
  document_id: string;
  title: string;
  organization: string;
  domain: RagPipelineDomain;
  content: string;
  source_url: string | null;
  last_verified_date: string;
  dense_score: number;
  bm25_score: number;
  fusion_score: number;
  rerank_score?: number;
}

export interface RetrievalResponse {
  domain: RagPipelineDomain;
  retrieved_chunks: RetrievedChunk[];
  insufficient_evidence: boolean;
}

export interface EligibilityAssessmentResult {
  scheme_id: number;
  scheme_slug: string;
  scheme_name: string;
  outcome: EligibilityOutcome;
  explanation: string;
  matched_criteria: string[];
  failed_criteria: string[];
  missing_fields: string[];
  rule_version: string;
  last_verified_date: string;
  official_source_url: string;
  requires_verification: boolean;
}

export interface ChatRequestPayload {
  query: string;
  language?: SupportedLanguage;
  conversation_id?: number;
  session_token?: string;
  input_mode?: 'text' | 'voice';
  farmer_profile?: Record<string, unknown>;
}

export interface ChatResponsePayload {
  conversation_id: number;
  message_id: number;
  answer: string;
  language: ResolvedLanguage;
  nlp_analysis: NlpAnalysisResult;
  pipelines_used: RagPipelineDomain[];
  retrieved_sources: RetrievedChunk[];
  eligibility_result: EligibilityAssessmentResult | null;
  insufficient_evidence: boolean;
  follow_up_questions: string[];
  latency_ms: number;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  phase: string;
  runtime: 'node-express' | 'python-fastapi';
  timestamp: string;
  capabilities: {
    database_configured: boolean;
    gemini_configured: boolean;
    vachana_configured: boolean;
    qdrant_configured: boolean;
    ffmpeg_available: boolean;
  };
  supported_languages: {
    code: ResolvedLanguage;
    label: string;
    text_supported: boolean;
    stt_verified: boolean;
    tts_verified: boolean;
  }[];
  rag_domains: RagPipelineDomain[];
}

export interface AuthenticatedUserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: 'farmer' | 'admin';
  preferredLanguage: SupportedLanguage;
}
