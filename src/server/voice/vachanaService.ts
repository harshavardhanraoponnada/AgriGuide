import {
  ensureValidMp3Audio,
  sanitizeTextForSpeech,
  type ValidatedMp3Result,
} from './audioUtils.ts';

export class VachanaServiceError extends Error {
  readonly status: number;
  readonly configured: boolean;

  constructor(message: string, status: number, configured = true) {
    super(message);
    this.name = 'VachanaServiceError';
    this.status = status;
    this.configured = configured;
  }
}

export interface VachanaConfig {
  apiKey: string;
  sttUrl: string;
  ttsUrl: string;
  sttModel: string;
  ttsModel: string;
  defaultVoice: string;
  teluguVoice: string;
  defaultLanguageCode: string;
  teluguLanguageCode: string;
  defaultSpeed: number;
  sampleRate: number;
  channels: number;
  maxTtsChars: number;
}

export function getVachanaConfig(env: NodeJS.ProcessEnv = process.env): VachanaConfig {
  return {
    apiKey: (env['VACHANA_API_KEY_ID'] ?? '').trim(),
    sttUrl: (env['VACHANA_STT_URL'] ?? 'https://api.vachana.ai/stt/v3').trim(),
    ttsUrl: (env['VACHANA_TTS_URL'] ?? 'https://api.vachana.ai/api/v1/tts/inference').trim(),
    sttModel: (env['VACHANA_STT_MODEL'] ?? 'prisma-v3.0').trim(),
    ttsModel: (env['VACHANA_TTS_MODEL'] ?? 'timbre-v2.5').trim(),
    defaultVoice: (env['VACHANA_DEFAULT_TTS_VOICE'] ?? 'Nalini').trim(),
    teluguVoice: (env['VACHANA_TELUGU_TTS_VOICE'] ?? 'Nalini').trim(),
    defaultLanguageCode: (env['VACHANA_DEFAULT_TTS_LANGUAGE'] ?? 'en-IN').trim(),
    teluguLanguageCode: (env['VACHANA_TELUGU_LANGUAGE_CODE'] ?? 'te-IN').trim(),
    defaultSpeed: Number(env['VACHANA_TTS_SPEED'] ?? 1.0) || 1.0,
    sampleRate: Number(env['VACHANA_AUDIO_SAMPLE_RATE'] ?? 48000) || 48000,
    channels: Number(env['VACHANA_AUDIO_CHANNELS'] ?? 1) || 1,
    maxTtsChars: Number(env['VACHANA_MAX_TTS_CHARS'] ?? 1200) || 1200,
  };
}

export function isVachanaConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean((env['VACHANA_API_KEY_ID'] ?? '').trim());
}

export function resolveVachanaLanguageCode(
  language: string | undefined,
  cfg: VachanaConfig,
): string {
  if (!language || language === 'auto') return 'indic-auto';
  if (language === 'te' || language.toLowerCase() === 'te-in') return cfg.teluguLanguageCode;
  return cfg.defaultLanguageCode;
}

function extractTranscriptFromPayload(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const record = payload as Record<string, unknown>;
  const direct = record['text'] ?? record['transcript'] ?? record['transcription'];
  if (typeof direct === 'string') return direct.trim();
  const nested = record['data'];
  if (nested && typeof nested === 'object') {
    const n = nested as Record<string, unknown>;
    const inner = n['text'] ?? n['transcript'] ?? n['transcription'];
    if (typeof inner === 'string') return inner.trim();
  }
  return '';
}

function extractAudioBufferFromJson(payload: unknown): Buffer | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  const candidates = [
    record['audio_base64'],
    record['audio_content'],
    record['audio'],
    typeof record['data'] === 'object' && record['data'] !== null
      ? (record['data'] as Record<string, unknown>)['audio_base64'] ??
        (record['data'] as Record<string, unknown>)['audio']
      : undefined,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 16) {
      const cleaned = candidate.replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '').trim();
      return Buffer.from(cleaned, 'base64');
    }
  }
  return null;
}

export interface VachanaSttResult {
  text: string;
  language: string;
  model: string;
  provider: 'vachana-ai';
}

/**
 * Calls Vachana AI Speech-to-Text (`prisma-v3.0`) strictly server-side.
 * Never fakes transcription or falls back to browser speech APIs.
 */
