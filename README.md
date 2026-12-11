# AgriGuide: An AI-Powered Agricultural Advisory System

**Team:** The Final Commit  
**Program:** Final-Year B.Tech CSE (AI & ML)  
**Version:** `1.0.0`

AgriGuide is a multilingual (English & Telugu), voice-enabled agricultural decision-support platform designed to deliver verified, source-grounded guidance across **Agriculture**, **Government Schemes**, and **Livestock Management**. Rather than wrapping a single unstructured LLM prompt, AgriGuide separates query understanding, domain-isolated hybrid retrieval, deterministic scheme eligibility checks, grounded Gemini synthesis, and Vachana AI speech services into independently testable modules.

---

## Key Capabilities

1. **Independent 6-Module NLP Pipeline (Zero LLM Dependency)**  
   Detects script/language (`en` / `te`), normalizes bilingual text, classifies intent and domain (`agriculture`, `schemes`, `livestock`, `mixed`, `out_of_domain`), extracts structured agricultural entities, and routes queries to 1, 2, or all 3 RAG pipelines (`POST /api/nlp/analyze`).
2. **Three Logically Isolated Domain RAG Pipelines**  
   - **Agriculture RAG** (ICAR / ANGRAU / CICR / IIMR crop, soil, irrigation, and IPM guides + KVK pesticide safety notes)
   - **Government Schemes RAG** (PM-KISAN, PMFBY, AIF, and Andhra Pradesh farmer welfare guidelines)
   - **Livestock RAG** (NDDB / DAHD / ICAR-IVRI nutrition, vaccination, mastitis, and summer heat-stress guides + veterinary emergency guardrails)
   - Each pipeline combines **Dense Vector Search** (`gemini-embedding-2` 3072-dim vectors in Cloud SQL PostgreSQL or optional Qdrant) + **Okapi BM25** → **Reciprocal Rank Fusion (RRF)** → **Deterministic Reranker** → **Calibrated Evidence Sufficiency Check**.
3. **Deterministic Government Scheme Eligibility Engine**  
   Evaluates structured farmer profiles against versioned PostgreSQL rules (`scheme_eligibility_rules`) without any LLM calls, returning exact `Eligible`, `Not eligible`, or `Needs more information` outcomes with matched criteria, failed criteria, missing fields, and automatic PII stripping (`POST /api/schemes/check-eligibility`).
4. **Grounded Server-Side Gemini Synthesis (`POST /api/chat`)**  
   Uses `@google/genai` strictly server-side (`gemini-4-hydrogen`) with strict `[S1]` inline source citations, prompt-injection delimiters, Telugu language fidelity, and deterministic eligibility injection. Out-of-domain queries return immediately without wasting LLM calls.
5. **Vachana AI Bilingual Voice Pipeline (`POST /api/voice/transcribe`, `POST /api/voice/synthesize`)**  
   - **Speech-to-Text**: Vachana AI `prisma-v3.0` (`https://api.vachana.ai/stt/v3`) with `indic-auto` / `en-IN` / `te-IN` language detection.
   - **Text-to-Speech**: Vachana AI `timbre-v2.5` (`https://api.vachana.ai/api/v1/tts/inference`, voice `Nalini`), transcoded from 48kHz linear PCM via `/usr/bin/ffmpeg` into **magic-byte-validated MP3** audio. Never relabels WAV/PCM as MP3 and never falls back to browser speech synthesis.
6. **Admin Knowledge Management & Dual-Parity Backend**  
   Admin-only upload, extraction, chunking, embedding, ingestion, retrieval diagnostics, and deletion (`/admin`) backed by Cloud SQL PostgreSQL (11 tables) with full contract parity between the live Node/Express TypeScript runtime (`server.ts`) and deployable Python FastAPI backend (`backend/`).

---

## Verified Measured Benchmarks (`evaluation/results/summary_report.json`)

| Subsystem | Dataset / Scope | Key Measured Results |
| :--- | :--- | :--- |
| **Independent NLP** | 40 bilingual queries (EN + TE) | Language **100.0%**, Domain & Routing **100.0%**, Intent **97.5%**, Entity Micro-F1 **99.43%**, Mean Latency **2.11 ms** |
| **Hybrid Domain RAG** | 18 bilingual + 3 OOD live queries | Hit@1 **100.0%**, MRR **1.00**, Recall@3 **1.00**, nDCG@3 **1.00**, Domain Isolation **100%**, OOD Rejection **100%**, Latency **535 ms p50 / 571 ms p95** |
| **Rule Eligibility Engine** | 24 test cases across 4 schemes | Exact Match **24/24 (100.0%)**, PII Sanitization **Verified**, Mean Latency **0.06 ms** |
| **Vachana AI Voice** | Live EN + TE round-trip + FFmpeg | Live EN & TE TTS→FFmpeg MP3→STT **Verified**, Mean TTS **1570 ms**, Mean STT **444 ms** |

