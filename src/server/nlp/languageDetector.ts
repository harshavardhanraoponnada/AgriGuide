import type { ResolvedLanguage, SupportedLanguage } from '../../types/api.ts';

export interface LanguageDetectionOutput {
  detected_language: ResolvedLanguage;
  language_confidence: number;
  telugu_script_ratio: number;
  latin_script_ratio: number;
  romanized_telugu_hits: number;
  overridden_by_hint: boolean;
}

const TELUGU_CHAR_REGEX = /[\u0C00-\u0C7F]/g;
const LATIN_CHAR_REGEX = /[A-Za-z]/g;

// Common romanized Telugu agricultural, scheme, and livestock markers
const ROMANIZED_TELUGU_MARKERS = new Set([
  'vari',
  'panta',
  'pantalu',
  'eruvulu',
  'eruvu',
  'purugu',
  'tegulu',
  'nela',
  'rythu',
  'raithu',
  'bhoomi',
  'ekaram',
  'ekaralu',
  'pathakam',
  'pathakalu',
  'arhatha',
  'aavu',
  'gedhe',
  'pashuvu',
  'pashuvulu',
  'paalu',
  'meta',
  'meetha',
  'teeka',
  'vyadhi',
  'podugu',
  'cheppandi',
  'ela',
  'emiti',
  'enti',
  'veskovali',
  'veyali',
  'kavali',
  'unna',
  'unnayi',
  'gurinchi',
  'patti',
  'verusenaga',
  'mokkajonna',
  'mirapa',
]);

export function detectLanguage(
  rawText: string,
  languageHint?: SupportedLanguage,
): LanguageDetectionOutput {
  const text = rawText.trim();
  const teluguMatches = text.match(TELUGU_CHAR_REGEX) ?? [];
  const latinMatches = text.match(LATIN_CHAR_REGEX) ?? [];
  const letterTotal = teluguMatches.length + latinMatches.length;

  const teluguRatio = letterTotal > 0 ? teluguMatches.length / letterTotal : 0;
  const latinRatio = letterTotal > 0 ? latinMatches.length / letterTotal : 0;

  const tokens = text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  let romanizedHits = 0;
  for (const token of tokens) {
    if (ROMANIZED_TELUGU_MARKERS.has(token)) {
      romanizedHits += 1;
    }
  }

  // Explicit user override takes precedence when not 'auto'
  if (languageHint === 'te' || languageHint === 'en') {
    return {
      detected_language: languageHint,
      language_confidence: 0.99,
      telugu_script_ratio: Number(teluguRatio.toFixed(4)),
      latin_script_ratio: Number(latinRatio.toFixed(4)),
      romanized_telugu_hits: romanizedHits,
      overridden_by_hint: true,
    };
  }

  // Telugu Unicode script detection (even mixed code-switched English+Telugu queries like "PM-KISAN అర్హత ఏమిటి?")
  if (teluguMatches.length >= 2 && teluguRatio >= 0.18) {
    const confidence = Math.min(0.99, 0.72 + teluguRatio * 0.27);
    return {
      detected_language: 'te',
      language_confidence: Number(confidence.toFixed(3)),
      telugu_script_ratio: Number(teluguRatio.toFixed(4)),
      latin_script_ratio: Number(latinRatio.toFixed(4)),
      romanized_telugu_hits: romanizedHits,
      overridden_by_hint: false,
    };
  }

  // Romanized Telugu detection (e.g., "vari panta ki eruvulu cheppandi")
  if (romanizedHits >= 2 && tokens.length > 0 && romanizedHits / tokens.length >= 0.25) {
    const confidence = Math.min(0.92, 0.65 + (romanizedHits / tokens.length) * 0.35);
    return {
      detected_language: 'te',
      language_confidence: Number(confidence.toFixed(3)),
      telugu_script_ratio: Number(teluguRatio.toFixed(4)),
      latin_script_ratio: Number(latinRatio.toFixed(4)),
      romanized_telugu_hits: romanizedHits,
      overridden_by_hint: false,
    };
  }

  const englishConfidence =
    latinMatches.length > 0 ? Math.min(0.98, 0.78 + latinRatio * 0.2) : 0.6;
  return {
    detected_language: 'en',
    language_confidence: Number(englishConfidence.toFixed(3)),
    telugu_script_ratio: Number(teluguRatio.toFixed(4)),
    latin_script_ratio: Number(latinRatio.toFixed(4)),
    romanized_telugu_hits: romanizedHits,
    overridden_by_hint: false,
  };
}
