import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanExtractedText,
  computeSha256,
  extractDocumentText,
  MAX_UPLOAD_BYTES,
  sanitizeFileName,
  validateUploadedFile,
} from '../src/server/rag/documentExtractor.ts';
import { chunkDocumentText } from '../src/server/rag/chunker.ts';
import { Bm25Index } from '../src/server/rag/bm25Index.ts';
import { buildLocalHashedEmbedding, cosineSimilarity } from '../src/server/rag/embeddings.ts';
import { getQdrantCollectionName, rankByCosineSimilarity } from '../src/server/rag/vectorStore.ts';
import { fuseAndRerank, type IndexedChunkCandidate } from '../src/server/rag/hybridRetriever.ts';
import {
  ingestRequestSchema,
  retrievalTestSchema,
  uploadMetadataSchema,
} from '../src/server/routes/adminRouter.ts';

test('validateUploadedFile enforces file size, extension, PDF magic bytes, and SHA-256 checksumming', () => {
  const txtBuf = Buffer.from('ANGRAU Kharif paddy fertilizer schedule.', 'utf-8');
  const validated = validateUploadedFile('../unsafe/paddy guide.txt', 'text/plain', txtBuf);
  assert.equal(validated.sanitizedFileName, 'paddy_guide.txt');
  assert.equal(validated.mimeType, 'text/plain');
  assert.equal(validated.sha256.length, 64);
  assert.equal(validated.sha256, computeSha256(txtBuf));

  assert.throws(
    () => validateUploadedFile('script.exe', 'application/octet-stream', txtBuf),
    /Unsupported file type/,
  );

  assert.throws(
    () => validateUploadedFile('fake.pdf', 'application/pdf', Buffer.from('not a pdf', 'utf-8')),
    /invalid PDF header/,
  );

  assert.throws(
    () => validateUploadedFile('empty.txt', 'text/plain', Buffer.alloc(0)),
    /empty/,
  );

  assert.throws(
    () => validateUploadedFile('huge.txt', 'text/plain', Buffer.alloc(MAX_UPLOAD_BYTES + 1)),
    /exceeds maximum/,
  );

  assert.equal(sanitizeFileName('../../etc/passwd.txt'), 'passwd.txt');
});

test('extractDocumentText and chunkDocumentText clean text, preserve headings, and honor chunk budgets', async () => {
  const sampleDoc = [
    '# Kharif Paddy Nutrient Management',
    '',
    'For Kharif irrigated paddy in Andhra Pradesh, apply recommended nitrogen in three split doses across basal, active tillering, and panicle initiation stages.',
    '',
    'Apply phosphorus and potash as basal dose during final puddling. In zinc-deficient soils, apply zinc sulphate at recommended rates.',
    '',
    '# Brown Planthopper (BPH) IPM',
    '',
    'Avoid excessive nitrogenous fertilizer and maintain alternate wetting and drying irrigation to prevent microclimate buildup favorable to Brown Planthopper.',
    '',
    'Form alleyways of 30 cm every 2 meters during transplanting to improve aeration and allow insecticide sprays to reach the base of the paddy hills.',
  ].join('\n');

  const extracted = await extractDocumentText(Buffer.from(sampleDoc, 'utf-8'), '.md');
  assert.equal(extracted, cleanExtractedText(sampleDoc));

  const chunks = chunkDocumentText(extracted, { chunkSizeTokens: 80, chunkOverlapTokens: 20 });
  assert.ok(chunks.length >= 2, `Expected multiple chunks, got ${chunks.length}`);
  assert.equal(chunks[0].chunkIndex, 0);
  assert.equal(chunks[0].sectionHeading, 'Kharif Paddy Nutrient Management');
  assert.ok(chunks.some((c) => c.sectionHeading === 'Brown Planthopper (BPH) IPM'));
});

test('Bm25Index retrieves English documents for both English and Telugu canonical queries', () => {
  const index = new Bm25Index([
    {
      id: 'c1',
      text: 'Kharif paddy fertilizer schedule: apply urea, DAP, and potash in split doses for rice.',
    },
    {
      id: 'c2',
      text: 'Dairy cow balanced ration: provide green fodder, dry fodder, concentrate feed, and mineral mixture.',
    },
    {
      id: 'c3',
      text: 'PM-KISAN provides Rs 6000 annual income support to eligible landholding farmer families.',
    },
  ]);

  const enHits = index.search('Kharif paddy urea fertilizer', 3);
  assert.equal(enHits[0]?.id, 'c1');

  // Cross-lingual Telugu query ("వరి పంటకు యూరియా ఎరువు") resolves via Phase 4 canonical glossary
  const teHits = index.search('వరి పంటకు యూరియా ఎరువు', 3);
  assert.equal(teHits[0]?.id, 'c1');

  const livestockHits = index.search('పాల ఆవుకు పచ్చి మేత మరియు ఖనిజ మిశ్రమం', 3);
  assert.equal(livestockHits[0]?.id, 'c2');
});