---

## Project Structure

```text
├── src/                        # React 19 + TypeScript + Tailwind v4 frontend & Express TS server modules
│   ├── pages/                  # 7 pages: Landing, Assistant, Agriculture, Schemes, Livestock, Admin, About
│   ├── db/                     # Drizzle ORM schema (11 PostgreSQL tables) & seed scripts
│   └── server/                 # NLP, RAG pipelines, Eligibility Engine, Grounded Gemini LLM, Vachana Voice, Routes
├── backend/                    # Deployable Python FastAPI backend (SQLAlchemy 2.0, Alembic, Cloud Run Dockerfile)
├── data/knowledge_base/        # 11 curated, verified guides across agriculture/, schemes/, livestock/
├── evaluation/                 # Automated NLP, RAG, Eligibility, and Voice benchmarks + JSON result artifacts
├── tests/                      # 56 automated tests across Phases 1–10 (node:test via tsx)
├── docs/                       # Architecture, DB Schema, API Reference, AI/ML Methodology, Results, Demo Guide
├── server.ts                   # Live Express + Vite server entry point (port 3000)
└── vercel.json                 # Standalone frontend deployment config
```

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js 22+ and npm
- PostgreSQL 15+ (or Cloud SQL PostgreSQL)
- FFmpeg (`/usr/bin/ffmpeg`) for MP3 audio transcoding
- Optional: Python 3.11+ for running the FastAPI backend directly

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (never commit `.env` with real secrets):
```bash
cp .env.example .env
```
Populate server-side credentials in `.env`:
- `GEMINI_API_KEY` (server-side Gemini API access)
- `VACHANA_API_KEY_ID` (server-side Vachana AI STT & TTS key; `VACHANA_STT_URL=https://api.vachana.ai/stt/v3`, `VACHANA_TTS_URL=https://api.vachana.ai/api/v1/tts/inference`)
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` (PostgreSQL connection)
- `ADMIN_EMAILS` (comma-separated admin allowlist)

### 3. Install Dependencies, Seed Knowledge Base & Run
```bash
npm install
npx tsx scripts/seed_knowledge_base.ts
npm run dev
```
The full-stack app runs at `http://localhost:3000`.

### 4. Running Tests & Reproducing Evaluation Benchmarks
```bash
# Run all 56 unit and contract tests (Phases 1–10)
npx --yes tsx --test tests/phase*.test.ts

# Typecheck & production frontend build
npm run lint
npm run build

# Reproduce live NLP, RAG, Eligibility, and Voice evaluation artifacts
npx --yes tsx evaluation/run_all_evals.ts
```

---

## Deployment

### Option A: Unified Full-Stack Container (Express + React Build)
```bash
npm run build
NODE_ENV=production npm start
```

### Option B: Split Deployment (Vercel Frontend + Google Cloud Run FastAPI Backend)
1. **Frontend (Vercel)**: Deploy repository root using `vercel.json` and set `VITE_API_BASE_URL` to your Cloud Run URL.
2. **Backend (Cloud Run)**:
   ```bash
   cd backend
   gcloud run deploy agriguide-api \
     --source . \
     --region asia-south1 \
     --allow-unauthenticated
   ```
   Configure secrets (`GEMINI_API_KEY`, `VACHANA_API_KEY_ID`, PostgreSQL credentials, `CORS_ALLOWED_ORIGINS`) via Google Cloud Secret Manager / Cloud Run environment settings.

---

## Detailed Documentation

- [`docs/architecture.md`](docs/architecture.md) — System architecture, service boundaries, and data flows
- [`docs/database_schema.md`](docs/database_schema.md) — PostgreSQL relational schema (11 tables) and indexing strategy
- [`docs/api_reference.md`](docs/api_reference.md) — Complete REST API specification (`/api/*`)
- [`docs/ai_ml_methodology.md`](docs/ai_ml_methodology.md) — Independent NLP, Hybrid RAG, Deterministic Eligibility, and Voice engineering
- [`docs/evaluation_results.md`](docs/evaluation_results.md) — Full measured benchmark tables and reproduction guide
- [`docs/final_demo_guide.md`](docs/final_demo_guide.md) — End-to-end viva / panel presentation script and team placeholders
