# AgriGuide Database Schema (PostgreSQL + Qdrant)

All 11 relational tables are defined in both Drizzle ORM (`src/db/schema.ts`, applied to Cloud SQL PostgreSQL) and SQLAlchemy 2.0 (`backend/app/models/models.py`).

## Entity-Relationship Overview

```text
users (1) ──────────< conversations (1) ──────────< messages (1) ──────────< feedback
  │                                                      │
  └───< eligibility_assessments >─── schemes (1) ────────┴──< scheme_eligibility_rules
                                        
documents (1) ──────< document_chunks_metadata  <── vector_point_id ──> Qdrant Collections
  │                                                                     (agriguide_agriculture,
  └───< ingestion_jobs                                                   agriguide_schemes,
                                                                         agriguide_livestock)
conversations (0..1) ──< query_logs
```

## Privacy & Storage Guarantees

- Raw farmer audio recordings are **not** stored permanently.
- `eligibility_assessments` stores only structured non-PII eligibility criteria (state, landholding bracket, category, crop) and rule-evaluation traces.
- `documents.checksum` enforces SHA-256 deduplication across uploads.
