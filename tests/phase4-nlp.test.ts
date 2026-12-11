import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { detectLanguage } from '../src/server/nlp/languageDetector.ts';
import { preprocessQuery } from '../src/server/nlp/preprocessor.ts';
import { extractEntities } from '../src/server/nlp/entityExtractor.ts';
import { analyzeQuery } from '../src/server/nlp/queryRouter.ts';
import { nlpAnalyzeRequestSchema } from '../src/server/routes/nlpRouter.ts';
import { evaluateNlpPipeline } from '../evaluation/run_nlp_eval.ts';

test('NLP pipeline modules have zero dependency on Gemini API or @google/genai', () => {
  const nlpDir = path.resolve(process.cwd(), 'src/server/nlp');
  const files = fs.readdirSync(nlpDir).filter((f) => f.endsWith('.ts'));
  assert.ok(files.length >= 6, 'Expected at least 6 independent NLP module files');
  for (const file of files) {
    const content = fs.readFileSync(path.join(nlpDir, file), 'utf-8');
    assert.equal(
      /@google\/genai|GoogleGenAI|GEMINI_API_KEY/i.test(content),
      false,
      `${file} must remain completely independent of Gemini`,
    );
  }
});

test('Language Detector handles English, Telugu script, code-switched Telugu, romanized Telugu, and manual overrides', () => {
  const en = detectLanguage('Which fertilizer is suitable for Kharif paddy in Andhra Pradesh?');
  assert.equal(en.detected_language, 'en');
  assert.ok(en.language_confidence >= 0.85);

  const te = detectLanguage('వరి పంటకు ఏ ఎరువులు వేయాలి?');
  assert.equal(te.detected_language, 'te');
  assert.ok(te.telugu_script_ratio > 0.8);

  const mixedCodeSwitch = detectLanguage('PM-KISAN పథకం అర్హత ఏమిటి?');
  assert.equal(mixedCodeSwitch.detected_language, 'te');

  const romanized = detectLanguage('vari panta ki eruvulu cheppandi');
  assert.equal(romanized.detected_language, 'te');
  assert.ok(romanized.romanized_telugu_hits >= 3);

  const forcedEn = detectLanguage('వరి పంటకు ఏ ఎరువులు వేయాలి?', 'en');
  assert.equal(forcedEn.detected_language, 'en');
  assert.equal(forcedEn.overridden_by_hint, true);
});

test('Preprocessor normalizes Unicode text and appends canonical English features for Telugu terms', () => {
  const out = preprocessQuery('  వరి   పంటకు   యూరియా   మరియు   పిఎం-కిసాన్   అర్హత?  ');
  assert.equal(out.normalized_text, 'వరి పంటకు యూరియా మరియు పిఎం-కిసాన్ అర్హత?');
  assert.ok(out.canonical_feature_text.includes('paddy'));
  assert.ok(out.canonical_feature_text.includes('urea'));
  assert.ok(out.canonical_feature_text.includes('pm-kisan'));
  assert.ok(out.canonical_feature_text.includes('eligibility'));
});

test('Entity Extractor captures crops, districts, fertilizers, land areas, schemes, animals, and symptoms', () => {
  const agEntities = extractEntities(
    'Recommended Urea and Gypsum dose for Groundnut in red soil in Anantapur during Kharif on 3.5 acres',
  );
  assert.deepEqual(agEntities.crop, ['Groundnut']);
  assert.deepEqual(agEntities.soil_type, ['Red soil']);
  assert.deepEqual(agEntities.district, ['Anantapur']);
  assert.deepEqual(agEntities.season, ['Kharif']);
  assert.deepEqual(agEntities.fertilizer, ['Urea', 'Gypsum']);
  assert.deepEqual(agEntities.land_area, ['3.5 acres']);

  const lvEntities = extractEntities(
    'My 4 years old Murrah buffalo has fever, swollen udder, and clots in milk (mastitis)',
  );
  assert.deepEqual(lvEntities.animal_type, ['Buffalo']);
  assert.deepEqual(lvEntities.animal_age, ['4 years old']);
  assert.deepEqual(lvEntities.disease, ['Mastitis']);
  assert.ok(lvEntities.symptoms?.includes('Fever'));
  assert.ok(lvEntities.symptoms?.includes('Swollen udder'));
});

test('Query Router classifies single-domain, mixed-domain, Telugu, and out-of-domain queries accurately', () => {
  const ag = analyzeQuery('How to control yellow stem borer in Kharif paddy?');
  assert.equal(ag.domain, 'agriculture');
  assert.deepEqual(ag.target_pipelines, ['agriculture']);
  assert.equal(ag.intent, 'pest_disease_management');

  const scheme = analyzeQuery('Am I eligible for PM-KISAN if I own 3 acres of cultivable land?');
  assert.equal(scheme.domain, 'schemes');
  assert.deepEqual(scheme.target_pipelines, ['schemes']);
  assert.equal(scheme.intent, 'scheme_eligibility');

  const livestock = analyzeQuery('What balanced daily feed ration should I give my lactating dairy cow?');
  assert.equal(livestock.domain, 'livestock');
  assert.deepEqual(livestock.target_pipelines, ['livestock']);
  assert.equal(livestock.intent, 'livestock_nutrition_management');

  const mixed3 = analyzeQuery(
    'I grow paddy and own two dairy cows. Which government schemes can support me?',
  );
  assert.equal(mixed3.domain, 'mixed');
  assert.deepEqual(mixed3.target_pipelines, ['agriculture', 'schemes', 'livestock']);

  const teluguMixed = analyzeQuery('వరి పంటకు ఏ ఎరువులు వేయాలి మరియు పిఎం-కిసాన్ అర్హత ఏమిటి?');
  assert.equal(teluguMixed.detected_language, 'te');
  assert.equal(teluguMixed.domain, 'mixed');
  assert.deepEqual(teluguMixed.target_pipelines, ['agriculture', 'schemes']);

  const ood = analyzeQuery('Who won the cricket match yesterday?');
  assert.equal(ood.domain, 'out_of_domain');
  assert.deepEqual(ood.target_pipelines, []);
  assert.equal(ood.intent, 'out_of_domain');
});

test('nlpAnalyzeRequestSchema validates query bounds and language hints', () => {
  assert.equal(nlpAnalyzeRequestSchema.safeParse({ text: 'paddy blast' }).success, true);
  assert.equal(nlpAnalyzeRequestSchema.safeParse({ text: '   ' }).success, false);
  assert.equal(
    nlpAnalyzeRequestSchema.safeParse({ text: 'paddy', language_hint: 'fr' }).success,
    false,
  );
});

test('40-sample bilingual NLP evaluation benchmark meets strong academic accuracy thresholds', () => {
  const report = evaluateNlpPipeline();
  assert.equal(report.total_samples, 40);
  assert.ok(
    report.language_accuracy >= 0.95,
    `Expected language accuracy >= 0.95, got ${report.language_accuracy}`,
  );
  assert.ok(
    report.domain_accuracy >= 0.9,
    `Expected domain accuracy >= 0.90, got ${report.domain_accuracy}`,
  );
  assert.ok(
    report.pipeline_routing_exact_match >= 0.9,
    `Expected pipeline exact match >= 0.90, got ${report.pipeline_routing_exact_match}`,
  );
  assert.ok(
    report.entity_micro_f1 >= 0.9,
    `Expected entity micro-F1 >= 0.90, got ${report.entity_micro_f1}`,
  );
});
