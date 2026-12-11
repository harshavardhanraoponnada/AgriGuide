import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { documentChunksMetadata, documents, ingestionJobs } from '../../db/schema.ts';
import type { RagPipelineDomain } from '../../types/api.ts';
import { chunkDocumentText } from './chunker.ts';
import {
  cleanExtractedText,
  computeSha256,
  extractDocumentText,
  sanitizeFileName,
  validateUploadedFile,
} from './documentExtractor.ts';
import { getActiveEmbeddingProvider, type EmbeddingProvider } from './embeddings.ts';
import {
  deleteDocumentFromQdrant,
  upsertPointsToQdrant,
  type VectorPointRecord,
} from './vectorStore.ts';

const UPLOADS_ROOT = path.resolve(process.cwd(), 'data', 'uploads');

export interface DocumentUploadMetadata {
  domain: RagPipelineDomain;
  title: string;
  sourceOrganization: string;
  topicOrCrop: string;
  region: string;
  language: 'en' | 'te';
  lastVerifiedDate: string;
  publicationDate?: string | null;
  sourceUrl?: string | null;
  version?: string;
}

export interface UploadRegistrationResult {
  document_id: number;
  status: string;
  duplicate: boolean;
  checksum: string;
}

export interface IngestionExecutionResult {
  job_id: number;
  document_id: number;
  domain: RagPipelineDomain;
  status: 'completed' | 'failed';
  chunks_indexed: number;
  embedding_provider: string;
  error_message?: string;
}

function getSafeUploadPath(domain: RagPipelineDomain, documentId: number, sanitizedFileName: string): string {
  const dir = path.resolve(UPLOADS_ROOT, domain);
  const fullPath = path.resolve(dir, `${documentId}_${sanitizedFileName}`);
  if (!fullPath.startsWith(UPLOADS_ROOT)) {
    throw new Error('Invalid upload storage path.');
  }
  return fullPath;
}

export async function uploadAndRegisterDocument(params: {
  originalFileName: string;
  mimeType: string;
  buffer: Buffer;
  metadata: DocumentUploadMetadata;
}): Promise<UploadRegistrationResult> {
  const validated = validateUploadedFile(params.originalFileName, params.mimeType, params.buffer);

  // SHA-256 deduplication check
  const existing = await db
    .select({ id: documents.id, status: documents.status })
    .from(documents)
    .where(eq(documents.checksum, validated.sha256))
    .limit(1);

  if (existing.length > 0) {
    return {
      document_id: existing[0].id,
      status: existing[0].status,
      duplicate: true,
      checksum: validated.sha256,
    };
  }

  const inserted = await db
    .insert(documents)
    .values({
      title: params.metadata.title,
      sourceOrganization: params.metadata.sourceOrganization,
      domain: params.metadata.domain,
      language: params.metadata.language,
      publicationDate: params.metadata.publicationDate ?? null,
      lastVerifiedDate: params.metadata.lastVerifiedDate,
      region: params.metadata.region,
      topicOrCrop: params.metadata.topicOrCrop,
      sourceUrl: params.metadata.sourceUrl ?? null,
      version: params.metadata.version ?? '1.0',
      checksum: validated.sha256,
      fileName: validated.sanitizedFileName,
      mimeType: validated.mimeType,
      fileSizeBytes: validated.sizeBytes,
      status: 'uploaded',
      chunkCount: 0,
    })
    .returning();

  const doc = inserted[0];
  const filePath = getSafeUploadPath(params.metadata.domain, doc.id, validated.sanitizedFileName);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, params.buffer);

  return {
    document_id: doc.id,
    status: doc.status,
    duplicate: false,
    checksum: validated.sha256,
  };
}

