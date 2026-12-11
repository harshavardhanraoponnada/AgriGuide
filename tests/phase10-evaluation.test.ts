import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeLatencyPercentiles,
  computeNdcgAtK,
  computePrecisionAtK,
  computeRecallAtK,
  computeReciprocalRank,
} from '../evaluation/metrics.ts';
import { evaluateNlpPipeline } from '../evaluation/run_nlp_eval.ts';
import { runEligibilityEvaluationSync } from '../evaluation/run_eligibility_eval.ts';

test('IR metrics math: Precision@k, Recall@k, MRR, and nDCG@k are exact', () => {
  const retrieved = ['docA', 'docB', 'docC', 'docD'];
  const relevant = new Set(['docB', 'docD']);

  // Top 3 contains docB only -> P@3 = 1/3, R@3 = 1/2
  assert.equal(computePrecisionAtK(retrieved, relevant, 3), 0.3333);
  assert.equal(computeRecallAtK(retrieved, relevant, 3), 0.5);
  // First relevant hit is at rank 2 -> RR = 0.5
  assert.equal(computeReciprocalRank(retrieved, relevant), 0.5);
  // DCG@3 = 1 / log2(3) = 0.63093; IDCG@3 (2 relevant) = 1/log2(2) + 1/log2(3) = 1.63093; nDCG = 0.3869
  assert.equal(computeNdcgAtK(retrieved, relevant, 3), 0.3869);

  // Perfect ranking at rank 1
  assert.equal(computeReciprocalRank(['docB', 'docD'], relevant), 1);
  assert.equal(computeNdcgAtK(['docB', 'docD'], relevant, 2), 1);

  // Empty / no hits
  assert.equal(computePrecisionAtK([], relevant, 3), 0);
  assert.equal(computeRecallAtK(retrieved, new Set(), 3), 0);
  assert.equal(computeReciprocalRank(['docA', 'docC'], relevant), 0);
});

test('Latency percentile calculation returns accurate mean, p50, p95, and max', () => {
  const stats = computeLatencyPercentiles([100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
  assert.equal(stats.count, 10);
  assert.equal(stats.mean_ms, 550);
  assert.equal(stats.p50_ms, 500);
  assert.equal(stats.p95_ms, 900);
  assert.equal(stats.max_ms, 1000);

  const empty = computeLatencyPercentiles([]);
  assert.equal(empty.count, 0);
  assert.equal(empty.mean_ms, 0);
});

test('Deterministic Eligibility evaluation achieves 24/24 exact match and strips PII', () => {
  const report = runEligibilityEvaluationSync();
  assert.equal(report.dataset_size, 24);
  assert.equal(report.correct_count, 24);
  assert.equal(report.exact_match_accuracy, 1);
  assert.equal(report.pii_sanitization_passed, true);
  assert.equal(report.cases.length, 24);
});

test('Independent NLP benchmark achieves expected multilingual accuracy thresholds', () => {
  const report = evaluateNlpPipeline();
  assert.equal(report.total_samples, 40);
  assert.equal(report.language_accuracy, 1);
  assert.equal(report.domain_accuracy, 1);
  assert.equal(report.pipeline_routing_exact_match, 1);
  assert.ok(report.intent_accuracy >= 0.95);
  assert.ok(report.entity_micro_f1 >= 0.95);
});

test('Generated live evaluation artifacts contain non-fabricated measured results', () => {
  const resultsDir = path.resolve(process.cwd(), 'evaluation/results');
  const summaryPath = path.join(resultsDir, 'summary_report.json');
  const ragPath = path.join(resultsDir, 'rag_eval_results.json');

  assert.ok(fs.existsSync(summaryPath), 'summary_report.json must exist');
  assert.ok(fs.existsSync(ragPath), 'rag_eval_results.json must exist');

  const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf-8'));
  const ragDetails = JSON.parse(fs.readFileSync(ragPath, 'utf-8'));

  assert.equal(summary.nlp.dataset_size, 40);
  assert.equal(summary.eligibility.dataset_size, 24);
  assert.equal(summary.eligibility.exact_match_accuracy, 1);
  assert.equal(summary.rag.dataset_size, 18);
  assert.equal(summary.rag.ood_negative_cases, 3);
  assert.equal(summary.rag.domain_isolation_rate, 1);
  assert.equal(summary.rag.ood_rejection_rate, 1);
  assert.ok(summary.rag.hit_at_1_rate >= 0.9);
  assert.ok(summary.rag.mrr >= 0.9);
  assert.equal(summary.voice.ffmpeg_mp3_transcoding_verified, true);
  assert.equal(typeof summary.voice.live_vachana_verified, 'boolean');
  if (summary.voice.live_vachana_verified) {
    assert.equal(summary.voice.en_roundtrip_verified, true);
    assert.equal(summary.voice.te_roundtrip_verified, true);
  }

  // Confirm every in-domain RAG query returned sufficient grounded evidence
  assert.equal(ragDetails.cases.length, 18);
  for (const item of ragDetails.cases) {
    assert.equal(item.insufficient_evidence, false, `${item.id} should have sufficient evidence`);
    assert.equal(item.domain_isolated, true, `${item.id} must remain strictly domain-isolated`);
  }
});
