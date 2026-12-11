import { analyzeQuery } from '../src/server/nlp/queryRouter.ts';
import type { AdvisoryDomain } from '../src/types/api.ts';
import { NLP_EVAL_DATASET, type NlpEvalSample } from './nlp_eval_dataset.ts';

const DOMAIN_CLASSES: AdvisoryDomain[] = [
  'agriculture',
  'schemes',
  'livestock',
  'mixed',
  'out_of_domain',
];

export interface ClassMetrics {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface NlpEvaluationReport {
  total_samples: number;
  language_accuracy: number;
  domain_accuracy: number;
  domain_macro_f1: number;
  pipeline_routing_exact_match: number;
  intent_accuracy: number;
  entity_micro_precision: number;
  entity_micro_recall: number;
  entity_micro_f1: number;
  avg_latency_ms: number;
  per_domain_metrics: Record<AdvisoryDomain, ClassMetrics>;
  confusion_matrix: Record<AdvisoryDomain, Record<AdvisoryDomain, number>>;
  misclassified_samples: {
    id: string;
    query: string;
    expected_domain: AdvisoryDomain;
    predicted_domain: AdvisoryDomain;
    expected_intent: string;
    predicted_intent: string;
  }[];
}

export function evaluateNlpPipeline(dataset: NlpEvalSample[] = NLP_EVAL_DATASET): NlpEvaluationReport {
  const confusion: Record<AdvisoryDomain, Record<AdvisoryDomain, number>> = {
    agriculture: { agriculture: 0, schemes: 0, livestock: 0, mixed: 0, out_of_domain: 0 },
    schemes: { agriculture: 0, schemes: 0, livestock: 0, mixed: 0, out_of_domain: 0 },
    livestock: { agriculture: 0, schemes: 0, livestock: 0, mixed: 0, out_of_domain: 0 },
    mixed: { agriculture: 0, schemes: 0, livestock: 0, mixed: 0, out_of_domain: 0 },
    out_of_domain: { agriculture: 0, schemes: 0, livestock: 0, mixed: 0, out_of_domain: 0 },
  };

  let langCorrect = 0;
  let domainCorrect = 0;
  let pipelineExact = 0;
  let intentCorrect = 0;

  let entityTP = 0;
  let entityFP = 0;
  let entityFN = 0;

  const misclassified: NlpEvaluationReport['misclassified_samples'] = [];
  const startedAll = performance.now();

  for (const sample of dataset) {
    const out = analyzeQuery(sample.query);

    if (out.detected_language === sample.expected_language) langCorrect += 1;
    if (out.domain === sample.expected_domain) domainCorrect += 1;
    if (out.intent === sample.expected_intent) intentCorrect += 1;

    confusion[sample.expected_domain][out.domain] += 1;

    const samePipelines =
      out.target_pipelines.length === sample.expected_pipelines.length &&
      out.target_pipelines.every((p, idx) => p === sample.expected_pipelines[idx]);
    if (samePipelines) pipelineExact += 1;

    if (out.domain !== sample.expected_domain || out.intent !== sample.expected_intent) {
      misclassified.push({
        id: sample.id,
        query: sample.query,
        expected_domain: sample.expected_domain,
        predicted_domain: out.domain,
        expected_intent: sample.expected_intent,
        predicted_intent: out.intent,
      });
    }

    if (sample.expected_entities) {
      const expectedSet = new Set<string>();
      for (const [slot, vals] of Object.entries(sample.expected_entities)) {
        for (const v of vals ?? []) {
          expectedSet.add(`${slot}:${v.toLowerCase()}`);
        }
      }

      const predictedSet = new Set<string>();
      for (const [slot, vals] of Object.entries(out.entities)) {
        if (!sample.expected_entities[slot]) continue;
        for (const v of (vals as string[]) ?? []) {
          predictedSet.add(`${slot}:${v.toLowerCase()}`);
        }
      }

      for (const item of predictedSet) {
        if (expectedSet.has(item)) entityTP += 1;
        else entityFP += 1;
      }
      for (const item of expectedSet) {
        if (!predictedSet.has(item)) entityFN += 1;
      }
    }
  }

  const totalMs = performance.now() - startedAll;

  const perDomain = {} as Record<AdvisoryDomain, ClassMetrics>;
  let macroF1Sum = 0;

  for (const cls of DOMAIN_CLASSES) {
    const tp = confusion[cls][cls];
    const support = DOMAIN_CLASSES.reduce((s, pred) => s + confusion[cls][pred], 0);
    const predictedCount = DOMAIN_CLASSES.reduce((s, actual) => s + confusion[actual][cls], 0);
    const precision = predictedCount > 0 ? tp / predictedCount : 0;
    const recall = support > 0 ? tp / support : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    perDomain[cls] = {
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
      support,
    };
    macroF1Sum += f1;
  }

  const entPrec = entityTP + entityFP > 0 ? entityTP / (entityTP + entityFP) : 0;
  const entRec = entityTP + entityFN > 0 ? entityTP / (entityTP + entityFN) : 0;
  const entF1 = entPrec + entRec > 0 ? (2 * entPrec * entRec) / (entPrec + entRec) : 0;

  return {
    total_samples: dataset.length,
    language_accuracy: Number((langCorrect / dataset.length).toFixed(4)),
    domain_accuracy: Number((domainCorrect / dataset.length).toFixed(4)),
    domain_macro_f1: Number((macroF1Sum / DOMAIN_CLASSES.length).toFixed(4)),
    pipeline_routing_exact_match: Number((pipelineExact / dataset.length).toFixed(4)),
    intent_accuracy: Number((intentCorrect / dataset.length).toFixed(4)),
    entity_micro_precision: Number(entPrec.toFixed(4)),
    entity_micro_recall: Number(entRec.toFixed(4)),
    entity_micro_f1: Number(entF1.toFixed(4)),
    avg_latency_ms: Number((totalMs / dataset.length).toFixed(3)),
    per_domain_metrics: perDomain,
    confusion_matrix: confusion,
    misclassified_samples: misclassified,
  };
}

// Run standalone when invoked directly via `npx tsx evaluation/run_nlp_eval.ts`
const isDirectRun = process.argv[1]?.endsWith('run_nlp_eval.ts');
if (isDirectRun) {
  const report = evaluateNlpPipeline();
  console.log(JSON.stringify(report, null, 2));
}
