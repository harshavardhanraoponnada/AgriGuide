# AgriGuide API Contracts

All endpoints enforce JSON error envelopes (`{ "error": "..." }`), strict input validation, and never expose API keys or internal SQL errors to clients.

## Public & Session Endpoints

- `GET /api/health` — Returns runtime status, configured capability flags, supported languages, and active RAG domains.
- `POST /api/chat` — Executes NLP analysis, routes to selected RAG pipeline(s), runs eligibility evaluation when relevant, and returns a grounded Gemini answer with source metadata.
- `POST /api/nlp/analyze` — Runs standalone language detection, normalization, intent/domain classification, entity extraction, and target pipeline routing.
- `POST /api/voice/transcribe` — Accepts `multipart/form-data` (`audio_file`, optional `language`) and returns Vachana AI STT transcription.
- `POST /api/voice/synthesize` — Accepts `{ text, language, voice?, speed? }` and returns validated `audio/mpeg` (MP3) binary audio.
- `GET /api/schemes` & `GET /api/schemes/{scheme_id}` — Lists and inspects verified government schemes with official source URLs and verification dates.
- `POST /api/schemes/check-eligibility` — Runs deterministic rule-based eligibility evaluation (`Eligible` | `Not eligible` | `Needs more information`).
- `POST /api/feedback` — Records farmer feedback linked to a specific assistant message.

## Authenticated & Admin Endpoints (`Authorization: Bearer <Firebase ID Token>`)

- `GET /api/auth/me` — Verifies token server-side and returns synchronized PostgreSQL user profile and role.
- `POST /api/documents/upload` *(Admin)* — Uploads PDF/TXT document with SHA-256 deduplication and full provenance metadata.
- `GET /api/documents` & `DELETE /api/documents/{document_id}` *(Admin)* — Lists paginated knowledge documents or removes document + vector/BM25 records.
- `POST /api/knowledge/ingest` & `GET /api/knowledge/status` *(Admin)* — Triggers ingestion/re-indexing and reports real per-domain counts and job logs.
- `GET /api/analytics` *(Admin)* — Returns aggregated metrics from `query_logs`, `feedback`, and `eligibility_assessments`.
