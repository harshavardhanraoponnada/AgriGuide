# AI/ML Methodology & Engineering Design

## 1. Independent Multilingual NLP Pipeline (Zero LLM Calls)

AgriGuide separates natural language understanding from generative synthesis across six deterministic, unit-tested modules (`src/server/nlp/` and `backend/app/nlp/pipeline.py`):

1. **Language & Script Detector (`languageDetector.ts`)**: Inspects Unicode Telugu code points (`U+0C00–U+0C7F`), English tokens, and Romanized Telugu keywords to classify `en` vs `te` with confidence scores.
2. **Bilingual Preprocessor (`preprocessor.ts`)**: Normalizes whitespace/punctuation, strips domain-neutral stopwords, and maps canonical Telugu agricultural terms (e.g., `వరి` → `paddy`, `దోమపోటు` → `bph`, `పొదుగు వాపు` → `mastitis`, `ఎరువులు` → `fertilizer`, `పంట బీమా` → `pmfby`) to enable cross-lingual BM25 lexical matching alongside multilingual dense embeddings.
3. **Rule + Lexicon Intent Classifier (`intentClassifier.ts`)**: Classifies queries into structured intents (`pest_disease_management`, `fertilizer_soil_management`, `irrigation_weather`, `scheme_eligibility`, `scheme_information`, `livestock_health_disease`, `livestock_nutrition_care`, `mixed_advisory`, `out_of_domain`).
4. **Multi-Domain Classifier (`domainClassifier.ts`)**: Computes weighted domain evidence scores across `agriculture`, `schemes`, and `livestock`. Queries exceeding thresholds in 2+ domains are classified as `mixed`; queries with zero domain signal are classified as `out_of_domain`.
5. **Structured Entity Extractor (`entityExtractor.ts`)**: Extracts typed slots (`crop`, `pest`, `fertilizer`, `soil_type`, `season`, `district`, `location`, `scheme`, `animal`, `symptom`, `land_area`) in both English and Telugu.
6. **Query Router (`queryRouter.ts`)**: Maps single-domain, mixed-domain, and out-of-domain classifications to exact target RAG pipelines (`target_pipelines: RagPipelineDomain[]`).

---

## 2. Three Isolated Domain RAG Pipelines & Hybrid Retrieval

To eliminate cross-domain retrieval contamination, AgriGuide operates three logically isolated RAG pipelines (`agriculture`, `schemes`, `livestock`):

1. **Document Ingestion & Chunking (`documentExtractor.ts`, `chunker.ts`)**: Extracts Markdown, plain text, or PDF (`unpdf`) while preserving section headings, splits into semantic overlapping windows (~450 tokens, 80-token overlap), computes SHA-256 checksums for deduplication, and embeds chunks using `gemini-embedding-2` (3072-dimensional multilingual vectors).
2. **Hybrid Dual-Index Retrieval (`hybridRetriever.ts`, `bm25Index.ts`, `vectorStore.ts`)**:
   - **Dense Vector Search**: Cosine similarity over persisted 3072-dim `gemini-embedding-2` vectors in Cloud SQL PostgreSQL (or Qdrant collections when `QDRANT_URL` is configured), strictly filtered by `domain`.
   - **Sparse Lexical Search**: Okapi BM25 ($k_1 = 1.5, b = 0.75$) over preprocessed bilingual tokens, augmented with interrogative stopword filtering.
3. **Reciprocal Rank Fusion (RRF)**: Combines dense rank $r_{\text{dense}}(d)$ and sparse rank $r_{\text{bm25}}(d)$:
   $$\text{RRF}(d) = \frac{1}{k + r_{\text{dense}}(d)} + \frac{1}{k + r_{\text{bm25}}(d)}, \quad k = 60$$
4. **Deterministic Reranker**:
   $$S_{\text{rerank}}(d) = 0.50 \cdot \widehat{\text{RRF}}(d) + 0.30 \cdot \min(1, s_{\text{dense}}(d)) + 0.20 \cdot \text{Overlap}(q, d)$$
