import { useState, type FormEvent } from 'react';
import evalSummary from '../../evaluation/results/summary_report.json';
import { analyzeQueryNlp, ApiError } from '../services/apiClient';
import type { NlpAnalysisResult } from '../types/api';

const OBJECTIVES = [
  'Deliver accurate, source-grounded agricultural, government scheme, and livestock guidance in English and Telugu.',
  'Decouple NLP query understanding (language detection, intent, domain routing, entity extraction) from LLM generation.',
  'Operate three logically independent domain RAG pipelines using hybrid dense vector + BM25 retrieval with Reciprocal Rank Fusion.',
  'Evaluate government scheme eligibility deterministically through versioned structured rules rather than unverified LLM guesses.',
  'Provide accessible voice interaction powered by Vachana AI STT and validated MP3 TTS playback.',
];

const TECH_STACK = [
  { layer: 'Frontend', items: 'React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router, Lucide Icons' },
  { layer: 'Backend API', items: 'Python FastAPI + Pydantic v2 (Cloud Run deployable) & Express TypeScript runtime' },
  { layer: 'Database & Vectors', items: 'PostgreSQL (Cloud SQL / SQLAlchemy + Alembic / Drizzle) & Qdrant + BM25' },
  { layer: 'NLP & Generation', items: 'Modular Multilingual NLP Pipeline, Multilingual Embeddings, Gemini API (Server-Side)' },
  { layer: 'Speech Services', items: 'Vachana AI STT (prisma-v3.0), Vachana AI TTS (timbre-v2.5), FFmpeg MP3 validation' },
];

const TEAM_PLACEHOLDERS = [
  { role: 'Team Member 01 (Editable Placeholder)', details: '[Insert Full Name] · [Insert Roll Number] · [Role / Module Ownership]' },
  { role: 'Team Member 02 (Editable Placeholder)', details: '[Insert Full Name] · [Insert Roll Number] · [Role / Module Ownership]' },
  { role: 'Team Member 03 (Editable Placeholder)', details: '[Insert Full Name] · [Insert Roll Number] · [Role / Module Ownership]' },
  { role: 'Team Member 04 (Editable Placeholder)', details: '[Insert Full Name] · [Insert Roll Number] · [Role / Module Ownership]' },
  { role: 'Project Guide (Editable Placeholder)', details: '[Insert Faculty Guide Name & Designation] · [Department / Institution]' },
];

const NLP_DEMO_SAMPLES = [
  'I grow paddy and own two dairy cows. Which government schemes can support me?',
  'వరి పంటకు ఏ ఎరువులు వేయాలి మరియు పిఎం-కిసాన్ అర్హత ఏమిటి?',
  'My Murrah buffalo has swollen udder, fever, and clots in milk.',
  'Who won the cricket match yesterday?',
];

