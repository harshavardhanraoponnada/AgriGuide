import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { analyzeQuery } from '../nlp/queryRouter.ts';

export const nlpRouter = Router();

export const nlpAnalyzeRequestSchema = z.object({
  text: z.string().trim().min(1, 'Query text is required.').max(2000, 'Query text is too long.'),
  language_hint: z.enum(['auto', 'en', 'te']).optional(),
});

nlpRouter.post('/analyze', (req: Request, res: Response) => {
  const parsed = nlpAnalyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid NLP analysis payload.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const detailed = analyzeQuery(parsed.data.text, parsed.data.language_hint);
    res.json({
      original_text: detailed.original_text,
      normalized_text: detailed.normalized_text,
      detected_language: detailed.detected_language,
      language_confidence: detailed.language_confidence,
      intent: detailed.intent,
      intent_confidence: detailed.intent_confidence,
      domain: detailed.domain,
      domain_confidence: detailed.domain_confidence,
      target_pipelines: detailed.target_pipelines,
      entities: detailed.entities,
      domain_scores: detailed.domain_scores,
    });
  } catch (error) {
    console.error('NLP analysis failed:', error);
    res.status(500).json({ error: 'Unable to analyze query text.' });
  }
});
