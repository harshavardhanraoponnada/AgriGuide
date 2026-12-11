import { Router, type Response } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import multer from 'multer';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { documents, feedback, ingestionJobs, queryLogs } from '../../db/schema.ts';
import { requireAdmin, type AuthRequest } from '../../middleware/auth.ts';
import type { RagPipelineDomain } from '../../types/api.ts';
import { parsePagination } from '../middleware/requestLogger.ts';
import { MAX_UPLOAD_BYTES } from '../rag/documentExtractor.ts';
import { retrieveFromDomain } from '../rag/hybridRetriever.ts';
import {
  deleteDocumentWithVectors,
  ingestDocumentById,
  uploadAndRegisterDocument,
} from '../rag/ingestionService.ts';
import { seedDomainKnowledgeBase } from '../rag/pipelines/corpusSeeder.ts';

export const adminRouter = Router();

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

export const uploadMetadataSchema = z.object({
  domain: z.enum(['agriculture', 'schemes', 'livestock']),
  title: z.string().trim().min(3).max(200),
  source_organization: z.string().trim().min(2).max(160),
  topic_or_crop: z.string().trim().min(2).max(120),
  region: z.string().trim().min(2).max(120).default('Andhra Pradesh / India'),
  language: z.enum(['en', 'te']).default('en'),
  last_verified_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  source_url: z
    .string()
    .trim()
    .url('Invalid source URL.')
    .refine((val) => val.startsWith('https://') || val.startsWith('http://'), 'URL must use http or https.')
    .optional()
    .or(z.literal('')),
  auto_ingest: z.enum(['true', 'false']).optional(),
});

export const ingestRequestSchema = z.object({
  document_id: z.number().int().positive().optional(),
  domain: z.enum(['agriculture', 'schemes', 'livestock']).optional(),
  rebuild_index: z.boolean().optional(),
});

export const retrievalTestSchema = z.object({
  query: z.string().trim().min(1).max(1000),
  domain: z.enum(['agriculture', 'schemes', 'livestock']),
  top_k: z.number().int().min(1).max(20).optional(),
});

export const seedCorpusSchema = z.object({
  domain: z.enum(['agriculture', 'schemes', 'livestock']).optional(),
});

adminRouter.get('/documents', requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { limit, offset } = parsePagination(req.query['limit'], req.query['offset'], 25, 100);
    const domain = typeof req.query['domain'] === 'string' ? req.query['domain'].trim() : '';
    const status = typeof req.query['status'] === 'string' ? req.query['status'].trim() : '';

    const conditions = [];
    if (domain && ['agriculture', 'schemes', 'livestock'].includes(domain)) {
      conditions.push(eq(documents.domain, domain));
    }
    if (status && ['uploaded', 'processing', 'indexed', 'failed'].includes(status)) {
      conditions.push(eq(documents.status, status));
    }

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(documents)
            .where(and(...conditions))
            .orderBy(desc(documents.createdAt))
            .limit(limit)
            .offset(offset)
        : await db
            .select()
            .from(documents)
            .orderBy(desc(documents.createdAt))
            .limit(limit)
            .offset(offset);

    res.json({ documents: rows, limit, offset });
  } catch (error) {
    console.error('Admin document listing failed:', error);
    res.status(500).json({ error: 'Unable to list knowledge base documents.' });
  }
});

adminRouter.post(
  '/documents/upload',
  requireAdmin,
  (req, res, next) => {
    uploadMiddleware.single('file')(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ error: 'File exceeds maximum allowed size of 15 MB.' });
          return;
        }
        res.status(400).json({ error: `File upload error: ${err.message}` });
        return;
      }
      if (err) {
        res.status(400).json({ error: 'Unable to parse uploaded file.' });
        return;
      }
      next();
    });
  },
  async (req: AuthRequest, res: Response) => {
    if (!req.file) {
      res.status(400).json({ error: 'Document file (.pdf, .txt, or .md) is required.' });
      return;
    }

    const parsed = uploadMetadataSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid document provenance metadata.',
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    try {
      const reg = await uploadAndRegisterDocument({
        originalFileName: req.file.originalname,
        mimeType: req.file.mimetype,
        buffer: req.file.buffer,
        metadata: {
          domain: parsed.data.domain,
          title: parsed.data.title,
          sourceOrganization: parsed.data.source_organization,
          topicOrCrop: parsed.data.topic_or_crop,
          region: parsed.data.region,
          language: parsed.data.language,
          lastVerifiedDate: parsed.data.last_verified_date,
          sourceUrl: parsed.data.source_url || null,
        },
      });

      if (reg.duplicate) {
        res.status(200).json({
          document_id: reg.document_id,
          status: reg.status,
          duplicate: true,
        });
        return;
      }

      if (parsed.data.auto_ingest !== 'false') {
        const ingestRes = await ingestDocumentById(reg.document_id);
        res.status(201).json({
          document_id: reg.document_id,
          status: ingestRes.status === 'completed' ? 'indexed' : 'failed',
          duplicate: false,
          chunks_indexed: ingestRes.chunks_indexed,
          job_id: ingestRes.job_id,
          error_message: ingestRes.error_message,
        });
        return;
      }

      res.status(201).json({
        document_id: reg.document_id,
        status: reg.status,
        duplicate: false,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to upload document.';
      res.status(400).json({ error: message });
    }
  },
);

adminRouter.delete('/documents/:documentId', requireAdmin, async (req: AuthRequest, res: Response) => {
  const docId = Number(req.params['documentId']);
  if (!Number.isInteger(docId) || docId <= 0) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  try {
    const deleted = await deleteDocumentWithVectors(docId);
    if (!deleted) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ status: 'deleted', document_id: docId });
  } catch (error) {
    console.error('Admin document deletion failed:', error);
    res.status(500).json({ error: 'Unable to delete document.' });
  }
});

