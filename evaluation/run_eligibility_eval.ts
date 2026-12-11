import fs from 'node:fs/promises';
import path from 'node:path';
import { INITIAL_VERIFIED_SCHEMES } from '../src/db/seedSchemes.ts';
import {
  evaluateSchemeEligibility,
  type SchemeRuleContext,
} from '../src/server/eligibility/eligibilityEngine.ts';
import { computeLatencyPercentiles } from './metrics.ts';
import { ELIGIBILITY_EVAL_DATASET } from './eligibility_eval_dataset.ts';

export function runEligibilityEvaluationSync() {
  const ctxMap = new Map<string, SchemeRuleContext>();
  INITIAL_VERIFIED_SCHEMES.forEach((s, idx) => {
    ctxMap.set(s.slug, {
      schemeId: idx + 1,
      schemeSlug: s.slug,
      schemeName: s.name,
      officialUrl: s.officialUrl,
      ruleVersion: s.ruleVersion,
      lastVerifiedDate: s.lastVerifiedDate,
      verificationStatus: s.verificationStatus,
      requiredFields: s.requiredFields,
      inclusionRules: s.inclusionRules,
      exclusionRules: s.exclusionRules,
    });
  });

  let correct = 0;
  let piiStrippedAll = true;
  const latencies: number[] = [];
  const outcomeCounts: Record<string, { total: number; correct: number }> = {
    Eligible: { total: 0, correct: 0 },
    'Not eligible': { total: 0, correct: 0 },
    'Needs more information': { total: 0, correct: 0 },
  };

  const cases = ELIGIBILITY_EVAL_DATASET.map((item) => {
    const ctx = ctxMap.get(item.schemeSlug);
    if (!ctx) throw new Error(`Missing scheme context: ${item.schemeSlug}`);

    const start = performance.now();
    const out = evaluateSchemeEligibility(ctx, item.profile);
    const elapsed = performance.now() - start;
    latencies.push(elapsed);

    const matched = out.assessment.outcome === item.expectedOutcome;
    if (matched) correct += 1;

    outcomeCounts[item.expectedOutcome].total += 1;
    if (matched) outcomeCounts[item.expectedOutcome].correct += 1;

    if ('aadhaar_number' in out.sanitizedProfile || 'phone' in out.sanitizedProfile) {
      piiStrippedAll = false;
    }

    return {
      id: item.id,
      scheme_slug: item.schemeSlug,
      expected: item.expectedOutcome,
      predicted: out.assessment.outcome,
      correct: matched,
    };
  });

  return {
    evaluated_at: new Date().toISOString(),
    dataset_size: ELIGIBILITY_EVAL_DATASET.length,
    exact_match_accuracy: Number((correct / ELIGIBILITY_EVAL_DATASET.length).toFixed(4)),
    correct_count: correct,
    pii_sanitization_passed: piiStrippedAll,
    per_outcome: outcomeCounts,
    latency: computeLatencyPercentiles(latencies),
    cases,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const summary = runEligibilityEvaluationSync();
  const outDir = path.resolve(process.cwd(), 'evaluation/results');
  fs.mkdir(outDir, { recursive: true })
    .then(() =>
      fs.writeFile(
        path.join(outDir, 'eligibility_eval_results.json'),
        JSON.stringify(summary, null, 2),
        'utf-8',
      ),
    )
    .then(() => {
      console.log(JSON.stringify({ ...summary, cases: `[${summary.cases.length} cases saved]` }, null, 2));
    })
    .catch((err) => {
      console.error('Eligibility evaluation failed:', err);
      process.exit(1);
    });
}
