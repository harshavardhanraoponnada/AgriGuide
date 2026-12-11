import type {
  AuthenticatedUserProfile,
  ChatRequestPayload,
  ChatResponsePayload,
  EligibilityAssessmentResult,
  HealthCheckResponse,
  NlpAnalysisResult,
  RagPipelineDomain,
  RetrievalResponse,
  SupportedLanguage,
} from '../types/api';
import type { SchemeReferenceItem } from '../data/referenceCatalog';
import { authFetch, optionalAuthFetch } from '../lib/firebase';

export class ApiError extends Error {
  readonly status: number;
  readonly phasePending: boolean;

  constructor(message: string, status: number, phasePending = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.phasePending = phasePending;
  }
}

export function resolveApiBaseUrl(configuredBase?: string): string {
  const raw = (configuredBase ?? import.meta.env?.VITE_API_BASE_URL ?? '').trim();
  if (!raw) return '';
  return raw.replace(/\/+$/, '');
}

export function buildApiUrl(path: string, configuredBase?: string): string {
  const base = resolveApiBaseUrl(configuredBase);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') ?? '';
  let body: Record<string, unknown> | null = null;
  if (contentType.includes('application/json')) {
    body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  }
  if (!res.ok) {
    const message =
      (body && typeof body['error'] === 'string' && body['error']) ||
      `Request failed with HTTP ${res.status}`;
    const phasePending = Boolean(res.status === 501 || body?.['phase_pending']);
    throw new ApiError(message, res.status, phasePending);
  }
  return body as T;
}

export async function fetchHealth(): Promise<HealthCheckResponse> {
  const res = await fetch(buildApiUrl('/api/health'), {
    headers: { Accept: 'application/json' },
  });
  return parseJsonOrThrow<HealthCheckResponse>(res);
}

export async function fetchCurrentUser(): Promise<AuthenticatedUserProfile> {
  const res = await authFetch(buildApiUrl('/api/auth/me'));
  const data = await parseJsonOrThrow<{ user: AuthenticatedUserProfile }>(res);
  return data.user;
}

export async function sendChatQuery(payload: ChatRequestPayload): Promise<ChatResponsePayload> {
  const res = await optionalAuthFetch(buildApiUrl('/api/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<ChatResponsePayload>(res);
}

export async function analyzeQueryNlp(
  text: string,
  languageHint?: string,
): Promise<NlpAnalysisResult> {
  const res = await fetch(buildApiUrl('/api/nlp/analyze'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ text, language_hint: languageHint }),
  });
  return parseJsonOrThrow<NlpAnalysisResult>(res);
}

export async function transcribeVoiceAudio(
  audioBlob: Blob,
  language?: string,
): Promise<{ text: string; language: string; status: string }> {
  const form = new FormData();
  form.append('audio_file', audioBlob, 'recording.webm');
  if (language && language !== 'auto') {
    form.append('language', language);
  }
  const res = await fetch(buildApiUrl('/api/voice/transcribe'), {
    method: 'POST',
    body: form,
  });
  return parseJsonOrThrow<{ text: string; language: string; status: string }>(res);
}

