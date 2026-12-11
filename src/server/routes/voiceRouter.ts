import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { MAX_VOICE_UPLOAD_BYTES, validateUploadedAudioFile } from '../voice/audioUtils.ts';
import {
  synthesizeWithVachana,
  transcribeWithVachana,
  VachanaServiceError,
} from '../voice/vachanaService.ts';

export const voiceRouter = Router();

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_VOICE_UPLOAD_BYTES,
    files: 1,
  },
});

export const voiceSynthesizeSchema = z.object({
  text: z.string().trim().min(1, 'Text is required for speech synthesis.').max(2000),
  language: z.enum(['en', 'te']).default('en'),
  voice: z.string().trim().min(1).max(64).optional(),
  speed: z.number().min(0.5).max(2.0).optional(),
});

voiceRouter.post(
  '/transcribe',
  (req: Request, res: Response, next) => {
    audioUpload.fields([
      { name: 'audio_file', maxCount: 1 },
      { name: 'file', maxCount: 1 },
    ])(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ error: 'Audio recording exceeds maximum size of 10 MB.' });
          return;
        }
        res.status(400).json({ error: `Audio upload error: ${err.message}` });
        return;
      }
      if (err) {
        res.status(400).json({ error: 'Unable to parse uploaded audio recording.' });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
    const uploaded = filesMap?.['audio_file']?.[0] ?? filesMap?.['file']?.[0];
    if (!uploaded) {
      res.status(400).json({ error: 'Audio file (audio_file) is required for transcription.' });
      return;
    }

    const validation = validateUploadedAudioFile(uploaded);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const rawLang = typeof req.body?.['language'] === 'string' ? req.body['language'].trim() : 'auto';
    const language: 'en' | 'te' | 'auto' =
      rawLang === 'en' || rawLang === 'te' || rawLang === 'auto' ? rawLang : 'auto';

    try {
      const result = await transcribeWithVachana({
        audioBuffer: uploaded.buffer,
        fileName: uploaded.originalname,
        mimeType: uploaded.mimetype,
        language,
      });

      res.json({
        text: result.text,
        language: result.language,
        status: 'ok',
        provider: result.provider,
        model: result.model,
      });
    } catch (error) {
      if (error instanceof VachanaServiceError) {
        res.status(error.status).json({
          error: error.message,
          provider: 'vachana-ai',
          configured: error.configured,
        });
        return;
      }
      console.error('Voice transcription failed:', error);
      res.status(503).json({
        error: 'Voice transcription failed. Text input remains available.',
        provider: 'vachana-ai',
      });
    }
  },
);

voiceRouter.post('/synthesize', async (req: Request, res: Response) => {
  const parsed = voiceSynthesizeSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid speech synthesis request.',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const result = await synthesizeWithVachana({
      text: parsed.data.text,
      language: parsed.data.language,
      voice: parsed.data.voice,
      speed: parsed.data.speed,
    });

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(result.mp3Buffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-TTS-Provider', result.provider);
    res.setHeader('X-TTS-Model', result.model);
    res.setHeader('X-TTS-Voice', result.voice);
    res.setHeader('X-TTS-Transcoded', String(result.transcoded));
    res.status(200).send(result.mp3Buffer);
  } catch (error) {
    if (error instanceof VachanaServiceError) {
      res.status(error.status).json({
        error: error.message,
        provider: 'vachana-ai',
        configured: error.configured,
      });
      return;
    }
    console.error('Voice synthesis failed:', error);
    res.status(503).json({
      error: 'Audio synthesis is currently unavailable. Text answer remains readable.',
      provider: 'vachana-ai',
    });
  }
});
