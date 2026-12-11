# AgriGuide Database Schema (PostgreSQL / Cloud SQL)

AgriGuide persists all relational data, indexed document metadata, scheme rules, eligibility records, and operational telemetry in **Cloud SQL PostgreSQL** (`asia-south1`). Both **Drizzle ORM** (`src/db/schema.ts`) and **SQLAlchemy 2.0 + Alembic** (`backend/app/models/`) define the same **11 normalized tables**.

---

## 1. Table Inventory & Responsibilities

| # | Table Name | Primary Purpose | Key Columns & Constraints |
| :-: | :--- | :--- | :--- |
| 1 | `users` | Registered users & RBAC role tracking | `id` (UUID PK), `firebase_uid` (unique), `email` (unique), `role` (`farmer` \| `admin`), `preferred_language` (`en` \| `te` \| `auto`) |
| 2 | `conversations` | Multi-turn advisory chat threads | `id` (UUID PK), `user_id` (FK → `users`, nullable for guest sessions), `session_token`, `title`, `language`, `primary_domain` |
| 3 | `messages` | Individual user & assistant turns | `id` (UUID PK), `conversation_id` (FK → `conversations` CASCADE), `role` (`user` \| `assistant`), `content`, `language`, `sources_json` (JSONB), `metadata_json` (JSONB) |
| 4 | `documents` | Verified knowledge corpus registry | `id` (UUID PK), `title`, `domain` (`agriculture` \| `schemes` \| `livestock`), `source_organization`, `source_url`, `last_verified_date`, `file_hash` (SHA-256 deduplication), `status` (`uploaded` \| `processing` \| `indexed` \| `failed`) |
| 5 | `document_chunks_metadata` | Chunk text, headings, and persisted vector embeddings | `id` (UUID PK), `document_id` (FK → `documents` CASCADE), `vector_point_id` (unique), `chunk_index`, `section_heading`, `content`, `token_count`, `metadata` (JSONB including 3072-dim `gemini-embedding-2` vector when Qdrant is not attached) |
| 6 | `schemes` | Authoritative government schemes catalog | `id` (UUID PK), `scheme_code` (unique, e.g., `pm-kisan`, `pmfby`, `aif`, `ap-annadata-sukhibhava`), `name`, `level` (`central` \| `state`), `state_name`, `benefit_summary`, `official_url`, `last_verified_date`, `requires_verification` |
| 7 | `scheme_eligibility_rules` | Versioned deterministic rule graphs | `id` (UUID PK), `scheme_id` (FK → `schemes` CASCADE), `rule_version`, `is_active`, `rules_json` (JSONB structured criteria, exclusions, required fields), `effective_from` |
| 8 | `eligibility_assessments` | Sanitized audit log of eligibility checks | `id` (UUID PK), `scheme_code`, `user_id` (nullable), `sanitized_profile` (JSONB — zero PII), `status` (`Eligible` \| `Not eligible` \| `Needs more information`), `matched_criteria`, `failed_criteria`, `missing_fields`, `evaluated_at` |
| 9 | `query_logs` | Per-query NLP, RAG, and latency telemetry | `id` (UUID PK), `detected_language`, `domain`, `intent`, `target_pipelines` (JSONB), `insufficient_evidence`, `retrieval_latency_ms`, `total_latency_ms`, `created_at` |
| 10 | `feedback` | Farmer helpfulness ratings on answers | `id` (UUID PK), `message_id` (FK → `messages` CASCADE), `rating` (`helpful` \| `not_helpful`), `comment`, `created_at` |
| 11 | `ingestion_jobs` | Document indexing job status & chunk counts | `id` (UUID PK), `document_id` (FK → `documents` CASCADE), `status`, `chunk_count`, `error_message`, `started_at`, `completed_at` |

---

## 2. Curated Seeded Records (Live in Cloud SQL)

- **4 Verified Schemes & Active Rule Versions**:
  1. `pm-kisan` — Pradhan Mantri Kisan Samman Nidhi (Central)
  2. `pmfby` — Pradhan Mantri Fasal Bima Yojana (Central)
  3. `aif` — Agriculture Infrastructure Fund (Central)
  4. `ap-annadata-sukhibhava` — Andhra Pradesh Annadata Sukhibhava (State; honestly marked `requires_verification: true`)
- **11 Verified Knowledge Documents (14 Indexed Chunks with 3072-dim `gemini-embedding-2` vectors)**:
  - `agriculture`: 4 documents (5 chunks) — ANGRAU Paddy, ICAR-DGR Groundnut, ICAR-CICR Cotton IPM, ICAR-IIMR Maize FAW IPM
  - `schemes`: 4 documents (4 chunks) — PM-KISAN, PMFBY, AIF, Andhra Pradesh Farmer Welfare Overview
  - `livestock`: 3 documents (5 chunks) — NDDB Dairy Ration, DAHD Vaccination & Deworming, ICAR-IVRI Mastitis & Summer Care

---

## 3. Data Privacy & Integrity Guarantees

- **Strict PII Stripping**: `eligibility_assessments.sanitized_profile` passes through `sanitizeEligibilityProfile()` before insertion, explicitly discarding Aadhaar numbers, bank numbers, phone numbers, and free-text personal identifiers.
- **Idempotent Deduplication**: `documents.file_hash` (SHA-256) prevents duplicate chunking and redundant embedding API calls when seeding or re-uploading verified documents.
- **Cascading Cleanup**: Deleting a document via `DELETE /api/knowledge/documents/:id` cascades cleanly across `document_chunks_metadata` and `ingestion_jobs` (and deletes points from Qdrant when configured).