export function AboutPage() {
  const [nlpQuery, setNlpQuery] = useState<string>(NLP_DEMO_SAMPLES[0]);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [nlpResult, setNlpResult] = useState<NlpAnalysisResult | null>(null);
  const [nlpError, setNlpError] = useState<string | null>(null);

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    if (!nlpQuery.trim()) return;
    setAnalyzing(true);
    setNlpError(null);
    try {
      const res = await analyzeQueryNlp(nlpQuery.trim(), 'auto');
      setNlpResult(res);
    } catch (err) {
      setNlpError(err instanceof ApiError ? err.message : 'Unable to reach NLP analysis endpoint.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 lg:py-14 space-y-12">
      {/* Header */}
      <header className="pb-8 border-b border-slate-200/80">
        <p className="text-sm font-medium text-agri-700">
          Final-Year B.Tech CSE (AI & ML) · Team The Final Commit
        </p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
          AgriGuide: An AI-Powered Agricultural Advisory System
        </h1>
        <p className="mt-4 text-base text-slate-600 leading-relaxed">
          AgriGuide is a multilingual, voice-enabled agricultural decision-support platform built to
          bridge the gap between verified Indian agricultural publications and rural farmers. By
          combining an independent NLP router, three specialized RAG pipelines, a deterministic
          scheme eligibility engine, grounded Gemini synthesis, and Vachana AI speech processing,
          the system prioritizes evidence attribution, safety, and measurable AI/ML evaluation.
        </p>
      </header>

      {/* Objectives */}
      <section>
        <h2 className="text-xl font-bold text-slate-900">Project Objectives</h2>
        <ol className="mt-4 space-y-3 text-sm text-slate-700">
          {OBJECTIVES.map((obj, idx) => (
            <li key={obj} className="flex gap-3">
              <span className="font-mono text-xs font-semibold text-agri-700 tabular-nums pt-0.5">
                0{idx + 1}.
              </span>
              <span className="leading-relaxed">{obj}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Architecture Flow */}
      <section>
        <h2 className="text-xl font-bold text-slate-900">System Architecture & Methodology</h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Every query flows through modular, independently testable services rather than an
          unstructured single-prompt wrapper:
        </p>
        <div className="mt-5 bg-white border border-slate-200 rounded-xl p-6 overflow-x-auto">
          <pre className="font-mono text-xs text-slate-700 leading-relaxed whitespace-pre">
{`Farmer (Text / Voice in English or Telugu)
  └──► React Frontend (MediaRecorder + MP3 Player + Eligibility UI)
        └──► REST API Backend (FastAPI / Express)
              ├──► Vachana AI STT (prisma-v3.0) [when voice input is used]
              ├──► Independent NLP Pipeline
              │      Language Detection → Preprocessing → Intent → Domain → Entity Extraction → Router
              ├──► Isolated Domain RAG Pipelines (Single or Mixed-Domain Activation)
              │      ├── Agriculture RAG       (Dense Vector + BM25 → RRF → Rerank)
              │      ├── Government Schemes RAG (Dense Vector + BM25 → RRF + Rule-Based Eligibility Engine)
              │      └── Livestock RAG         (Dense Vector + BM25 → RRF + Veterinary Safety Guardrails)
              ├──► Evidence Validation & Grounded Gemini Synthesis (Strict Source Citations)
              └──► Vachana AI TTS (timbre-v2.5) + FFmpeg Validated MP3 Audio Stream`}
          </pre>
        </div>
      </section>

      {/* Live Independent NLP Pipeline Inspector */}
      <section aria-label="Live NLP Pipeline Inspector">
        <h2 className="text-xl font-bold text-slate-900">Independent NLP Pipeline Inspector</h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Test the standalone 6-module NLP router directly via <code>POST /api/nlp/analyze</code> in
          English or Telugu. This pipeline runs independently without calling Gemini.
        </p>

        <div className="mt-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap gap-2">
            {NLP_DEMO_SAMPLES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setNlpQuery(sample)}
                className="text-left px-3 py-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:border-agri-700 hover:text-agri-800 transition-colors"
              >
                {sample.length > 52 ? `${sample.slice(0, 52)}...` : sample}
              </button>
            ))}
          </div>

          <form onSubmit={handleAnalyze} className="flex flex-col sm:flex-row gap-3">
            <label htmlFor="nlp-inspector-input" className="sr-only">
              Query for independent NLP analysis
            </label>
            <input
              id="nlp-inspector-input"
              type="text"
              value={nlpQuery}
              onChange={(e) => setNlpQuery(e.target.value)}
              placeholder="Enter an English or Telugu agricultural query..."
              className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-agri-700 focus:ring-2 focus:ring-agri-700/15"
            />
            <button
              type="submit"
              disabled={analyzing || !nlpQuery.trim()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-agri-700 rounded-lg hover:bg-agri-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {analyzing ? 'Analyzing...' : 'Analyze Query'}
            </button>
          </form>

          {nlpError && (
            <p role="alert" className="text-xs text-red-700">
              {nlpError}
            </p>
          )}

          {nlpResult && (
            <div className="pt-4 border-t border-slate-200 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <p className="text-xs text-slate-500">Detected Language</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                    {nlpResult.detected_language === 'te' ? 'Telugu (te)' : 'English (en)'}{' '}
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {(nlpResult.language_confidence * 100).toFixed(0)}%
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Domain</p>
                  <p className="mt-0.5 text-sm font-semibold text-agri-800 capitalize">
                    {nlpResult.domain.replace('_', ' ')}{' '}
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {(nlpResult.domain_confidence * 100).toFixed(0)}%
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Intent</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                    {nlpResult.intent}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Target RAG Pipelines</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 capitalize">
                    {nlpResult.target_pipelines.length > 0
                      ? nlpResult.target_pipelines.join(', ')
                      : 'None (Out of domain)'}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-500 mb-1.5">Extracted Entities</p>
                {Object.keys(nlpResult.entities).length === 0 ? (
                  <p className="text-xs text-slate-500">No domain entities detected.</p>
                ) : (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {Object.entries(nlpResult.entities).map(([slot, values]) => (
                      <div
                        key={slot}
                        className="flex items-baseline justify-between gap-3 px-3 py-2 rounded-md bg-slate-50 border border-slate-200/80"
                      >
                        <dt className="font-mono text-slate-500">{slot}</dt>
                        <dd className="font-medium text-slate-900 text-right">
                          {Array.isArray(values) ? values.join(', ') : String(values)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Measured AI/ML Evaluation Scorecard */}
      <section aria-label="Measured AI/ML Evaluation Scorecard">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1">
          <h2 className="text-xl font-bold text-slate-900">Measured AI/ML Evaluation Scorecard</h2>
          <p className="font-mono text-xs text-slate-500">
            Artifact: evaluation/results/summary_report.json
          </p>
        </div>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          All numbers below are measured directly by the automated evaluation harness against the
          live PostgreSQL knowledge base, bilingual datasets (English &amp; Telugu), and deterministic
          rule engine—never hard-coded estimates.
        </p>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* NLP Benchmark Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-agri-700">
                Independent NLP ({evalSummary.nlp.dataset_size} samples)
              </p>
              <p className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
                {(evalSummary.nlp.domain_accuracy * 100).toFixed(1)}%
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Domain &amp; Pipeline Routing Exact Match</p>
            </div>
            <dl className="mt-4 pt-4 border-t border-slate-200/80 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Language Accuracy</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {(evalSummary.nlp.language_accuracy * 100).toFixed(1)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Intent Accuracy</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {(evalSummary.nlp.intent_accuracy * 100).toFixed(1)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Entity Micro-F1</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {(evalSummary.nlp.entity_micro_f1 * 100).toFixed(2)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Mean Latency</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {evalSummary.nlp.avg_latency_ms} ms
                </dd>
              </div>
            </dl>
          </div>

          {/* Domain RAG Benchmark Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-agri-700">
                Hybrid Domain RAG ({evalSummary.rag.dataset_size} + {evalSummary.rag.ood_negative_cases} OOD)
              </p>
              <p className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
                {evalSummary.rag.mrr.toFixed(2)}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Mean Reciprocal Rank (MRR) · Hit@1 {(evalSummary.rag.hit_at_1_rate * 100).toFixed(0)}%</p>
            </div>
            <dl className="mt-4 pt-4 border-t border-slate-200/80 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Recall@{evalSummary.rag.k} / nDCG@{evalSummary.rag.k}</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {evalSummary.rag.recall_at_3.toFixed(2)} / {evalSummary.rag.ndcg_at_3.toFixed(2)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Domain Isolation</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {(evalSummary.rag.domain_isolation_rate * 100).toFixed(0)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">OOD Rejection</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {(evalSummary.rag.ood_rejection_rate * 100).toFixed(0)}%
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Retrieval Latency (p50 / p95)</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {evalSummary.rag.latency.p50_ms} / {evalSummary.rag.latency.p95_ms} ms
                </dd>
              </div>
            </dl>
          </div>

          {/* Eligibility & Voice Verification Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-agri-700">
                Rule Eligibility ({evalSummary.eligibility.dataset_size} cases)
              </p>
              <p className="mt-2 text-3xl font-bold font-mono text-slate-900 tabular-nums">
                {evalSummary.eligibility.correct_count}/{evalSummary.eligibility.dataset_size}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Deterministic Exact-Match Accuracy ({(evalSummary.eligibility.exact_match_accuracy * 100).toFixed(0)}%)
              </p>
            </div>
            <dl className="mt-4 pt-4 border-t border-slate-200/80 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">PII Sanitization Guard</dt>
                <dd className="font-mono font-medium text-agri-800">
                  {evalSummary.eligibility.pii_sanitization_passed ? 'Verified' : 'Failed'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Mean Eval Latency</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {evalSummary.eligibility.latency.mean_ms} ms
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">FFmpeg MP3 Pipeline</dt>
                <dd className="font-mono font-medium text-agri-800">
                  {evalSummary.voice.ffmpeg_mp3_transcoding_verified ? 'Verified' : 'Unverified'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Vachana Live STT/TTS</dt>
                <dd
                  className={`font-mono font-medium ${
                    evalSummary.voice.live_vachana_verified ? 'text-agri-800' : 'text-amber-800'
                  }`}
                >
                  {evalSummary.voice.live_vachana_verified ? 'Verified (EN & TE)' : 'Awaiting API Key'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Technology Stack */}
      <section>
        <h2 className="text-xl font-bold text-slate-900">Technology Stack</h2>
        <div className="mt-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {TECH_STACK.map((row) => (
            <div key={row.layer} className="p-4 sm:px-6 grid grid-cols-1 sm:grid-cols-12 gap-2">
              <p className="sm:col-span-3 text-sm font-semibold text-slate-900">{row.layer}</p>
              <p className="sm:col-span-9 text-sm text-slate-600">{row.items}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Team Details (Editable Placeholders Only — No Invented Names) */}
      <section>
        <h2 className="text-xl font-bold text-slate-900">Team Details — The Final Commit</h2>
        <p className="mt-1 text-xs text-slate-500">
          Update these editable placeholder entries in <code>src/pages/AboutPage.tsx</code> with
          your verified academic details prior to final panel submission.
        </p>
        <div className="mt-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {TEAM_PLACEHOLDERS.map((member) => (
            <div key={member.role} className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-sm font-semibold text-slate-900">{member.role}</span>
              <span className="text-xs font-mono text-slate-500">{member.details}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