export async function synthesizeVoiceSpeech(payload: {
  text: string;
  language: string;
  voice?: string;
  speed?: number;
}): Promise<{ audioBlob: Blob; mimeType: string; voice: string | null }> {
  const res = await fetch(buildApiUrl('/api/voice/synthesize'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    await parseJsonOrThrow(res);
  }
  const mimeType = res.headers.get('content-type') ?? 'audio/mpeg';
  const audioBlob = await res.blob();
  return {
    audioBlob,
    mimeType,
    voice: res.headers.get('x-tts-voice'),
  };
}

export async function checkSchemeEligibility(payload: {
  scheme_slug: string;
  profile: Record<string, string | number | boolean>;
}): Promise<EligibilityAssessmentResult> {
  const res = await optionalAuthFetch(buildApiUrl('/api/schemes/check-eligibility'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<EligibilityAssessmentResult>(res);
}

export interface ApiSchemeRecord extends SchemeReferenceItem {
  id: number;
}

export interface PersistedConversation {
  id: number;
  userId: number | null;
  sessionToken: string;
  title: string;
  language: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedMessage {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant';
  content: string;
  language: 'en' | 'te';
  inputMode: 'text' | 'voice';
  detectedDomain?: string | null;
  domain?: string | null;
  nlpMetadata?: { target_pipelines?: string[] } | null;
  sources: unknown;
  eligibilityResult?: unknown;
  eligibilitySnapshot?: unknown;
  insufficientEvidence?: boolean;
  createdAt: string;
}

export async function fetchSchemes(params?: {
  level?: string;
  search?: string;
}): Promise<{ total: number; schemes: ApiSchemeRecord[] }> {
  const qs = new URLSearchParams();
  if (params?.level && params.level !== 'All') qs.set('level', params.level);
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(buildApiUrl(`/api/schemes${suffix}`), {
    headers: { Accept: 'application/json' },
  });
  return parseJsonOrThrow<{ total: number; schemes: ApiSchemeRecord[] }>(res);
}

export async function fetchSchemeById(schemeId: string | number): Promise<ApiSchemeRecord> {
  const res = await fetch(buildApiUrl(`/api/schemes/${encodeURIComponent(String(schemeId))}`), {
    headers: { Accept: 'application/json' },
  });
  const data = await parseJsonOrThrow<{ scheme: ApiSchemeRecord }>(res);
  return data.scheme;
}

export async function fetchConversations(sessionToken: string): Promise<PersistedConversation[]> {
  const qs = new URLSearchParams({ session_token: sessionToken });
  const res = await optionalAuthFetch(buildApiUrl(`/api/conversations?${qs.toString()}`), {
    headers: { Accept: 'application/json' },
  });
  const data = await parseJsonOrThrow<{ conversations: PersistedConversation[] }>(res);
  return data.conversations;
}

export async function createConversation(payload: {
  session_token: string;
  title?: string;
  language?: SupportedLanguage;
}): Promise<PersistedConversation> {
  const res = await optionalAuthFetch(buildApiUrl('/api/conversations'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ conversation: PersistedConversation }>(res);
  return data.conversation;
}

export async function fetchConversationMessages(
  conversationId: number,
  sessionToken: string,
): Promise<{ conversation: PersistedConversation; messages: PersistedMessage[] }> {
  const qs = new URLSearchParams({ session_token: sessionToken });
  const res = await optionalAuthFetch(
    buildApiUrl(`/api/conversations/${conversationId}/messages?${qs.toString()}`),
    { headers: { Accept: 'application/json' } },
  );
  return parseJsonOrThrow<{ conversation: PersistedConversation; messages: PersistedMessage[] }>(res);
}

export async function submitMessageFeedback(payload: {
  message_id: number;
  helpful: boolean;
  comment?: string;
}): Promise<{ id: number; status: string }> {
  const res = await optionalAuthFetch(buildApiUrl('/api/feedback'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ id: number; status: string }>(res);
}

export interface DocumentSummary {
  id: number;
  title: string;
  sourceOrganization: string;
  domain: RagPipelineDomain;
  language: string;
  lastVerifiedDate: string;
  region: string;
  topicOrCrop: string;
  status: string;
  chunkCount: number;
  version: string;
}

export interface KnowledgeStatusResponse {
  domains: {
    domain: RagPipelineDomain;
    documents_indexed: number;
    documents_failed: number;
    chunks_indexed: number;
  }[];
  recent_jobs: {
    id: number;
    document_id: number;
    domain: RagPipelineDomain;
    status: string;
    chunks_processed: number;
    error_message: string | null;
    started_at: string;
  }[];
}

export interface AnalyticsSummaryResponse {
  total_queries: number;
  insufficient_evidence_count: number;
  avg_latency_ms: number;
  helpful_feedback_rate: number | null;
  domain_breakdown: Record<string, number>;
}

export async function fetchAdminDocuments(domain?: string): Promise<DocumentSummary[]> {
  const query = domain && domain !== 'all' ? `?domain=${encodeURIComponent(domain)}` : '';
  const res = await authFetch(buildApiUrl(`/api/documents${query}`));
  const data = await parseJsonOrThrow<{ documents: DocumentSummary[] }>(res);
  return data.documents;
}

export async function uploadAdminDocument(formData: FormData): Promise<{
  document_id: number;
  status: string;
  duplicate?: boolean;
}> {
  const res = await authFetch(buildApiUrl('/api/documents/upload'), {
    method: 'POST',
    body: formData,
  });
  return parseJsonOrThrow<{ document_id: number; status: string; duplicate?: boolean }>(res);
}

export async function triggerAdminIngest(payload: {
  document_id?: number;
  domain?: RagPipelineDomain;
  rebuild_index?: boolean;
}): Promise<{ job_id?: number; status: string; chunks_indexed: number }> {
  const res = await authFetch(buildApiUrl('/api/knowledge/ingest'), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ job_id?: number; status: string; chunks_indexed: number }>(res);
}

export async function deleteAdminDocument(documentId: number): Promise<void> {
  const res = await authFetch(buildApiUrl(`/api/documents/${documentId}`), {
    method: 'DELETE',
  });
  await parseJsonOrThrow<{ status: string }>(res);
}

export async function fetchKnowledgeStatus(): Promise<KnowledgeStatusResponse> {
  const res = await authFetch(buildApiUrl('/api/knowledge/status'));
  return parseJsonOrThrow<KnowledgeStatusResponse>(res);
}

export async function runAdminRetrievalTest(payload: {
  query: string;
  domain: RagPipelineDomain;
  top_k?: number;
}): Promise<RetrievalResponse> {
  const res = await authFetch(buildApiUrl('/api/knowledge/test-retrieval'), {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<RetrievalResponse>(res);
}

export async function fetchAdminAnalytics(): Promise<AnalyticsSummaryResponse> {
  const res = await authFetch(buildApiUrl('/api/analytics'));
  return parseJsonOrThrow<AnalyticsSummaryResponse>(res);
}