5. **Calibrated Evidence Sufficiency Gate**:
   High-dimensional neural embeddings (`gemini-embedding-2`, 3072-dim) exhibit a non-zero cosine similarity baseline (~0.44–0.55) even on unrelated out-of-domain text. Therefore, evidence is accepted only when either:
   - Lexical BM25 match ($s_{\text{bm25}} \ge 0.45$) is backed by a calibrated neural semantic floor ($s_{\text{dense}} \ge 0.56$ for $\ge 768$-dim neural vectors; $0.15$ for local 256-dim hashed test vectors), **OR**
   - Strong cross-lingual semantic alignment ($s_{\text{dense}} \ge 0.72$, allowing pure Telugu queries to retrieve English ICAR/ANGRAU/NDDB guides accurately).
6. **Domain Safety Guardrails**:
   - *Agriculture*: Appends KVK/ANGRAU Economic Threshold Level (ETL) and label-claim verification notice for pest/pesticide queries.
   - *Schemes*: Flags state schemes (`requires_verification: true`) to verify latest Andhra Pradesh portal circulars.
   - *Livestock*: Detects clinical emergency symptoms (e.g., fever, swollen udder, clots in milk, bloat, `పొదుగు వాపు`, `జ్వరం`) and emits a mandatory veterinary consultation alert without prescribing unverified veterinary dosages.

---

## 3. Deterministic Government Scheme Eligibility Engine

`src/server/eligibility/eligibilityEngine.ts` (and `backend/app/eligibility/engine.py`) evaluates structured farmer profiles against versioned JSON rule graphs stored in `scheme_eligibility_rules` with **zero LLM involvement**:

- Evaluates mandatory inclusion criteria, explicit exclusion clauses, and numeric boundaries (e.g., AIF loan ceiling $\le ₹2.0\text{ crore}$).
- Distinguishes three exact statuses:
  - `Eligible` — all required criteria satisfied and no exclusion triggered
  - `Not eligible` — one or more hard criteria failed or exclusion triggered (with exact failed reasons)
  - `Needs more information` — no hard failure yet, but one or more required fields are missing (enumerated cleanly in `missing_fields`)
- Strips PII fields (`aadhaar_number`, phone, bank account) via `sanitizeEligibilityProfile()` before evaluation and persistence.

---

## 4. Grounded LLM Synthesis & Prompt-Injection Defense

`src/server/llm/groundedSynthesizer.ts` invokes `@google/genai` (`gemini-4-hydrogen`, `ThinkingLevel.LOW`) strictly server-side with structured JSON output (`{ answer, follow_up_questions }`):

- Retrieved chunks are formatted as `[S1]..[Sn]` inside explicit `<RETRIEVED_EVIDENCE>` untrusted data delimiters.
- Any deterministic eligibility result is injected verbatim as an authoritative block the model must not contradict.
- Includes 3-attempt exponential retry (`800 ms`, `2000 ms`) for transient upstream API errors.
- Skips Gemini completely on out-of-domain or insufficient-evidence queries.

---

## 5. Multilingual Voice Processing (Vachana AI + FFmpeg)

- **Speech-to-Text**: Uploads recorded browser audio to Vachana AI `prisma-v3.0` (`https://api.vachana.ai/stt/v3`) using `X-API-Key-ID` and `language_code=indic-auto` (or explicit `en-IN` / `te-IN`), automatically detecting English and Telugu speech.
- **Text-to-Speech & Guaranteed MP3**: Strips `[S1]` citation tags, URLs, and Markdown before calling Vachana AI `timbre-v2.5` (`https://api.vachana.ai/api/v1/tts/inference`, voice `Nalini`). Vachana returns raw 48kHz mono 16-bit little-endian linear PCM (`application/octet-stream`), which AgriGuide transcodes via `/usr/bin/ffmpeg` (`execFile`, zero shell interpolation) into genuine 128kbps MP3 and verifies via strict ID3v2 / MPEG Layer III frame-sync magic bytes before serving `audio/mpeg`.
