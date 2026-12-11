import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectAudioFormat,
  ensureValidMp3Audio,
  isValidMp3Buffer,
  sanitizeTextForSpeech,
  validateUploadedAudioFile,
} from '../src/server/voice/audioUtils.ts';
import {
  getVachanaConfig,
  synthesizeWithVachana,
  transcribeWithVachana,
  VachanaServiceError,
} from '../src/server/voice/vachanaService.ts';
import { voiceSynthesizeSchema } from '../src/server/routes/voiceRouter.ts';

/**
 * Generates a real 16-bit mono PCM WAV buffer (0.2s 440Hz sine wave) for live FFmpeg conversion tests.
 */
function buildSyntheticWavBuffer(sampleRate = 16000, durationSeconds = 0.2): {
  wav: Buffer;
  pcm: Buffer;
} {
  const numSamples = Math.floor(sampleRate * durationSeconds);
  const pcm = Buffer.alloc(numSamples * 2);
  for (let i = 0; i < numSamples; i += 1) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 12000);
    pcm.writeInt16LE(sample, i * 2);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);

  return { wav: Buffer.concat([header, pcm]), pcm };
}

test('isValidMp3Buffer strictly validates MP3 magic bytes and rejects WAV/OGG/JSON/random bytes', () => {
  const id3Mp3 = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
  const frameSyncMp3 = Buffer.from([0xff, 0xfb, 0x90, 0x64, 0x00, 0x00]);
  const { wav, pcm } = buildSyntheticWavBuffer(8000, 0.05);
  const ogg = Buffer.from('OggS\x00\x02\x00\x00');
  const jsonErr = Buffer.from('{"error":"upstream failed"}', 'utf-8');

  assert.equal(isValidMp3Buffer(id3Mp3), true);
  assert.equal(isValidMp3Buffer(frameSyncMp3), true);
  assert.equal(isValidMp3Buffer(wav), false);
  assert.equal(isValidMp3Buffer(pcm), false);
  assert.equal(isValidMp3Buffer(ogg), false);
  assert.equal(isValidMp3Buffer(jsonErr), false);
  assert.equal(detectAudioFormat(wav), 'wav');
  assert.equal(detectAudioFormat(id3Mp3), 'mp3');
});

test('ensureValidMp3Audio transcodes real WAV audio into magic-byte-validated MP3 via FFmpeg', async () => {
  const { wav } = buildSyntheticWavBuffer(16000, 0.2);
  assert.equal(isValidMp3Buffer(wav), false);

  const result = await ensureValidMp3Audio(wav);
  assert.equal(result.transcoded, true);
  assert.equal(result.detectedInputFormat, 'wav');
  assert.equal(isValidMp3Buffer(result.mp3Buffer), true);
  assert.ok(result.mp3Buffer.length > 400, 'Expected real non-trivial MP3 output from FFmpeg');
});

test('ensureValidMp3Audio transcodes raw linear PCM into genuine MP3 via FFmpeg', async () => {
  const { pcm } = buildSyntheticWavBuffer(16000, 0.2);
  const result = await ensureValidMp3Audio(pcm, {
    inputFormatHint: 'pcm',
    sampleRate: 16000,
    channels: 1,
  });
  assert.equal(result.transcoded, true);
  assert.equal(result.detectedInputFormat, 'pcm');
  assert.equal(isValidMp3Buffer(result.mp3Buffer), true);
});

test('sanitizeTextForSpeech removes citation tags and markdown while preserving English and Telugu', () => {
  const en = sanitizeTextForSpeech(
    '**Apply** basal NPK [S1, S2] per soil test. Visit https://angrau.ac.in for details.',
  );
  assert.equal(en.includes('[S1'), false);
  assert.equal(en.includes('https://'), false);
  assert.equal(en.includes('**'), false);
  assert.ok(en.includes('Apply basal NPK'));

  const te = sanitizeTextForSpeech('వరి పంటలో దోమపోటు నివారణకు కాలిబాటలు ఏర్పాటు చేయాలి [S1].');
  assert.match(te, /[\u0C00-\u0C7F]/);
  assert.equal(te.includes('[S1]'), false);
});

test('Audio upload validator and voiceSynthesizeSchema enforce size, format, and parameter bounds', () => {
  const { wav } = buildSyntheticWavBuffer(8000, 0.05);
  assert.equal(
    validateUploadedAudioFile({
      originalname: 'recording.webm',
      mimetype: 'audio/webm',
      size: wav.length,
      buffer: wav,
    }).ok,
    true,
  );
  assert.equal(
    validateUploadedAudioFile({
      originalname: 'empty.webm',
      mimetype: 'audio/webm',
      size: 0,
      buffer: Buffer.alloc(0),
    }).ok,
    false,
  );
  assert.equal(
    validateUploadedAudioFile({
      originalname: 'payload.exe',
      mimetype: 'application/x-msdownload',
      size: 120,
      buffer: Buffer.from('MZ1234'),
    }).ok,
    false,
  );

  assert.equal(voiceSynthesizeSchema.safeParse({ text: 'Hello farmer', language: 'en' }).success, true);
  assert.equal(voiceSynthesizeSchema.safeParse({ text: '', language: 'te' }).success, false);
  assert.equal(voiceSynthesizeSchema.safeParse({ text: 'Hi', language: 'en', speed: 5 }).success, false);
});

test('Vachana AI service fails honestly with HTTP 503 when VACHANA_API_KEY_ID is not configured', async () => {
  const originalKey = process.env['VACHANA_API_KEY_ID'];
  delete process.env['VACHANA_API_KEY_ID'];

  try {
    const cfg = getVachanaConfig();
    assert.equal(cfg.sttModel, 'prisma-v3.0');
    assert.equal(cfg.ttsModel, 'timbre-v2.5');
    assert.equal(cfg.defaultVoice, 'Nalini');

    await assert.rejects(
      () =>
        transcribeWithVachana({
          audioBuffer: Buffer.from('RIFFtest'),
          fileName: 'test.wav',
          mimeType: 'audio/wav',
          language: 'en',
        }),
      (err: unknown) =>
        err instanceof VachanaServiceError && err.status === 503 && err.configured === false,
    );

    await assert.rejects(
      () =>
        synthesizeWithVachana({
          text: 'Check PM-KISAN eligibility',
          language: 'en',
        }),
      (err: unknown) =>
        err instanceof VachanaServiceError && err.status === 503 && err.configured === false,
    );
  } finally {
    if (originalKey !== undefined) {
      process.env['VACHANA_API_KEY_ID'] = originalKey;
    }
  }
});
