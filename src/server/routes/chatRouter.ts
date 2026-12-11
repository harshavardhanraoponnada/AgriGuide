import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { conversations, messages, queryLogs } from '../../db/schema.ts';
import { optionalAuth, type AuthRequest } from '../../middleware/auth.ts';
import type {
  ChatResponsePayload,
  EligibilityAssessmentResult,
  RagPipelineDomain,
  RetrievedChunk,
} from '../../types/api.ts';
import { inferSchemeAndProfileFromText } from '../eligibility/eligibilityEngine.ts';
import { checkSchemeEligibilityInDb } from '../eligibility/eligibilityService.ts';
import {
  buildInsufficientEvidenceFallback,
  buildOutOfDomainFallback,
  synthesizeGroundedAnswer,
  type ConversationTurnContext,
} from '../llm/groundedSynthesizer.ts';
import { analyzeQuery } from '../nlp/queryRouter.ts';
import { executeDomainRagPipelines } from '../rag/pipelines/orchestrator.ts';

export const chatRouter = Router();

export const chatRequestSchema = z.object({
  query: z.string().trim().min(1, 'Query text is required.').max(2000, 'Query exceeds 2000 characters.'),
  language: z.enum(['en', 'te', 'auto']).default('auto'),
  conversation_id: z.number().int().positive().optional(),
  session_token: z.string().trim().min(8).max(128).optional(),
  input_mode: z.enum(['text', 'voice']).default('text'),
  farmer_profile: z.record(z.string(), z.unknown()).optional(),
});

function buildConversationTitle(query: string): string {
  const cleaned = query.replace(/\s+/g, ' ').trim();
  return cleaned.length > 52 ? `${cleaned.slice(0, 52)}...` : cleaned;
}

