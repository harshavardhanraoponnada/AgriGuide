# AgriGuide — Final Project Viva & Live Demo Guide

**Project Title:** AgriGuide: An AI-Powered Agricultural Advisory System  
**Team Name:** The Final Commit  
**Department:** Computer Science & Engineering (AI & ML)

---

## 1. Team Details (Editable Academic Placeholders)

> Replace the placeholder brackets below (and in `src/pages/AboutPage.tsx`) with your verified college details before printing or presenting to the evaluation panel.

- **Team Member 01:** `[Insert Full Name]` · `[Insert Roll Number]` · `[Role / Module Ownership]`
- **Team Member 02:** `[Insert Full Name]` · `[Insert Roll Number]` · `[Role / Module Ownership]`
- **Team Member 03:** `[Insert Full Name]` · `[Insert Roll Number]` · `[Role / Module Ownership]`
- **Team Member 04:** `[Insert Full Name]` · `[Insert Roll Number]` · `[Role / Module Ownership]`
- **Project Guide:** `[Insert Faculty Guide Name & Designation]` · `[Department / Institution]`

---

## 2. Pre-Demo Checklist (2 Minutes Before Viva)

1. Verify server health in browser or terminal:
   `GET /api/health` → confirm `status: "ok"`, `version: "1.0.0"`, `database_configured: true`, `gemini_configured: true`, `vachana_configured: true`, `ffmpeg_available: true`, and `stt_verified: true` / `tts_verified: true` for both `en` and `te`.
2. Confirm all 11 curated guides are indexed in Cloud SQL PostgreSQL (`agriculture`: 4, `schemes`: 4, `livestock`: 3).
3. Open the application at `http://localhost:3000` (or the deployed URL).

---

## 3. Recommended 8-Minute Panel Walkthrough

### Step 1: Landing Page & Domain Architecture (`/`)
- Present the three isolated advisory pillars (**Agriculture**, **Government Schemes**, **Livestock**) and bilingual English/Telugu design.

### Step 2: Independent NLP Inspector & Measured Scorecard (`/about`)
- Click **About** in the header.
- Run a mixed-domain English query and a Telugu query in the **Independent NLP Pipeline Inspector** (`POST /api/nlp/analyze`) to prove language detection, domain routing, intent classification, and entity extraction run in ~2 ms **without calling Gemini**.
- Scroll to the **Measured AI/ML Evaluation Scorecard** to show live-measured NLP, Hybrid RAG, Eligibility, and Vachana Voice metrics loaded directly from `evaluation/results/summary_report.json`.

### Step 3: English & Telugu Grounded AI Assistant + Live Voice (`/assistant`)
1. **English Agriculture Query**: Ask *"What is the recommended NPK fertilizer schedule and BPH management for Kharif paddy in Andhra Pradesh?"*
   - Expand **Source References** to show exact `[S1]` ANGRAU citations and KVK pesticide ETL safety note.
   - Click **Listen** on the assistant response to play live **Vachana AI (`timbre-v2.5`, `Nalini`) FFmpeg-validated MP3 audio**.
2. **Telugu Query**: Switch language to `తెలుగు` (or type directly in Telugu): *"వరి పంటలో దోమపోటు నివారణకు ఏ జాగ్రత్తలు తీసుకోవాలి?"*
   - Show cross-lingual retrieval (Telugu query → English verified ANGRAU guide → accurate Telugu grounded response with `[S1]` citations) and play Telugu Vachana TTS audio.
3. **Mixed 3-Domain Query**: Ask *"I grow paddy and own two dairy cows in Guntur. What balanced fodder should I give, how do I prevent BPH, and which government schemes can help me?"*
   - Point out that the router activated all 3 isolated RAG pipelines (`agriculture`, `schemes`, `livestock`) in parallel and synthesized unified attributed citations.
4. **Out-of-Domain Safety Check**: Ask *"Who won the IPL cricket trophy yesterday?"*
   - Show immediate honest refusal (~200 ms, zero LLM hallucination).
5. **Live Microphone Voice Input**: Click the microphone button, speak an English or Telugu farming question, and show real-time **Vachana AI (`prisma-v3.0`, `indic-auto`)** transcription populating the query box.

### Step 4: Deterministic Government Scheme Eligibility (`/schemes`)
- Select **PM-KISAN** and test:
  1. Eligible landholding non-taxpayer → green **`Eligible`** breakdown with matched criteria.
  2. Income-tax payer → red **`Not eligible`** breakdown with exact exclusion reason.
  3. Incomplete profile → amber **`Needs more information`** listing exact missing fields.
- Emphasize that this engine is **100% deterministic (zero LLM guesses)** and strips sensitive PII automatically.

### Step 5: Admin Knowledge Base & Retrieval Diagnostics (`/admin`)
- Sign in with the authorized admin account (`ADMIN_EMAILS`).
- Show the 11 indexed verified documents with organization provenance and last-verified dates.
- Run a **Test Retrieval** query on an isolated domain to show live Dense Cosine, Okapi BM25, RRF Fusion, and Rerank scores per chunk.

---

## 4. Likely Viva Questions & Concise Answers

- **Why not just send everything directly to Gemini?**  
  Decoupling NLP, domain-isolated hybrid RAG, and deterministic scheme eligibility guarantees explainability, zero cross-domain leakage, repeatable unit testing, lower latency/cost on OOD queries, and verifiable official citations.
- **How does Telugu retrieval work when some ICAR/ANGRAU guides are in English?**  
  Dense 3072-dim multilingual embeddings (`gemini-embedding-2`) map Telugu queries and English guides into the same semantic vector space, reinforced by bilingual canonical term expansion in Okapi BM25.
- **Why use FFmpeg on Vachana AI TTS output?**  
  Vachana AI `timbre-v2.5` returns raw 48kHz mono 16-bit linear PCM (`application/octet-stream`). Transcoding via FFmpeg and verifying MP3 magic bytes guarantees standards-compliant `audio/mpeg` playback across all desktop and mobile browsers without ever mislabeling raw PCM as MP3.