test('Hybrid RRF + Reranker fuses dense and BM25 hits and detects insufficient evidence honestly', () => {
  const candidates: IndexedChunkCandidate[] = [
    {
      chunkId: 'pt-1',
      documentId: '1',
      title: 'ANGRAU Paddy Package of Practices',
      organization: 'ANGRAU',
      domain: 'agriculture',
      content:
        'Apply nitrogen in three split doses for Kharif paddy: basal, active tillering, and panicle initiation. Use zinc sulphate where deficiency occurs.',
      sectionHeading: 'Kharif Paddy Fertilizer',
      sourceUrl: 'https://angrau.ac.in',
      lastVerifiedDate: '2026-01-15',
      embedding: buildLocalHashedEmbedding(
        'Kharif paddy fertilizer split doses nitrogen urea zinc sulphate',
      ),
    },
    {
      chunkId: 'pt-2',
      documentId: '2',
      title: 'ICAR Groundnut Advisory',
      organization: 'ICAR',
      domain: 'agriculture',
      content:
        'Apply gypsum at flowering and pegging stage in groundnut to improve pod filling and calcium nutrition in red sandy loam soils.',
      sectionHeading: 'Groundnut Gypsum',
      sourceUrl: 'https://icar.org.in',
      lastVerifiedDate: '2026-01-15',
      embedding: buildLocalHashedEmbedding(
        'Groundnut gypsum flowering pegging pod filling calcium red soil',
      ),
    },
  ];

  const query = 'Kharif paddy nitrogen fertilizer split dose';
  const queryVec = buildLocalHashedEmbedding(query);
  const denseHits = rankByCosineSimilarity(
    queryVec,
    candidates.map((c) => ({ id: c.chunkId, vector: c.embedding! })),
    5,
  );
  const bm25 = new Bm25Index(candidates.map((c) => ({ id: c.chunkId, text: c.content })));
  const bm25Hits = bm25.search(query, 5);

  const result = fuseAndRerank({
    query,
    domain: 'agriculture',
    candidates,
    denseHits,
    bm25Hits,
    topK: 3,
  });

  assert.equal(result.domain, 'agriculture');
  assert.equal(result.retrieved_chunks[0]?.chunk_id, 'pt-1');
  assert.equal(result.insufficient_evidence, false);
  assert.ok((result.retrieved_chunks[0]?.fusion_score ?? 0) > 0);
  assert.ok((result.retrieved_chunks[0]?.rerank_score ?? 0) > 0.3);

  // Unrelated query must trigger insufficient_evidence = true
  const unrelatedQuery = 'quantum computing blockchain smart contracts';
  const unrelatedDense = rankByCosineSimilarity(
    buildLocalHashedEmbedding(unrelatedQuery),
    candidates.map((c) => ({ id: c.chunkId, vector: c.embedding! })),
    5,
  );
  const unrelatedBm25 = bm25.search(unrelatedQuery, 5);
  const unrelatedRes = fuseAndRerank({
    query: unrelatedQuery,
    domain: 'agriculture',
    candidates,
    denseHits: unrelatedDense,
    bm25Hits: unrelatedBm25,
    topK: 3,
  });
  assert.equal(unrelatedRes.insufficient_evidence, true);

  // Cosine similarity sanity & isolated Qdrant collection naming
  assert.ok(cosineSimilarity(queryVec, queryVec) > 0.999);
  assert.equal(getQdrantCollectionName('agriculture'), 'agriguide_agriculture');
  assert.equal(getQdrantCollectionName('schemes'), 'agriguide_schemes');
  assert.equal(getQdrantCollectionName('livestock'), 'agriguide_livestock');
});

test('Admin RAG Zod schemas validate provenance metadata, ingestion triggers, and retrieval tests', () => {
  const validMeta = uploadMetadataSchema.safeParse({
    domain: 'agriculture',
    title: 'ANGRAU Paddy Guide',
    source_organization: 'ANGRAU',
    topic_or_crop: 'Paddy',
    region: 'Andhra Pradesh',
    language: 'en',
    last_verified_date: '2026-01-15',
    source_url: 'https://angrau.ac.in',
  });
  assert.equal(validMeta.success, true);

  const badUrl = uploadMetadataSchema.safeParse({
    domain: 'agriculture',
    title: 'ANGRAU Paddy Guide',
    source_organization: 'ANGRAU',
    topic_or_crop: 'Paddy',
    region: 'Andhra Pradesh',
    language: 'en',
    last_verified_date: '2026-01-15',
    source_url: 'javascript:alert(1)',
  });
  assert.equal(badUrl.success, false);

  assert.equal(ingestRequestSchema.safeParse({ domain: 'livestock' }).success, true);
  assert.equal(
    retrievalTestSchema.safeParse({ query: 'mastitis cow', domain: 'livestock', top_k: 5 }).success,
    true,
  );
  assert.equal(
    retrievalTestSchema.safeParse({ query: '', domain: 'livestock' }).success,
    false,
  );
});
