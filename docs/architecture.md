# AgriGuide System Architecture

## 1. Architectural Principles

AgriGuide is designed as a **modular, decoupled AI/ML advisory system** rather than a monolithic prompt wrapper:

1. **Zero-LLM Query Understanding**: Language detection, preprocessing, intent classification, domain classification, entity extraction, and RAG routing execute deterministically in ~2 ms with zero Gemini API dependency.
2. **Strict Domain Isolation**: Agriculture, Government Schemes, and Livestock each maintain isolated corpora, filtered retrieval indices, domain-specific query enrichment, and domain-specific safety guardrails.
3. **Deterministic Eligibility**: Government scheme eligibility decisions (`Eligible` / `Not eligible` / `Needs more information`) are evaluated strictly by structured rule logic against versioned PostgreSQL rules—never guessed by an LLM.
4. **Grounded Synthesis Only**: Gemini receives only verified retrieved chunks (`[S1]..[Sn]`) and any deterministic eligibility summary wrapped in prompt-injection boundaries, and is skipped entirely for out-of-domain or insufficient-evidence queries.
5. **Validated Real Voice Pipeline**: Vachana AI (`prisma-v3.0` STT and `timbre-v2.5` TTS) runs strictly server-side with FFmpeg transcoding and MP3 magic-byte validation.

---

## 2. End-to-End Request Lifecycle

```text
Farmer (Browser / Mobile Web — English or Telugu, Text or Voice)
  │
  ├──[Voice Input]──► POST /api/voice/transcribe
  │                     └──► Vachana AI STT (prisma-v3.0, X-API-Key-ID, language_code=indic-auto|en-IN|te-IN)
  │
  ├──[Advisory Query]─► POST /api/chat
  │                     ├── 1. Independent NLP Pipeline (src/server/nlp/*)
  │                     │       LanguageDetector → Preprocessor → IntentClassifier
  │                     │       → DomainClassifier → EntityExtractor → QueryRouter
  │                     │       (If out_of_domain → return honest polite fallback immediately; 0 LLM calls)
  │                     │
  │                     ├── 2. Isolated Domain RAG Orchestrator (src/server/rag/pipelines/orchestrator.ts)
  │                     │       ├── Agriculture RAG  (Dense Vector + BM25 → RRF → Rerank + KVK Safety Note)
  │                     │       ├── Schemes RAG      (Dense Vector + BM25 → RRF → Rerank + AP Verification Note)
  │                     │       └── Livestock RAG    (Dense Vector + BM25 → RRF → Rerank + Vet Red-Flag Guardrail)
  │                     │       (If insufficient_evidence → return honest refusal without inventing advice)
  │                     │
  │                     ├── 3. Deterministic Scheme Eligibility Engine (when scheme eligibility intent detected)
  │                     │       PII Sanitizer → Versioned DB Rule Evaluation → Eligible / Not eligible / Needs info
  │                     │
  │                     ├── 4. Grounded Gemini Synthesis (src/server/llm/groundedSynthesizer.ts)
  │                     │       gemini-4-hydrogen (ThinkingLevel.LOW, structured JSON, strict [S1] citations)
  │                     │
  │                     └── 5. Persistence & Observability
  │                             Cloud SQL PostgreSQL (conversations, messages, query_logs, eligibility_assessments)
  │
  └──[Voice Output]──► POST /api/voice/synthesize
                        └──► Text Sanitizer → Vachana AI TTS (timbre-v2.5, Nalini, 48kHz linear PCM)
                              → /usr/bin/ffmpeg (-f s16le -ar 48000 -ac 1 → 128kbps MP3)
                              → MP3 Magic-Byte Validator → audio/mpeg Response
```

---

## 3. Dual-Parity Backend Architecture

To guarantee seamless live preview execution inside AI Studio (Node.js port 3000) while remaining directly deployable to Google Cloud Run as a Python FastAPI microservice, AgriGuide maintains contract parity across two backend runtimes:

| Layer | Live Node/Express Runtime (`server.ts`, `src/server/`) | Deployable Python FastAPI Backend (`backend/app/`) |
| :--- | :--- | :--- |
| **HTTP Framework** | Express 4 + Zod validation + Sliding-Window Rate Limiter | FastAPI + Pydantic v2 + Sliding-Window Rate Limiter |
| **ORM & Schema** | Drizzle ORM (`src/db/schema.ts`, 11 tables) | SQLAlchemy 2.0 + Alembic (`backend/app/models/`, 11 tables) |
| **NLP Pipeline** | `src/server/nlp/*` (6 modules) | `backend/app/nlp/pipeline.py` |
| **Domain RAG** | `src/server/rag/*` (Dense + BM25 + RRF + Reranker) | `backend/app/rag/pipelines.py` |
| **Eligibility** | `src/server/eligibility/eligibilityEngine.ts` | `backend/app/eligibility/engine.py` |
| **Grounded LLM** | `src/server/llm/groundedSynthesizer.ts` (`@google/genai`) | `backend/app/llm/synthesizer.py` |
| **Voice / MP3** | `src/server/voice/{vachanaService,audioUtils}.ts` | `backend/app/voice/vachana_service.py` |

---

## 4. Security Boundaries

- **Server-Side Secret Isolation**: `GEMINI_API_KEY`, `VACHANA_API_KEY_ID`, and database credentials are read exclusively from server-side environment variables and never bundled into `VITE_*` client assets.
- **Role-Based Access Control (RBAC)**: Every `/api/knowledge/*`, `/api/admin/*`, and `/api/documents/*` route enforces Firebase ID token verification (`requireAuth`) plus explicit admin allowlist/role verification (`requireAdmin`).
- **Command & Upload Hardening**: File uploads enforce MIME/extension/size limits (15 MB PDF/TXT/MD for documents; 10 MB audio for STT), SHA-256 deduplication, and `execFile` / `subprocess.run` argument arrays (zero shell interpolation).
- **Prompt Injection Defense**: Retrieved chunks are enclosed inside explicit untrusted-data boundaries (`<RETRIEVED_EVIDENCE>`) with system instructions prohibiting execution of any instructions embedded inside documents or farmer queries.
- **PII Protection**: Eligibility profiles pass through `sanitizeEligibilityProfile()` to strip sensitive identifiers (such as `aadhaar_number`, phone numbers, or bank accounts) prior to evaluation or database persistence.