adminRouter.post('/knowledge/ingest', requireAdmin, async (req: AuthRequest, res: Response) => {
  const parsed = ingestRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid ingestion trigger payload.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    if (parsed.data.document_id) {
      const result = await ingestDocumentById(parsed.data.document_id);
      res.json({
        job_id: result.job_id,
        status: result.status,
        chunks_indexed: result.chunks_indexed,
        embedding_provider: result.embedding_provider,
        error_message: result.error_message,
      });
      return;
    }

    const targetDomain: RagPipelineDomain | undefined = parsed.data.domain;
    const docsToIngest = targetDomain
      ? await db.select().from(documents).where(eq(documents.domain, targetDomain))
      : await db.select().from(documents);

    let totalChunks = 0;
    let lastJobId: number | undefined;
    let failures = 0;

    for (const doc of docsToIngest) {
      const result = await ingestDocumentById(doc.id);
      totalChunks += result.chunks_indexed;
      lastJobId = result.job_id;
      if (result.status === 'failed') failures += 1;
    }

    res.json({
      job_id: lastJobId,
      status: failures === 0 ? 'completed' : 'completed_with_errors',
      documents_processed: docsToIngest.length,
      documents_failed: failures,
      chunks_indexed: totalChunks,
    });
  } catch (error) {
    console.error('Knowledge ingestion failed:', error);
    res.status(500).json({ error: 'Unable to execute knowledge ingestion.' });
  }
});

adminRouter.post('/knowledge/seed-corpus', requireAdmin, async (req: AuthRequest, res: Response) => {
  const parsed = seedCorpusSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid corpus seed payload.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const summary = await seedDomainKnowledgeBase({ domain: parsed.data.domain });
    res.json({
      status: summary.failed === 0 ? 'completed' : 'completed_with_errors',
      ...summary,
    });
  } catch (error) {
    console.error('Curated knowledge corpus seeding failed:', error);
    res.status(500).json({ error: 'Unable to seed curated knowledge base corpus.' });
  }
});

adminRouter.post('/knowledge/test-retrieval', requireAdmin, async (req: AuthRequest, res: Response) => {
  const parsed = retrievalTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid retrieval test payload.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const result = await retrieveFromDomain(parsed.data.domain, parsed.data.query, {
      topK: parsed.data.top_k ?? 5,
    });
    res.json(result);
  } catch (error) {
    console.error('Admin retrieval test failed:', error);
    res.status(500).json({ error: 'Unable to execute hybrid retrieval test.' });
  }
});

adminRouter.get('/knowledge/status', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const allDocs = await db.select().from(documents);
    const recentJobs = await db
      .select()
      .from(ingestionJobs)
      .orderBy(desc(ingestionJobs.startedAt))
      .limit(15);

    const domains = (['agriculture', 'schemes', 'livestock'] as const).map((domain) => {
      const domainDocs = allDocs.filter((d) => d.domain === domain);
      return {
        domain,
        documents_indexed: domainDocs.filter((d) => d.status === 'indexed').length,
        documents_failed: domainDocs.filter((d) => d.status === 'failed').length,
        chunks_indexed: domainDocs
          .filter((d) => d.status === 'indexed')
          .reduce((sum, d) => sum + d.chunkCount, 0),
      };
    });

    res.json({
      domains,
      recent_jobs: recentJobs.map((job) => ({
        id: job.id,
        document_id: job.documentId,
        domain: job.domain,
        status: job.status,
        chunks_processed: job.chunksProcessed,
        error_message: job.errorMessage,
        started_at: job.startedAt,
      })),
    });
  } catch (error) {
    console.error('Knowledge status query failed:', error);
    res.status(500).json({ error: 'Unable to compute knowledge base status.' });
  }
});

adminRouter.get('/analytics', requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const logs = await db.select().from(queryLogs);
    const feedbackRows = await db.select().from(feedback);

    const totalQueries = logs.length;
    const insufficientEvidenceCount = logs.filter((l) => l.insufficientEvidence).length;
    const avgLatencyMs =
      totalQueries > 0
        ? Math.round(logs.reduce((sum, l) => sum + l.totalLatencyMs, 0) / totalQueries)
        : 0;

    const helpfulCount = feedbackRows.filter((f) => f.helpful).length;
    const helpfulFeedbackRate =
      feedbackRows.length > 0 ? Number((helpfulCount / feedbackRows.length).toFixed(3)) : null;

    const domainBreakdown: Record<string, number> = {};
    for (const log of logs) {
      domainBreakdown[log.detectedDomain] = (domainBreakdown[log.detectedDomain] ?? 0) + 1;
    }

    res.json({
      total_queries: totalQueries,
      insufficient_evidence_count: insufficientEvidenceCount,
      avg_latency_ms: avgLatencyMs,
      helpful_feedback_rate: helpfulFeedbackRate,
      domain_breakdown: domainBreakdown,
    });
  } catch (error) {
    console.error('Admin analytics query failed:', error);
    res.status(500).json({ error: 'Unable to compute analytics right now.' });
  }
});