chatRouter.post('/', optionalAuth, async (req: AuthRequest, res: Response) => {
  const totalStart = performance.now();
  const parsed = chatRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid chat advisory request.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const {
    query,
    language: languageHint,
    conversation_id: requestedConversationId,
    session_token: providedSessionToken,
    input_mode: inputMode,
    farmer_profile: explicitProfile,
  } = parsed.data;

  const sessionToken = providedSessionToken ?? `ag_${crypto.randomBytes(12).toString('hex')}`;

  // 1. Independent NLP Pipeline (zero Gemini dependency)
  const nlp = analyzeQuery(query, languageHint);
  const resolvedLanguage = nlp.detected_language;

  let conversationId: number | null = null;
  let recentHistory: ConversationTurnContext[] = [];
  let retrievalLatencyMs = 0;
  let llmLatencyMs = 0;

  try {
    // 2. Resolve or create persisted conversation in PostgreSQL
    if (requestedConversationId) {
      const ownerCondition = req.dbUser
        ? and(eq(conversations.id, requestedConversationId), eq(conversations.userId, req.dbUser.id))
        : and(
            eq(conversations.id, requestedConversationId),
            eq(conversations.sessionToken, sessionToken),
          );
      const owned = await db.select().from(conversations).where(ownerCondition).limit(1);
      if (owned.length > 0) {
        conversationId = owned[0].id;
        const priorRows = await db
          .select({ role: messages.role, content: messages.content })
          .from(messages)
          .where(eq(messages.conversationId, conversationId))
          .orderBy(desc(messages.createdAt))
          .limit(4);
        recentHistory = priorRows
          .reverse()
          .filter((r): r is ConversationTurnContext => r.role === 'user' || r.role === 'assistant');

        if (owned[0].title === 'New Advisory Session') {
          await db
            .update(conversations)
            .set({ title: buildConversationTitle(query), updatedAt: new Date() })
            .where(eq(conversations.id, conversationId));
        }
      }
    }

    if (!conversationId) {
      const created = await db
        .insert(conversations)
        .values({
          userId: req.dbUser?.id ?? null,
          sessionToken,
          title: buildConversationTitle(query),
          language: resolvedLanguage,
        })
        .returning({ id: conversations.id });
      conversationId = created[0].id;
    }

    // Persist user message immediately
    await db.insert(messages).values({
      conversationId,
      role: 'user',
      content: query,
      language: resolvedLanguage,
      inputMode,
      detectedDomain: nlp.domain,
      nlpMetadata: nlp,
    });

    // 3. Domain RAG Pipelines & Deterministic Scheme Eligibility Engine
    let pipelinesUsed: RagPipelineDomain[] = [];
    let retrievedSources: RetrievedChunk[] = [];
    let eligibilityResult: EligibilityAssessmentResult | null = null;
    let insufficientEvidence = false;
    let answer = '';
    let followUpQuestions: string[] = [];

    if (nlp.domain === 'out_of_domain') {
      insufficientEvidence = true;
      const ood = buildOutOfDomainFallback(resolvedLanguage);
      answer = ood.answer;
      followUpQuestions = ood.follow_up_questions;
    } else {
      const ragResult = await executeDomainRagPipelines(
        nlp.target_pipelines,
        query,
        nlp.entities,
      );
      pipelinesUsed = ragResult.pipelines_invoked;
      retrievedSources = ragResult.aggregated_chunks;
      retrievalLatencyMs = ragResult.retrieval_latency_ms;
      insufficientEvidence = ragResult.insufficient_evidence;

      // Deterministic Scheme Eligibility check when schemes pipeline is active & eligibility/scheme detected
      if (pipelinesUsed.includes('schemes')) {
        const inferred = inferSchemeAndProfileFromText(query, nlp.entities);
        const mergedProfile: Record<string, unknown> = {
          ...inferred.partialProfile,
          ...(explicitProfile ?? {}),
        };
        const shouldEvaluateEligibility =
          Boolean(inferred.schemeSlug) &&
          (nlp.intent === 'scheme_eligibility' ||
            Object.keys(mergedProfile).length > 0 ||
            /eligib|qualif|apply|అర్హత|అర్హుల/i.test(query));

        if (shouldEvaluateEligibility && inferred.schemeSlug) {
          const check = await checkSchemeEligibilityInDb({
            schemeSlug: inferred.schemeSlug,
            profile: mergedProfile,
            userId: req.dbUser?.id ?? null,
            persistAudit: Object.keys(mergedProfile).length > 0,
          });
          if (check) {
            const { assessment_id: _ignoredId, ...assessment } = check;
            eligibilityResult = assessment;
          }
        }
      }

      // 4. Server-side Gemini Grounded Answer Synthesis
      if (insufficientEvidence && !eligibilityResult) {
        const fallback = buildInsufficientEvidenceFallback(
          resolvedLanguage,
          ragResult.safety_notes,
        );
        answer = fallback.answer;
        followUpQuestions = fallback.follow_up_questions;
      } else {
        const synthesis = await synthesizeGroundedAnswer({
          query,
          language: resolvedLanguage,
          domain: nlp.domain,
          chunks: retrievedSources,
          eligibilityResult,
          safetyNotes: ragResult.safety_notes,
          veterinaryAlertRequired: ragResult.veterinary_alert_required,
          recentHistory,
        });
        answer = synthesis.answer;
        followUpQuestions = synthesis.follow_up_questions;
        llmLatencyMs = synthesis.llm_latency_ms;
        // If deterministic eligibility answered a scheme query directly, evidence is sufficient
        if (eligibilityResult) {
          insufficientEvidence = false;
        }
      }
    }

    const totalLatencyMs = Math.round(performance.now() - totalStart);

    // 5. Persist Assistant Message & Query Telemetry in Cloud SQL PostgreSQL
    const [savedAssistant] = await db
      .insert(messages)
      .values({
        conversationId,
        role: 'assistant',
        content: answer,
        language: resolvedLanguage,
        inputMode: 'text',
        detectedDomain: nlp.domain,
        nlpMetadata: nlp,
        sources: retrievedSources,
        eligibilityResult,
        insufficientEvidence,
        latencyMs: totalLatencyMs,
      })
      .returning({ id: messages.id });

    await db
      .update(conversations)
      .set({ updatedAt: new Date(), language: resolvedLanguage })
      .where(eq(conversations.id, conversationId));

    await db.insert(queryLogs).values({
      conversationId,
      detectedLanguage: resolvedLanguage,
      detectedIntent: nlp.intent,
      detectedDomain: nlp.domain,
      confidenceScore: nlp.domain_confidence,
      pipelinesInvoked: pipelinesUsed,
      retrievalLatencyMs,
      llmLatencyMs,
      totalLatencyMs,
      insufficientEvidence,
      status: 'success',
    });

    const payload: ChatResponsePayload = {
      conversation_id: conversationId,
      message_id: savedAssistant.id,
      answer,
      language: resolvedLanguage,
      nlp_analysis: nlp,
      pipelines_used: pipelinesUsed,
      retrieved_sources: retrievedSources,
      eligibility_result: eligibilityResult,
      insufficient_evidence: insufficientEvidence,
      follow_up_questions: followUpQuestions,
      latency_ms: totalLatencyMs,
    };

    res.json(payload);
  } catch (error) {
    const totalLatencyMs = Math.round(performance.now() - totalStart);
    console.error('Chat orchestration failed:', error);

    try {
      await db.insert(queryLogs).values({
        conversationId,
        detectedLanguage: resolvedLanguage,
        detectedIntent: nlp.intent,
        detectedDomain: nlp.domain,
        confidenceScore: nlp.domain_confidence,
        pipelinesInvoked: nlp.target_pipelines,
        retrievalLatencyMs,
        llmLatencyMs,
        totalLatencyMs,
        insufficientEvidence: true,
        status: 'error',
        errorCode: error instanceof Error ? error.name.slice(0, 60) : 'CHAT_ERROR',
      });
    } catch {
      // ignore secondary telemetry failure
    }

    const message =
      error instanceof Error && /api_key|permission_denied|quota|429/i.test(error.message)
        ? 'The Gemini advisory model is temporarily unavailable due to API key or quota limits. Please try again shortly.'
        : 'Unable to complete the advisory request right now. Please try again.';
    res.status(502).json({ error: message });
  }
});
