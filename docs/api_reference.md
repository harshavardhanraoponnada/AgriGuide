# AgriGuide REST API Reference

Base URL:
- **Local / Unified Server**: `http://localhost:3000/api`
- **Standalone FastAPI Deployment**: `https://<your-cloud-run-service>/api`

All `/api/*` endpoints apply sliding-window rate limiting (`120 requests / minute`) and return structured JSON errors (`{ "error": "..." }`) rather than HTML.

---

## 1. System & Authentication

### `GET /api/health`
- **Auth**: Public
- **Description**: Returns runtime version (`1.0.0`), capability flags (`database_configured`, `gemini_configured`, `vachana_configured`, `qdrant_configured`, `ffmpeg_available`), supported languages (`en`, `te` with `stt_verified` and `tts_verified`), and isolated RAG domains.

### `GET /api/auth/me`
- **Auth**: Bearer Firebase ID Token (`requireAuth`)
- **Description**: Verifies the Firebase token, syncs/fetches the user row in PostgreSQL `users`, and returns `{ user }`.

---

## 2. Independent NLP Pipeline

### `POST /api/nlp/analyze`
- **Auth**: Public
- **Request Body**:
  ```json
  {
    "query": "I grow paddy and own two dairy cows. Which schemes can support me?",
    "language_hint": "auto"
  }
  ```
- **Response**: Returns `detected_language`, `language_confidence`, `domain`, `domain_confidence`, `intent`, `entities`, `target_pipelines`, and `latency_ms`. Executes without any LLM call.

---

## 3. Grounded Advisory Chat & Conversation History

### `POST /api/chat`
- **Auth**: Optional (`optionalAuth`; supports guest `session_token` or signed-in user)
- **Request Body**:
  ```json
  {
    "query": "How do I manage brown planthopper in Kharif paddy?",
    "language": "auto",
    "conversation_id": null,
    "session_token": "optional-guest-token",
    "farmer_profile": {}
  }
  ```
- **Response**:
  - `answer`: Grounded English or Telugu advisory with inline `[S1]` citations
  - `language`: Resolved language (`en` | `te`)
  - `domain`, `intent`, `target_pipelines`, `entities`
  - `sources`: Array of verified retrieved chunks with document title, organization, domain, URL, last verified date, and scores
  - `eligibility_assessment`: Present when deterministic scheme eligibility was triggered
  - `follow_up_questions`: 2–3 contextual next questions
  - `safety_notes`: KVK pesticide / AP scheme verification / veterinary emergency alerts when triggered
  - `insufficient_evidence`: `true` if out-of-domain or below evidence threshold
  - `conversation_id`, `message_id`, `latency_ms`

### `GET /api/conversations` & `GET /api/conversations/:id`
- **Auth**: Optional (`session_token` query param or Bearer token)
- **Description**: Lists recent conversations and retrieves full persisted message turns including sources and eligibility metadata.

### `POST /api/feedback`
- **Auth**: Optional
- **Request Body**: `{ "message_id": "<uuid>", "rating": "helpful" | "not_helpful", "comment": "..." }`

---

## 4. Government Schemes & Deterministic Eligibility

### `GET /api/schemes` & `GET /api/schemes/:code`
- **Auth**: Public
- **Description**: Returns active seeded schemes (`pm-kisan`, `pmfby`, `aif`, `ap-annadata-sukhibhava`) with official URLs, verification dates, and active rule versions.

### `POST /api/schemes/check-eligibility`
- **Auth**: Optional (`optionalAuth`)
- **Request Body**:
  ```json
  {
    "scheme_code": "pm-kisan",
    "profile": {
      "owns_cultivable_land": true,
      "is_income_tax_payer": false,
      "is_institutional_landholder": false,
      "is_serving_govt_employee": false
    }
  }
  ```
- **Response**: Deterministic assessment (`Eligible` | `Not eligible` | `Needs more information`), `matched_criteria`, `failed_criteria`, `missing_fields`, `next_steps`, `official_url`, `last_verified_date`, and `requires_verification`. Persists sanitized profile (PII stripped) to `eligibility_assessments`.

---

## 5. Vachana AI Voice Services

### `POST /api/voice/transcribe`
- **Auth**: Public (rate-limited)
- **Content-Type**: `multipart/form-data`
- **Fields**: `audio_file` (or `file`, max 10 MB, `.webm`/`.wav`/`.mp3`/`.ogg`/`.m4a`/`.flac`), optional `language` (`auto` | `en` | `te`)
- **Upstream**: Calls Vachana AI `prisma-v3.0` (`https://api.vachana.ai/stt/v3`) with header `X-API-Key-ID` and `language_code` (`indic-auto` / `en-IN` / `te-IN`).
- **Response**: `{ "text": "...", "language": "en" | "te", "model": "prisma-v3.0", "provider": "vachana-ai" }`

### `POST /api/voice/synthesize`
- **Auth**: Public (rate-limited)
- **Request Body**: `{ "text": "...", "language": "en" | "te", "voice": "Nalini", "speed": 1.0 }`
- **Upstream**: Calls Vachana AI `timbre-v2.5` (`https://api.vachana.ai/api/v1/tts/inference`) with header `X-API-Key-ID`, transcodes raw 48kHz linear PCM via `/usr/bin/ffmpeg` into genuine 128kbps MP3, and verifies MP3 magic bytes before streaming.
- **Response**: `Content-Type: audio/mpeg` binary MP3 stream with headers `X-Audio-Format: mp3`, `X-Audio-Transcoded`, `X-Voice-Provider: vachana-ai`.

---

## 6. Admin Knowledge & Analytics Routes (RBAC Protected)

All routes below enforce `requireAuth` + `requireAdmin` (returns `401` if unauthenticated, `403` if non-admin):

- `GET /api/admin/overview` — Document counts per domain, query counts, recent telemetry
- `GET /api/knowledge/documents` — Lists all indexed/uploaded documents with provenance metadata
- `POST /api/knowledge/upload` — Multipart upload (PDF/TXT/MD, max 15 MB) with domain, organization, URL, and verification date
- `POST /api/knowledge/documents/:id/ingest` — Extracts text, chunks with section headings, embeds via `gemini-embedding-2`, and indexes into PostgreSQL (+ Qdrant if configured)
- `POST /api/knowledge/seed-corpus` — Idempotently seeds and indexes all 11 verified repository guides (SHA-256 deduplicated)
- `POST /api/knowledge/test-retrieval` — Runs isolated domain RAG diagnostics returning dense, BM25, RRF, and rerank scores per chunk
- `DELETE /api/knowledge/documents/:id` — Deletes document, chunks, ingestion jobs, and associated vector points