export async function transcribeWithVachana(params: {
  audioBuffer: Buffer;
  fileName: string;
  mimeType: string;
  language?: 'en' | 'te' | 'auto';
}): Promise<VachanaSttResult> {
  const cfg = getVachanaConfig();
  if (!cfg.apiKey) {
    throw new VachanaServiceError(
      'Vachana AI Speech-to-Text is not configured on this server (VACHANA_API_KEY_ID is missing). Please type your question below.',
      503,
      false,
    );
  }

  const form = new FormData();
  const blob = new Blob([new Uint8Array(params.audioBuffer)], {
    type: params.mimeType || 'audio/webm',
  });
  form.append('audio_file', blob, params.fileName || 'recording.webm');
  form.append('model', cfg.sttModel);

  const langCode = resolveVachanaLanguageCode(params.language, cfg);
  form.append('language_code', langCode);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  try {
    const res = await fetch(cfg.sttUrl, {
      method: 'POST',
      headers: {
        'X-API-Key-ID': cfg.apiKey,
        Accept: 'application/json',
      },
      body: form,
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') ?? '';
    const body = contentType.includes('application/json')
      ? await res.json().catch(() => null)
      : await res.text().catch(() => '');

    if (!res.ok) {
      throw new VachanaServiceError(
        `Vachana AI STT request failed with HTTP ${res.status}. Text input remains available.`,
        res.status >= 400 && res.status < 500 ? 502 : 503,
      );
    }

    const transcript =
      typeof body === 'string' ? body.trim() : extractTranscriptFromPayload(body);

    const record = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
    const rawLang =
      typeof record?.['detected_language_code'] === 'string'
        ? String(record['detected_language_code'])
        : typeof record?.['language'] === 'string'
          ? String(record['language'])
          : params.language ?? 'auto';
    const normalizedLang = rawLang.toLowerCase().startsWith('te')
      ? 'te'
      : rawLang.toLowerCase().startsWith('en')
        ? 'en'
        : rawLang;

    return {
      text: transcript,
      language: normalizedLang,
      model: cfg.sttModel,
      provider: 'vachana-ai',
    };
  } catch (error) {
    if (error instanceof VachanaServiceError) throw error;
    throw new VachanaServiceError(
      'Unable to reach Vachana AI Speech-to-Text service right now. Please type your question below.',
      503,
    );
  } finally {
    clearTimeout(timer);
  }
}

export interface VachanaTtsResult extends ValidatedMp3Result {
  voice: string;
  languageCode: string;
  model: string;
  provider: 'vachana-ai';
}

/**
 * Calls Vachana AI Text-to-Speech (`timbre-v2.5`, default voice `Nalini`)
 * and guarantees genuine, magic-byte-validated MP3 bytes (transcoding via FFmpeg if needed).
 */
export async function synthesizeWithVachana(params: {
  text: string;
  language: 'en' | 'te';
  voice?: string;
  speed?: number;
}): Promise<VachanaTtsResult> {
  const cfg = getVachanaConfig();
  if (!cfg.apiKey) {
    throw new VachanaServiceError(
      'Vachana AI Text-to-Speech is not configured on this server (VACHANA_API_KEY_ID is missing). Text advisory remains available above.',
      503,
      false,
    );
  }

  const speechText = sanitizeTextForSpeech(params.text, cfg.maxTtsChars);
  if (!speechText) {
    throw new VachanaServiceError('No speakable text remained after sanitization.', 400);
  }

  const voice =
    params.voice?.trim() || (params.language === 'te' ? cfg.teluguVoice : cfg.defaultVoice);
  const languageCode =
    params.language === 'te' ? cfg.teluguLanguageCode : cfg.defaultLanguageCode;
  const speed = params.speed ?? cfg.defaultSpeed;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  try {
    const res = await fetch(cfg.ttsUrl, {
      method: 'POST',
      headers: {
        'X-API-Key-ID': cfg.apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg, audio/wav, application/octet-stream, application/json',
      },
      body: JSON.stringify({
        text: speechText,
        model: cfg.ttsModel,
        voice,
        language: languageCode,
        speed,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new VachanaServiceError(
        `Vachana AI TTS request failed with HTTP ${res.status}. Text answer remains readable.`,
        res.status >= 400 && res.status < 500 ? 502 : 503,
      );
    }

    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    let rawAudioBuffer: Buffer | null = null;

    if (contentType.includes('application/json')) {
      const jsonBody = await res.json().catch(() => null);
      rawAudioBuffer = extractAudioBufferFromJson(jsonBody);
      if (!rawAudioBuffer) {
        throw new VachanaServiceError(
          'Vachana AI TTS returned JSON without a decodable audio payload.',
          502,
        );
      }
    } else {
      const arrayBuf = await res.arrayBuffer();
      rawAudioBuffer = Buffer.from(arrayBuf);
    }

    const hint = contentType.includes('wav')
      ? 'wav'
      : contentType.includes('ogg')
        ? 'ogg'
        : contentType.includes('pcm') || contentType.includes('octet-stream')
          ? 'pcm'
          : 'pcm';

    const validated = await ensureValidMp3Audio(rawAudioBuffer, {
      inputFormatHint: hint,
      sampleRate: cfg.sampleRate,
      channels: cfg.channels,
    });

    return {
      ...validated,
      voice,
      languageCode,
      model: cfg.ttsModel,
      provider: 'vachana-ai',
    };
  } catch (error) {
    if (error instanceof VachanaServiceError) throw error;
    throw new VachanaServiceError(
      error instanceof Error
        ? `Audio synthesis or MP3 validation failed: ${error.message}`
        : 'Unable to synthesize speech right now. Text answer remains readable.',
      503,
    );
  } finally {
    clearTimeout(timer);
  }
}
