import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { CURATED_KNOWLEDGE_CORPUS } from '../src/server/rag/pipelines/corpusSeeder.ts';
import {
  buildAgricultureRetrievalQuery,
  detectAgronomySafetyNotes,
} from '../src/server/rag/pipelines/agricultureRag.ts';
import {
  buildSchemesRetrievalQuery,
  detectSchemeVerificationNotes,
} from '../src/server/rag/pipelines/schemesRag.ts';
import {
  buildLivestockRetrievalQuery,
  evaluateVeterinaryGuardrail,
} from '../src/server/rag/pipelines/livestockRag.ts';
import { executeDomainRagPipelines } from '../src/server/rag/pipelines/orchestrator.ts';

test('Curated knowledge corpus contains all 11 verified documents across 3 isolated domains', async () => {
  assert.equal(CURATED_KNOWLEDGE_CORPUS.length, 11);

  const counts = { agriculture: 0, schemes: 0, livestock: 0 };
  for (const entry of CURATED_KNOWLEDGE_CORPUS) {
    counts[entry.metadata.domain] += 1;
    assert.ok(entry.metadata.title.length >= 10, `Title too short: ${entry.fileName}`);
    assert.ok(entry.metadata.sourceOrganization.length >= 4);
    assert.match(entry.metadata.lastVerifiedDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(
      entry.metadata.sourceUrl?.startsWith('https://'),
      `Missing https sourceUrl for ${entry.fileName}`,
    );

    const absPath = path.resolve(process.cwd(), entry.relativePath);
    const stat = await fs.stat(absPath);
    assert.ok(stat.size > 400, `Corpus file appears too small: ${entry.relativePath}`);
  }

  assert.equal(counts.agriculture, 4);
  assert.equal(counts.schemes, 4);
  assert.equal(counts.livestock, 3);
});

test('Agriculture RAG query enrichment appends unique extracted agronomic entities', () => {
  const enriched = buildAgricultureRetrievalQuery('Best fertilizer schedule for Kharif paddy?', {
    crop: ['Paddy', 'Paddy'],
    season: ['Kharif'],
    district: ['Guntur'],
    fertilizer: ['NPK'],
  });
  assert.ok(enriched.includes('Paddy'));
  assert.ok(enriched.includes('Kharif'));
  assert.ok(enriched.includes('Guntur'));
  assert.equal(enriched.match(/Paddy/g)?.length, 1);
});

test('Agriculture RAG triggers KVK pesticide safety note on pest/spray queries only', () => {
  const pestNotes = detectAgronomySafetyNotes('How to spray pesticide for Brown Planthopper?', {
    pest: ['Brown Planthopper (BPH)'],
  });
  assert.equal(pestNotes.length, 1);
  assert.ok(pestNotes[0].includes('Krishi Vigyan Kendra'));

  const teluguPestNotes = detectAgronomySafetyNotes('వరి పంటకు పురుగు మందు ఎంత వాడాలి?', {});
  assert.equal(teluguPestNotes.length, 1);

  const soilNotes = detectAgronomySafetyNotes('What is the recommended seed rate for paddy?', {
    crop: ['Paddy'],
  });
  assert.equal(soilNotes.length, 0);
});

test('Schemes RAG query enrichment and AP state scheme verification notice', () => {
  const enriched = buildSchemesRetrievalQuery('Am I eligible for PM-KISAN in Andhra Pradesh?', {
    scheme_name: ['PM-KISAN'],
    location: ['Andhra Pradesh'],
  });
  assert.ok(enriched.includes('PM-KISAN'));
  assert.ok(enriched.includes('Andhra Pradesh'));

  const apNotes = detectSchemeVerificationNotes('Tell me about Annadata Sukhibhava scheme in AP', {
    scheme_name: ['Annadata Sukhibhava'],
  });
  assert.equal(apNotes.length, 1);
  assert.ok(apNotes[0].includes('Rythu Seva Kendra'));

  const teluguApNotes = detectSchemeVerificationNotes('అన్నదాత సుఖీభవ పథకం వివరాలు చెప్పండి', {});
  assert.equal(teluguApNotes.length, 1);

  const centralNotes = detectSchemeVerificationNotes('What is the PMFBY Kharif premium cap?', {
    scheme_name: ['PMFBY'],
  });
  assert.equal(centralNotes.length, 0);
});

test('Livestock RAG enforces veterinary safety guardrail on clinical symptoms and Telugu keywords', () => {
  const mastitisCheck = evaluateVeterinaryGuardrail(
    'My buffalo has swollen udder and clots in milk since morning',
    { animal_type: ['Buffalo'], symptoms: ['Swollen udder', 'Clots or blood in milk'] },
  );
  assert.equal(mastitisCheck.alertRequired, true);
  assert.equal(mastitisCheck.safetyNotes.length, 1);
  assert.ok(mastitisCheck.safetyNotes[0].includes('VETERINARY SAFETY GUARDRAIL'));

  const teluguCheck = evaluateVeterinaryGuardrail('నా గేదెకు పొదుగు వాపు వచ్చింది', {});
  assert.equal(teluguCheck.alertRequired, true);

  const fmdEntityCheck = evaluateVeterinaryGuardrail('What should I do for my cow?', {
    disease: ['Foot and Mouth Disease (FMD)'],
  });
  assert.equal(fmdEntityCheck.alertRequired, true);

  const nutritionCheck = evaluateVeterinaryGuardrail(
    'What is the balanced green fodder and mineral mixture ration for a milking cow?',
    { animal_type: ['Dairy Cow'] },
  );
  assert.equal(nutritionCheck.alertRequired, false);
  assert.equal(nutritionCheck.safetyNotes.length, 0);
});

test('Livestock RAG query enrichment appends animal, disease, and season hints', () => {
  const enriched = buildLivestockRetrievalQuery('Summer care for dairy buffalo', {
    animal_type: ['Buffalo'],
    season: ['Summer'],
  });
  assert.ok(enriched.includes('Buffalo'));
  assert.ok(enriched.includes('Summer'));
});

test('Multi-domain RAG orchestrator returns insufficient_evidence when no pipelines are targeted', async () => {
  const res = await executeDomainRagPipelines([], 'Random non-agricultural query');
  assert.deepEqual(res.pipelines_invoked, []);
  assert.equal(res.aggregated_chunks.length, 0);
  assert.equal(res.insufficient_evidence, true);
  assert.equal(res.veterinary_alert_required, false);
});
