import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGroundedPrompt,
  buildInsufficientEvidenceFallback,
  buildOutOfDomainFallback,
  GROUNDED_SYNTHESIS_MODEL,
  parseGroundedSynthesisJson,
} from '../src/server/llm/groundedSynthesizer.ts';
import { chatRequestSchema } from '../src/server/routes/chatRouter.ts';

test('Grounded prompt enforces strict citations, prompt-injection defense, Telugu fidelity, and guardrails', () => {
  assert.equal(GROUNDED_SYNTHESIS_MODEL, 'gemini-4-hydrogen');

  const { systemInstruction, userPrompt } = buildGroundedPrompt({
    query: 'వరి పంటలో దోమపోటు నివారణ ఎలా చేయాలి?',
    language: 'te',
    domain: 'agriculture',
    chunks: [
      {
        chunk_id: 'c1',
        document_id: '1',
        title: 'ANGRAU Paddy Cultivation Guide',
        organization: 'ANGRAU / ICAR',
        domain: 'agriculture',
        content: 'Drain water and form alleyways for Brown Planthopper (BPH) management.',
        source_url: 'https://angrau.ac.in',
        last_verified_date: '2026-01-15',
        dense_score: 0.78,
        bm25_score: 6.4,
        fusion_score: 0.032,
        rerank_score: 0.85,
      },
    ],
    eligibilityResult: null,
    safetyNotes: ['Verify ETL with local KVK before spraying pesticides.'],
    veterinaryAlertRequired: false,
  });

  assert.ok(systemInstruction.includes('Telugu'));
  assert.ok(systemInstruction.includes('PROMPT-INJECTION DEFENSE'));
  assert.ok(systemInstruction.includes('[S1]'));
  assert.ok(userPrompt.includes('[S1] Title: ANGRAU Paddy Cultivation Guide'));
  assert.ok(userPrompt.includes('Verify ETL with local KVK'));
  assert.ok(userPrompt.includes('<USER_QUERY>'));
});

test('Grounded prompt injects deterministic eligibility block verbatim when present', () => {
  const { userPrompt } = buildGroundedPrompt({
    query: 'Am I eligible for PM-KISAN?',
    language: 'en',
    domain: 'schemes',
    chunks: [],
    eligibilityResult: {
      scheme_id: 1,
      scheme_slug: 'pm-kisan',
      scheme_name: 'PM-KISAN',
      outcome: 'Needs more information',
      explanation: '2 required fields are missing.',
      matched_criteria: ['Holds cultivable land'],
      failed_criteria: [],
      missing_fields: ['Institutional landholder check'],
      rule_version: '2026.1',
      last_verified_date: '2026-01-15',
      official_source_url: 'https://pmkisan.gov.in',
      requires_verification: false,
    },
    safetyNotes: [],
    veterinaryAlertRequired: false,
  });

  assert.ok(userPrompt.includes('<DETERMINISTIC_ELIGIBILITY_RESULT>'));
  assert.ok(userPrompt.includes('"outcome": "Needs more information"'));
});

test('Out-of-domain and insufficient-evidence fallbacks support English and Telugu honestly', () => {
  const oodEn = buildOutOfDomainFallback('en');
  assert.ok(oodEn.answer.includes('AgriGuide'));
  assert.equal(oodEn.follow_up_questions.length, 3);

  const oodTe = buildOutOfDomainFallback('te');
  assert.match(oodTe.answer, /[\u0C00-\u0C7F]/);
  assert.equal(oodTe.follow_up_questions.length, 3);

  const insuf = buildInsufficientEvidenceFallback('en', ['VETERINARY SAFETY GUARDRAIL']);
  assert.ok(insuf.answer.includes('Krishi Vigyan Kendra'));
  assert.ok(insuf.answer.includes('VETERINARY SAFETY GUARDRAIL'));
});

test('parseGroundedSynthesisJson parses JSON, code-fenced JSON, and falls back gracefully on plain text', () => {
  const jsonOut = parseGroundedSynthesisJson(
    '```json\n{"answer":"Apply basal dose [S1].","follow_up_questions":["What about top dressing?","Any BPH control tips?"]}\n```',
  );
  assert.equal(jsonOut.answer, 'Apply basal dose [S1].');
  assert.equal(jsonOut.follow_up_questions.length, 2);

  const plainOut = parseGroundedSynthesisJson('Apply basal NPK per soil test [S1].');
  assert.equal(plainOut.answer, 'Apply basal NPK per soil test [S1].');
  assert.deepEqual(plainOut.follow_up_questions, []);
});

test('chatRequestSchema validates query length, language enum, and optional fields strictly', () => {
  assert.equal(chatRequestSchema.safeParse({ query: '' }).success, false);
  assert.equal(chatRequestSchema.safeParse({ query: 'a'.repeat(2005) }).success, false);
  const ok = chatRequestSchema.safeParse({
    query: 'Best fertilizer for Kharif paddy?',
    language: 'auto',
    input_mode: 'text',
  });
  assert.equal(ok.success, true);
});