export async function ingestDocumentById(
  documentId: number,
  options: { rawTextOverride?: string; embeddingProvider?: EmbeddingProvider } = {},
): Promise<IngestionExecutionResult> {
  const rows = await db.select().from(documents).where(eq(documents.id, documentId)).limit(1);
  if (rows.length === 0) {
    throw new Error(`Document #${documentId} not found.`);
  }
  const doc = rows[0];
  const domain = doc.domain as RagPipelineDomain;

  const jobRows = await db
    .insert(ingestionJobs)
    .values({
      documentId: doc.id,
      domain,
      status: 'extracting',
      chunksProcessed: 0,
    })
    .returning();
  const job = jobRows[0];

  await db
    .update(documents)
    .set({ status: 'processing', updatedAt: new Date() })
    .where(eq(documents.id, doc.id));

  const provider = options.embeddingProvider ?? getActiveEmbeddingProvider();

  try {
    // 1. Extract & clean text
    let cleanedText: string;
    if (options.rawTextOverride) {
      cleanedText = cleanExtractedText(options.rawTextOverride);
    } else {
      const filePath = getSafeUploadPath(domain, doc.id, doc.fileName);
      const buffer = await fs.readFile(filePath);
      const ext = path.extname(doc.fileName).toLowerCase() || '.txt';
      cleanedText = await extractDocumentText(buffer, ext);
    }

    // 2. Chunk text
    await db
      .update(ingestionJobs)
      .set({ status: 'chunking' })
      .where(eq(ingestionJobs.id, job.id));

    const chunkDrafts = chunkDocumentText(cleanedText);
    if (chunkDrafts.length === 0) {
      throw new Error('Chunker produced zero text chunks from document.');
    }

    // 3. Embed chunks & persist index records
    await db
      .update(ingestionJobs)
      .set({ status: 'indexing' })
      .where(eq(ingestionJobs.id, job.id));

    const textsForEmbedding = chunkDrafts.map((chunk) =>
      chunk.sectionHeading ? `${doc.title} — ${chunk.sectionHeading}\n${chunk.content}` : `${doc.title}\n${chunk.content}`,
    );
    const vectors = await provider.embedTexts(textsForEmbedding);

    // Clear previous chunks/points for idempotent re-indexing
    await db.delete(documentChunksMetadata).where(eq(documentChunksMetadata.documentId, doc.id));
    await deleteDocumentFromQdrant(domain, doc.id);

    const qdrantPoints: VectorPointRecord[] = [];
    for (let i = 0; i < chunkDrafts.length; i += 1) {
      const draft = chunkDrafts[i];
      const vector = vectors[i];
      const pointId = crypto.randomUUID();

      await db.insert(documentChunksMetadata).values({
        documentId: doc.id,
        chunkIndex: draft.chunkIndex,
        content: draft.content,
        tokenCount: draft.tokenCount,
        vectorPointId: pointId,
        sectionHeading: draft.sectionHeading,
        metadata: {
          title: doc.title,
          source_organization: doc.sourceOrganization,
          domain,
          language: doc.language,
          region: doc.region,
          topic_or_crop: doc.topicOrCrop,
          last_verified_date: doc.lastVerifiedDate,
          source_url: doc.sourceUrl,
          embedding_provider: provider.name,
          embedding_dim: vector.length,
          embedding: vector,
        },
      });

      qdrantPoints.push({
        pointId,
        documentId: doc.id,
        chunkIndex: draft.chunkIndex,
        domain,
        vector,
        payload: {
          title: doc.title,
          organization: doc.sourceOrganization,
          topic_or_crop: doc.topicOrCrop,
          region: doc.region,
          last_verified_date: doc.lastVerifiedDate,
        },
      });
    }

    await upsertPointsToQdrant(domain, qdrantPoints);

    await db
      .update(documents)
      .set({
        status: 'indexed',
        chunkCount: chunkDrafts.length,
        updatedAt: new Date(),
      })
      .where(eq(documents.id, doc.id));

    await db
      .update(ingestionJobs)
      .set({
        status: 'completed',
        chunksProcessed: chunkDrafts.length,
        completedAt: new Date(),
      })
      .where(eq(ingestionJobs.id, job.id));

    return {
      job_id: job.id,
      document_id: doc.id,
      domain,
      status: 'completed',
      chunks_indexed: chunkDrafts.length,
      embedding_provider: provider.name,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown ingestion failure';
    await db
      .update(documents)
      .set({ status: 'failed', updatedAt: new Date() })
      .where(eq(documents.id, doc.id));

    await db
      .update(ingestionJobs)
      .set({
        status: 'failed',
        errorMessage: message.slice(0, 500),
        completedAt: new Date(),
      })
      .where(eq(ingestionJobs.id, job.id));

    return {
      job_id: job.id,
      document_id: doc.id,
      domain,
      status: 'failed',
      chunks_indexed: 0,
      embedding_provider: provider.name,
      error_message: message,
    };
  }
}

/**
 * Programmatically registers and indexes a verified plain-text/Markdown document idempotently
 * (used by curated Phase 6 domain corpora and automated ingestion tests).
 */
export async function ingestTextDocumentDirectly(params: {
  fileName: string;
  content: string;
  metadata: DocumentUploadMetadata;
  embeddingProvider?: EmbeddingProvider;
}): Promise<{
  document_id: number;
  duplicate: boolean;
  chunks_indexed: number;
  status: string;
}> {
  const buffer = Buffer.from(params.content, 'utf-8');
  const checksum = computeSha256(buffer);

  const existing = await db
    .select()
    .from(documents)
    .where(eq(documents.checksum, checksum))
    .limit(1);

  if (existing.length > 0 && existing[0].status === 'indexed' && existing[0].chunkCount > 0) {
    return {
      document_id: existing[0].id,
      duplicate: true,
      chunks_indexed: existing[0].chunkCount,
      status: existing[0].status,
    };
  }

  let docId: number;
  if (existing.length > 0) {
    docId = existing[0].id;
  } else {
    const safeName = sanitizeFileName(params.fileName);
    const inserted = await db
      .insert(documents)
      .values({
        title: params.metadata.title,
        sourceOrganization: params.metadata.sourceOrganization,
        domain: params.metadata.domain,
        language: params.metadata.language,
        publicationDate: params.metadata.publicationDate ?? null,
        lastVerifiedDate: params.metadata.lastVerifiedDate,
        region: params.metadata.region,
        topicOrCrop: params.metadata.topicOrCrop,
        sourceUrl: params.metadata.sourceUrl ?? null,
        version: params.metadata.version ?? '1.0',
        checksum,
        fileName: safeName,
        mimeType: safeName.endsWith('.md') ? 'text/markdown' : 'text/plain',
        fileSizeBytes: buffer.length,
        status: 'uploaded',
        chunkCount: 0,
      })
      .returning();
    docId = inserted[0].id;

    const filePath = getSafeUploadPath(params.metadata.domain, docId, safeName);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);
  }

  const result = await ingestDocumentById(docId, {
    rawTextOverride: params.content,
    embeddingProvider: params.embeddingProvider,
  });

  return {
    document_id: docId,
    duplicate: false,
    chunks_indexed: result.chunks_indexed,
    status: result.status === 'completed' ? 'indexed' : 'failed',
  };
}

export async function deleteDocumentWithVectors(documentId: number): Promise<boolean> {
  const existing = await db.select().from(documents).where(eq(documents.id, documentId)).limit(1);
  if (existing.length === 0) return false;

  const doc = existing[0];
  const domain = doc.domain as RagPipelineDomain;

  await deleteDocumentFromQdrant(domain, doc.id);
  await db.delete(documents).where(eq(documents.id, doc.id));

  const filePath = getSafeUploadPath(domain, doc.id, doc.fileName);
  await fs.unlink(filePath).catch(() => {
    // File may already be removed or stored externally
  });

  return true;
}
