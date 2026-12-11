import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createPool } from '../src/db/index.ts';
import { analyzeQuery } from '../src/server/nlp/queryRouter.ts';
import { runAgricultureRag } from '../src/server/rag/pipelines/agricultureRag.ts';
import { runSchemesRag } from '../src/server/rag/pipelines/schemesRag.ts';
import { runLivestockRag } from '../src/server/rag/pipelines/livestockRag.ts';
import { executeDomainRagPipelines } from '../src/server/rag/pipelines/orchestrator.ts';
import {
  computeLatencyPercentiles,
  computeNdcgAtK,
  computePrecisionAtK,
  computeRecallAtK,
  computeReciprocalRank,
} from './metrics.ts';
import { RAG_EVAL_DATASET, RAG_OOD_DATASET } from './rag_eval_dataset.ts';

export async function runRagEvaluation() {
  const k = 3;
  const perCase: Record<string, unknown>[] = [];
  const precisions: number[] = [];
  const recalls: number[] = [];
  const rrs: number[] = [];
  const ndcgs: number[] = [];
  const latencies: number[] = [];
  let domainIsolationPasses = 0;

  for (const item of RAG_EVAL_DATASET) {
    const nlp = analyzeQuery(item.query, item.language);
    const result =
      item.domain === 'agriculture'
        ? await runAgricultureRag(item.query, nlp.entities, { topK: k })
        : item.domain === 'schemes'
          ? await runSchemesRag(item.query, nlp.entities, { topK: k })
          : await runLivestockRag(item.query, nlp.entities, { topK: k });

    const isolated = result.retrieved_chunks.every((chunk) => chunk.domain === item.domain);
    if (isolated) domainIsolationPasses += 1;

    // Deduplicate by document_id to evaluate document-level IR quality cleanly
    const uniqueDocTitles: string[] = [];
    const seenDocs = new Set<string>();
    for (const chunk of result.retrieved_chunks) {
      if (!seenDocs.has(chunk.document_id)) {
        seenDocs.add(chunk.document_id);
        uniqueDocTitles.push(chunk.title);
      }
    }

    const relevantTitles = new Set<string>();
    for (const title of uniqueDocTitles) {
      if (item.expectedTitleContains.some((needle) => title.toLowerCase().includes(needle.toLowerCase()))) {
        relevantTitles.add(title);
      }
    }

    // Ensure recall denominator accounts for expected relevant target(s) even if missed
    const effectiveRelevant =
      relevantTitles.size > 0 ? relevantTitles : new Set(item.expectedTitleContains);

    const pAtK = computePrecisionAtK(uniqueDocTitles, relevantTitles, Math.min(k, Math.max(1, uniqueDocTitles.length)));
    const rAtK = computeRecallAtK(uniqueDocTitles, effectiveRelevant, k);
    const rr = computeReciprocalRank(uniqueDocTitles, relevantTitles);
    const ndcg = computeNdcgAtK(uniqueDocTitles, effectiveRelevant, k);

    precisions.push(pAtK);
    recalls.push(rAtK);
    rrs.push(rr);
    ndcgs.push(ndcg);
    latencies.push(result.latency_ms);

    perCase.push({
      id: item.id,
      domain: item.domain,
      language: item.language,
      top_title: uniqueDocTitles[0] ?? null,
      hit_at_1: rr === 1,
      precision_at_k: pAtK,
      recall_at_k: rAtK,
      rr,
      ndcg_at_k: ndcg,
      domain_isolated: isolated,
      insufficient_evidence: result.insufficient_evidence,
      latency_ms: result.latency_ms,
    });
  }

  // Evaluate OOD negative rejection across all 3 pipelines
  let oodRejected = 0;
  for (const ood of RAG_OOD_DATASET) {
    const oodRes = await executeDomainRagPipelines(
      ['agriculture', 'schemes', 'livestock'],
      ood.query,
    );
    if (oodRes.insufficient_evidence) oodRejected += 1;
  }

  const avg = (arr: number[]) =>
    arr.length > 0 ? Number((arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(4)) : 0;

  const summary = {
    evaluated_at: new Date().toISOString(),
    dataset_size: RAG_EVAL_DATASET.length,
    ood_negative_cases: RAG_OOD_DATASET.length,
    k,
    hit_at_1_rate: avg(rrs.map((v) => (v === 1 ? 1 : 0))),
    mrr: avg(rrs),
    recall_at_3: avg(recalls),
    ndcg_at_3: avg(ndcgs),
    precision_at_k: avg(precisions),
    domain_isolation_rate: Number((domainIsolationPasses / RAG_EVAL_DATASET.length).toFixed(4)),
    ood_rejection_rate: Number((oodRejected / RAG_OOD_DATASET.length).toFixed(4)),
    latency: computeLatencyPercentiles(latencies),
    cases: perCase,
  };

  const outDir = path.resolve(process.cwd(), 'evaluation/results');
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(
    path.join(outDir, 'rag_eval_results.json'),
    JSON.stringify(summary, null, 2),
    'utf-8',
  );

  return summary;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runRagEvaluation()
    .then(async (summary) => {
      console.log(JSON.stringify({ ...summary, cases: `[${summary.cases.length} cases saved]` }, null, 2));
      await createPool().end();
    })
    .catch(async (err) => {
      console.error('RAG evaluation failed:', err);
      await createPool().end().catch(() => {});
      process.exit(1);
    });
}
