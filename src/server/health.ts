import fs from 'node:fs';
import type { HealthCheckResponse } from '../types/api.ts';

export function checkFfmpegAvailable(): boolean {
  return fs.existsSync('/usr/bin/ffmpeg') || fs.existsSync('/usr/local/bin/ffmpeg');
}

export function buildHealthPayload(env: NodeJS.ProcessEnv = process.env): HealthCheckResponse {
  const databaseConfigured = Boolean(
    env['SQL_HOST'] && env['SQL_USER'] && env['SQL_DB_NAME'],
  );
  const geminiConfigured = Boolean(env['GEMINI_API_KEY']);
  const vachanaConfigured = Boolean(env['VACHANA_API_KEY_ID']);
  const qdrantConfigured = Boolean(env['QDRANT_URL']);

  const ffmpegAvailable = checkFfmpegAvailable();

  return {
    status: 'ok',
    service: 'AgriGuide Advisory API',
    version: '1.0.0',
    phase: 'Phase 11 — Production Release & Documentation',
    runtime: 'node-express',
    timestamp: new Date().toISOString(),
    capabilities: {
      database_configured: databaseConfigured,
      gemini_configured: geminiConfigured,
      vachana_configured: vachanaConfigured,
      qdrant_configured: qdrantConfigured,
      ffmpeg_available: ffmpegAvailable,
    },
    supported_languages: [
      {
        code: 'en',
        label: 'English',
        text_supported: true,
        stt_verified: vachanaConfigured,
        tts_verified: vachanaConfigured && ffmpegAvailable,
      },
      {
        code: 'te',
        label: 'Telugu (తెలుగు)',
        text_supported: true,
        stt_verified: vachanaConfigured,
        tts_verified: vachanaConfigured && ffmpegAvailable,
      },
    ],
    rag_domains: ['agriculture', 'schemes', 'livestock'],
  };
}
